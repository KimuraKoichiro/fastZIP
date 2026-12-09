$ErrorActionPreference = 'Stop'
$installer = (Get-ChildItem dist/next/*Setup*.exe -File -ErrorAction Stop).FullName
$homeDir = Join-Path $env:RUNNER_TEMP 'FastZIP-install-smoke'
$dataDir = Join-Path $env:RUNNER_TEMP 'FastZIP-install-data'
New-Item -ItemType Directory $dataDir | Out-Null
Set-Content "$dataDir/keep.txt" 'preserve'
function Run-Setup($exe,$arguments) {
    $result = Start-Process -FilePath $exe -ArgumentList $arguments -Wait -PassThru
    if ($result.ExitCode -ne 0) { throw "Setup process failed ($($result.ExitCode))" }
}
$flags = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR=`"$homeDir`" /TASKS=`"contextmenu,!fileassoc,!autostart,!modernmenu`""
Run-Setup $installer $flags
Run-Setup $installer $flags
$keys = 'FastZIP01Here','FastZIP02Folder' | ForEach-Object { "Registry::HKEY_CURRENT_USER\Software\Classes\*\shell\$_" }
foreach ($key in $keys) {
    $command = (Get-Item -LiteralPath "$key\command").GetValue('')
    if (-not $command.Contains("$homeDir\fastzip-action.exe")) { throw "Invalid registration $key" }
}
foreach ($name in 'fastzip.exe','fastzip-cli.exe','fastzip-action.exe','fastzip_shell.dll','extract-here.ico','extract-folder.ico','AppxManifest.xml','licenses/inventory.json') {
    if (-not (Test-Path -LiteralPath "$homeDir/$name")) { throw "Missing $name" }
}
& "$homeDir/fastzip-cli.exe" --version
if ($LASTEXITCODE -ne 0) { throw 'Installed CLI did not start' }
Run-Setup "$homeDir/unins000.exe" '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART'
foreach ($key in $keys) { if (Test-Path -LiteralPath $key) { throw "Uninstall left $key" } }
if ((Get-Content "$dataDir/keep.txt") -ne 'preserve') { throw 'User data changed' }
