function Prepare-OfflineSpeech([string]$work, [string]$assetDir, [string]$downloadCache) {
    $deps = Join-Path $work 'offline-tts'
    New-Item -ItemType Directory -Force -Path $deps | Out-Null
    $inputs = @(
        @('sherpa2.aar', 'https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.3/sherpa-onnx-static-link-onnxruntime-2.0.3.aar', '7744A3A8F08F017D59C2D8ED8D9B700345561F5ABE9F4E06DC6EAEF3A0B977B4'),
        @('supertonic.tar.bz2', 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2', '82FA96F91C4EF8ABAAE3A14A3F4153FACF88BED821D1F7331CEC2700F432C427'),
        @('kotlin-1.9.jar', 'https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/1.9.25/kotlin-stdlib-1.9.25.jar', 'F9CDCDBFF1F5DE85380AE526977E683726C2AA42DB1ED6E6E50AE89E496E95FD'),
        @('supertonic-license.txt', 'https://huggingface.co/Supertone/supertonic-3/resolve/main/LICENSE', '0D944A9110FED9A9602D60E0423A272903E7BD21AB060490774EFC77C2275E9F'),
        @('sherpa-license.txt', 'https://raw.githubusercontent.com/k2-fsa/sherpa-onnx/v2.0.3/LICENSE', 'CFC7749B96F63BD31C3C42B5C471BF756814053E847C10F3EB003417BC523D30'),
        @('onnxruntime-license.txt', 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.23.2/LICENSE', '2F07C72751AED99790B8A4869CF2311DF85A860B22DED05FA22803587A48922C'),
        @('onnxruntime-third-party.txt', 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.23.2/ThirdPartyNotices.txt', 'E9E90971A8E75A9A8AC0C6412E29C1202D079998389915AA485F46C816C3B4CC')
    )
    foreach ($inputFile in $inputs) {
        $name, $url, $hash = $inputFile
        $file = Join-Path $deps $name
        $cached = if ($downloadCache) { Join-Path $downloadCache $name }
        if ($cached -and (Test-Path -LiteralPath $cached -PathType Leaf)) {
            Copy-Item -LiteralPath $cached -Destination $file
        } else {
            Invoke-Checked 'curl.exe' @('--fail','--silent','--show-error','--location','--retry','2','--output',$file,$url)
        }
        if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $hash) { throw "Offline speech checksum mismatch: $name" }
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory("$deps/sherpa2.aar", "$deps/aar")
    Invoke-Checked 'tar.exe' @('-xf',"$deps/supertonic.tar.bz2",'-C',$deps)
    $voiceDir = Join-Path $assetDir 'local-tts'
    New-Item -ItemType Directory -Force -Path $voiceDir | Out-Null
    $modelFiles = 'duration_predictor.int8.onnx','text_encoder.int8.onnx','vector_estimator.int8.onnx','vocoder.int8.onnx',
        'tts.json','unicode_indexer.bin','voice.bin','LICENSE','README.md'
    foreach ($name in $modelFiles) {
        Copy-Item -LiteralPath "$deps/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/$name" -Destination $voiceDir
    }
    Get-ChildItem -LiteralPath $deps -File -Filter '*.txt' | Copy-Item -Destination $voiceDir
    $voiceTerms = ConvertTo-Json -InputObject ([IO.File]::ReadAllText("$deps/supertonic-license.txt")) -Compress
    [IO.File]::WriteAllText("$assetDir/local-tts-license.js", ('const supertonicLicenseText=' + $voiceTerms + ';'))
    [IO.File]::WriteAllText("$voiceDir/redistribution-notices.txt", @'
Sherpa-ONNX 2.0.3 — Next-gen Kaldi and contributors, Apache-2.0 (sherpa-license.txt).
https://github.com/k2-fsa/sherpa-onnx/tree/v2.0.3
ONNX Runtime — Copyright Microsoft Corporation, MIT (onnxruntime-license.txt, onnxruntime-third-party.txt).
https://github.com/microsoft/onnxruntime
Kotlin standard library 1.9.25 — Copyright JetBrains s.r.o. and Kotlin contributors, Apache-2.0 (sherpa-license.txt contains the Apache-2.0 text).
https://github.com/JetBrains/kotlin/tree/v1.9.25
Supertonic 3 model — Copyright 2026 Supertone Inc., OpenRAIL-M (supertonic-license.txt). Section 5 and Attachment A apply.
https://huggingface.co/Supertone/supertonic-3
Quantized upstream model as packaged by Sherpa-ONNX, unchanged from its pinned archive.
https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models
'@)
    return @{ Classes = "$deps/aar/classes.jar"; Kotlin = "$deps/kotlin-1.9.jar"; Native = "$deps/aar/jni" }
}
