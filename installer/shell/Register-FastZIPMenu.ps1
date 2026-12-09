param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'
if ($Uninstall) {
    Get-AppxPackage -Name FastZIP.NextGeneration.Menu | Remove-AppxPackage
} else {
    Add-AppxPackage -Register (Join-Path $PSScriptRoot AppxManifest.xml) -ExternalLocation $PSScriptRoot
}
