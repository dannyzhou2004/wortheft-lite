# Stage only reviewed source assets. Model files are checked by offline-tts.ps1.
function Copy-LiteAssets([string]$Source, [string]$Target) {
    $manifest = Get-Content -LiteralPath "$PSScriptRoot/asset-lock.json" -Raw | ConvertFrom-Json
    $seen = @{}
    foreach ($row in $manifest) {
        $name = $row.path
        if (($name -cne 'assets/study-speech.bank' -and $name -cnotmatch '^(assets/(effects/)?|res/[a-z0-9_-]+/)[a-z0-9_-]+\.(html|css|js|json|wav|xml)$') -or
            $seen.ContainsKey($name) -or $row.sha256 -notmatch '^[a-f0-9]{64}$') {
            throw "Invalid asset lock entry: $name"
        }
        $seen[$name] = $true
        $file = Get-Item -LiteralPath (Join-Path $Source $name) -ErrorAction Stop
        if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked asset: $name" }
        $out = Join-Path $Target $name
        New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null
        Copy-Item -LiteralPath $file.FullName -Destination $out -ErrorAction Stop
        if ((Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash -ne $row.sha256) {
            throw "Changed asset. Review content and update asset-lock.json: $name"
        }
    }
    foreach ($folder in 'assets','res') {
        $root = (Get-Item -LiteralPath "$Source/$folder").FullName
        foreach ($file in Get-ChildItem -LiteralPath $root -File -Recurse -Force) {
            $name = "$folder/" + $file.FullName.Substring($root.Length+1).Replace('\','/')
            if (!$seen.ContainsKey($name)) { throw "Unreviewed Lite asset: $name" }
        }
    }
}
