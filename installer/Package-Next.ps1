$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$release = Join-Path $root 'target/release'
$out = Join-Path $root 'dist/next'
$stage = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid())
New-Item -Type Directory $stage | Out-Null
New-Item -Force -Type Directory $out | Out-Null
try {
    foreach ($file in 'fastzip.exe','fastzip-cli.exe','fastzip_shell.dll','fastzip-action.exe') {
        Copy-Item (Join-Path $release $file) $stage
    }
    Copy-Item "$root/assets/fastzip.ico","$root/assets/fastzip-icon.png","$root/assets/shell/*.ico","$root/installer/shell/*","$root/LICENSE","$root/README.md","$root/THIRD_PARTY_LICENSES.md" $stage
    python "$root/tools/package_licenses.py" "$release/licenses"
    if ($LASTEXITCODE -ne 0) { throw 'License inventory failed' }
    Copy-Item "$release/licenses" "$stage/licenses" -Recurse
    Compress-Archive "$stage/*" "$out/FastZIP-Windows-x64-Portable.zip" -Force
    Compress-Archive "$stage/fastzip-cli.exe","$stage/LICENSE","$stage/README.md","$stage/THIRD_PARTY_LICENSES.md","$stage/licenses" "$out/FastZIP-Windows-x64-CLI.zip" -Force
    $compiler = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
    & $compiler "/DReleaseDir=$release" "/DOutputDir=$out" "$root/installer/FastZIP.iss"
    if ($LASTEXITCODE -ne 0) { throw "ISCC failed ($LASTEXITCODE)" }
    Get-ChildItem $out -File | Where-Object Extension -in '.zip','.exe' | Sort-Object Name | ForEach-Object {
        '{0}  {1}' -f (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant(),$_.Name
    } | Set-Content "$out/SHA256SUMS.txt" -Encoding ascii
} finally {
    Remove-Item -LiteralPath $stage -Recurse -Force
}
