[CmdletBinding()]
param(
    [string]$Sdk = $env:ANDROID_HOME,
    [string]$Jdk = $env:JAVA_HOME,
    [string]$ToolsDir,
    [string]$PlatformJar,
    [string]$OfflineDeps,
    [string]$OutputDirectory = (Join-Path $PSScriptRoot 'dist'),
    [string]$SigningDir = (Join-Path $PSScriptRoot '.lite-signing')
)
$ErrorActionPreference = 'Stop'
if (!$ToolsDir) { $ToolsDir = Join-Path $Sdk 'build-tools/35.0.0' }
if (!$PlatformJar) { $PlatformJar = Join-Path $Sdk 'platforms/android-35/android.jar' }
Push-Location $PSScriptRoot
$src = 'app/src/main'
$out = $OutputDirectory
$temp = Join-Path ([System.IO.Path]::GetTempPath()) ('wortheft-' + [guid]::NewGuid().ToString('N'))
function Invoke-Checked ($program, [string[]]$arguments) {
    & $program @arguments
    if ($LASTEXITCODE -ne 0) { throw "Build failed: $program (exit $LASTEXITCODE)" }
}
. (Join-Path $PSScriptRoot 'offline-tts.ps1')
try {
    New-Item -ItemType Directory "$temp/classes","$temp/dex",$out,$SigningDir -Force | Out-Null
    Copy-Item -LiteralPath $PlatformJar -Destination "$temp/android.jar"
    foreach ($tool in 'aapt2.exe','aapt.exe','zipalign.exe') {
        Copy-Item -LiteralPath "$ToolsDir/$tool" -Destination "$temp/$tool"
    }
    $PlatformJar = "$temp/android.jar"
    $keystore = Join-Path $SigningDir 'wortheft.p12'
    $password = Join-Path $SigningDir 'signing-password.txt'
    if (!(Test-Path $keystore)) {
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        $random = [byte[]]::new(32)
        $rng.GetBytes($random)
        $rng.Dispose()
        [IO.File]::WriteAllText($password, [Convert]::ToBase64String($random))
        Invoke-Checked "$Jdk/bin/keytool.exe" @('-genkeypair','-keystore',$keystore,'-storetype','PKCS12','-storepass:file',$password,'-alias','wortheft','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Wortheft Local Android')
    }
    New-Item -ItemType Directory "$temp/assets" | Out-Null
    . (Join-Path $PSScriptRoot 'check-assets.ps1')
    Copy-LiteAssets -Source $src -Target $temp
    foreach ($rel in 'AGENT-PROMPT.md','SKILL.md','references/format.md','assets/template.json','scripts/book.mjs','scripts/validator.cjs') {
        $dest = "$temp/assets/wortheft-book/$rel"
        New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
        Copy-Item -LiteralPath "$PSScriptRoot/skills/wortheft-book/$rel" -Destination $dest
    }
    $offlineSpeech = Prepare-OfflineSpeech $temp "$temp/assets" $OfflineDeps
    [xml]$manifest = Get-Content "$src/AndroidManifest.xml" -Raw
    $version = '0.1'
    [IO.File]::WriteAllText("$temp/assets/version.js",('const wortheftVersion=' + (ConvertTo-Json -InputObject $version -Compress) + ';'))
    $notes = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'CHANGELOG.md'))
    if ($notes -notmatch ('(?m)^## ' + [regex]::Escape($version) + '(?=\s|$)')) { throw "Missing changelog entry for $version" }
    [IO.File]::AppendAllText("$temp/assets/version.js",('const wortheftReleaseNotes=' + (ConvertTo-Json -InputObject $notes -Compress) + ';'))
    Invoke-Checked "$temp/aapt2.exe" @('compile','--dir',"$temp/res",'-o',"$temp/resources.zip")
    Invoke-Checked "$temp/aapt2.exe" @('link','--manifest',"$src/AndroidManifest.xml",'-I',$PlatformJar,'-A',"$temp/assets",'-0','bank','-0','wav','-o',"$temp/base.apk","$temp/resources.zip")
    $sources = @(Get-ChildItem "$src/java" -Recurse -Filter '*.java' -Exclude 'VoiceBank.java' | ForEach-Object FullName)
    Invoke-Checked "$Jdk/bin/javac.exe" (@('-encoding','UTF-8','-source','8','-target','8','-bootclasspath',"$ToolsDir/core-lambda-stubs.jar;$PlatformJar",'-classpath',"$($offlineSpeech.Classes);$($offlineSpeech.Kotlin)",'-d',"$temp/classes") + $sources)
    Invoke-Checked "$Jdk/bin/jar.exe" @('cf',"$temp/classes.jar",'-C',"$temp/classes",'.')
    Invoke-Checked "$Jdk/bin/java.exe" @('-cp',"$ToolsDir/lib/d8.jar",'com.android.tools.r8.D8','--min-api','30','--lib',$PlatformJar,'--output',"$temp/dex","$temp/classes.jar",$offlineSpeech.Classes,$offlineSpeech.Kotlin)
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::Open("$temp/base.apk", [IO.Compression.ZipArchiveMode]::Update)
    try {
        # Windows aapt2 can put backslashes in nested asset names. Android looks up ZIP paths using slashes.
        foreach ($asset in @($zip.Entries | Where-Object { $_.FullName.Contains('\') })) {
            $portableName = $asset.FullName.Replace('\','/')
            if ($zip.GetEntry($portableName)) { throw "Duplicate APK asset: $portableName" }
            $compression = if ($asset.CompressedLength -eq $asset.Length) {
                [IO.Compression.CompressionLevel]::NoCompression
            } else { [IO.Compression.CompressionLevel]::Optimal }
            $portable = $zip.CreateEntry($portableName, $compression)
            $originalStream = $asset.Open()
            try {
                $portableStream = $portable.Open()
                try { $originalStream.CopyTo($portableStream) } finally { $portableStream.Dispose() }
            } finally { $originalStream.Dispose() }
            $asset.Delete()
        }
        foreach ($dex in Get-ChildItem -LiteralPath "$temp/dex" -Filter '*.dex') {
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $dex.FullName, $dex.Name) | Out-Null
        }
        foreach ($lib in Get-ChildItem -LiteralPath $offlineSpeech.Native -Recurse -Filter '*.so') {
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $lib.FullName, "lib/$($lib.Directory.Name)/$($lib.Name)") | Out-Null
        }
    } finally { $zip.Dispose() }
    Invoke-Checked "$temp/zipalign.exe" @('-f','4',"$temp/base.apk","$temp/aligned.apk")
    $apk = Join-Path $temp "signed.apk"
    Invoke-Checked "$Jdk/bin/java.exe" @('-jar',"$ToolsDir/lib/apksigner.jar",'sign','--ks',$keystore,'--ks-pass',"file:$password",'--ks-key-alias','wortheft','--v4-signing-enabled','false','--out',$apk,"$temp/aligned.apk")
    Invoke-Checked "$Jdk/bin/java.exe" @('-jar',"$ToolsDir/lib/apksigner.jar",'verify','--verbose','--print-certs',$apk)
    Invoke-Checked "$temp/zipalign.exe" @('-c','4',$apk)
    Invoke-Checked "$temp/aapt.exe" @('dump','badging',$apk)
    $destination = Join-Path $out "Wortheft-Lite-0.1.apk"
    Copy-Item -LiteralPath $apk -Destination $destination -Force
    Write-Output $destination
} finally {
    Pop-Location
    $expectedRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
    if ([IO.Path]::GetFullPath($temp).StartsWith($expectedRoot, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $temp)) {
        Remove-Item -LiteralPath $temp -Recurse -Force
    }
}


