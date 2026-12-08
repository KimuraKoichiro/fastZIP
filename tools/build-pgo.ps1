param(
    [switch]$InstallLlvmTools
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot

try {
    $sysroot = (& rustc --print sysroot).Trim()
    $hostTuple = (& rustc -vV | Select-String '^host:\s+(.+)$').Matches.Groups[1].Value.Trim()
    $llvmBin = Join-Path $sysroot "lib\rustlib\$hostTuple\bin"
    $llvmProfdata = Join-Path $llvmBin "llvm-profdata.exe"
    if (-not (Test-Path $llvmProfdata)) {
        $llvmProfdataCmd = Get-Command llvm-profdata -ErrorAction SilentlyContinue
        if ($llvmProfdataCmd) {
            $llvmProfdata = $llvmProfdataCmd.Source
        } elseif ($InstallLlvmTools) {
            Write-Host "Installing llvm-tools-preview..." -ForegroundColor Cyan
            & rustup component add llvm-tools-preview
        } else {
            throw "llvm-profdata not found. Run: rustup component add llvm-tools-preview (or pass -InstallLlvmTools)."
        }
    }
    if (-not (Test-Path $llvmProfdata)) {
        throw "Unable to locate llvm-profdata after component check."
    }

    $pgoDir = Join-Path ([System.IO.Path]::GetTempPath()) ("fastzip-pgo-" + [System.Guid]::NewGuid().ToString("N"))
    $profRawDir = Join-Path $pgoDir "raw"
    $corpusDir = Join-Path $pgoDir "corpus"
    $outDir = Join-Path $pgoDir "archives"
    $extractDir = Join-Path $pgoDir "extracted"
    New-Item -ItemType Directory -Force -Path $profRawDir, $corpusDir, $outDir, $extractDir | Out-Null

    try {
        Write-Host "[1/4] Building instrumented CLI binary (profile-generate)..." -ForegroundColor Cyan
        $env:RUSTFLAGS = "-Cprofile-generate=$profRawDir"
        & cargo build --release --no-default-features --bin fastzip-cli
        if ($LASTEXITCODE -ne 0) { throw "Instrumented build failed." }

        Write-Host "[2/4] Generating representative archive corpus & collecting profile data..." -ForegroundColor Cyan
        $sampleText = ("FastZIP PGO training payload line with structured fields and repetitive entropy.`r`n" * 6000)
        for ($i = 0; $i -lt 48; $i++) {
            [System.IO.File]::WriteAllText((Join-Path $corpusDir "doc_$i.txt"), $sampleText)
        }
        # Pseudo-executable payload to exercise BCJ2 + LZMA2 paths
        $exeBytes = New-Object byte[] (512 * 1024)
        $rng = [System.Random]::new(42)
        $rng.NextBytes($exeBytes)
        for ($off = 0; $off + 5 -le $exeBytes.Length; $off += 13) {
            $exeBytes[$off] = if ($off % 2 -eq 0) { 0xE8 } else { 0xE9 }
            $exeBytes[$off + 1] = [byte]($off -band 0xFF)
            $exeBytes[$off + 2] = [byte](($off -shr 8) -band 0x7F)
            $exeBytes[$off + 3] = 0
            $exeBytes[$off + 4] = 0
        }
        [System.IO.File]::WriteAllBytes((Join-Path $corpusDir "sample.exe"), $exeBytes)

        $cli = Join-Path $repoRoot "target\release\fastzip-cli.exe"
        $targets = @("zip", "7z", "tar.gz", "tar.zst", "tar.lz4", "tar.bz2", "tar.xz")
        foreach ($fmt in $targets) {
            $arc = Join-Path $outDir "train.$fmt"
            & $cli compress $corpusDir -o $arc | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "PGO training compress failed for $fmt" }
            & $cli test $arc | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "PGO training test failed for $fmt" }
            $subExtract = Join-Path $extractDir $fmt
            New-Item -ItemType Directory -Force -Path $subExtract | Out-Null
            & $cli extract $arc -o $subExtract --overwrite overwrite | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "PGO training extract failed for $fmt" }
        }

        Write-Host "[3/4] Merging raw profile data..." -ForegroundColor Cyan
        $profData = Join-Path $pgoDir "merged.profdata"
        $rawFiles = Get-ChildItem -Path $profRawDir -Filter "*.profraw" | Select-Object -ExpandProperty FullName
        if (-not $rawFiles) { throw "No .profraw files produced during training." }
        & $llvmProfdata merge -o $profData @rawFiles
        if ($LASTEXITCODE -ne 0) { throw "llvm-profdata merge failed." }

        Write-Host "[4/4] Building PGO-optimized release workspace binaries..." -ForegroundColor Cyan
        $env:RUSTFLAGS = "-Cprofile-use=$profData -Cllvm-args=-pgo-warn-missing-function"
        & cargo build --release --workspace
        if ($LASTEXITCODE -ne 0) { throw "PGO final build failed." }

        Write-Host "PGO release build complete: target\release\fastzip.exe and target\release\fastzip-cli.exe" -ForegroundColor Green
    } finally {
        Remove-Item Env:\RUSTFLAGS -ErrorAction SilentlyContinue
        if (Test-Path $pgoDir) {
            Remove-Item -Recurse -Force $pgoDir -ErrorAction SilentlyContinue
        }
    }
} finally {
    Pop-Location
}
