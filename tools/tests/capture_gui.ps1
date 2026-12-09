# Capture only a visible FastZIP client in this runner's own foreground session.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class FastZipCapture {
    [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left,Top,Right,Bottom; }
    [StructLayout(LayoutKind.Sequential)] public struct Point { public int X,Y; }
    [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out Rect r);
    [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref Point p);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
'@
if (-not [Environment]::UserInteractive) { Write-Output 'No interactive desktop in runner session'; return }
[FastZipCapture]::SetProcessDPIAware() | Out-Null
$sample = Join-Path $env:RUNNER_TEMP 'FastZIP-demo.zip'
Compress-Archive README.md,BUILD.md,FORMAT_SUPPORT.md $sample
$process = Start-Process target/release/fastzip.exe -ArgumentList "--archive `"$sample`"" -PassThru
try {
    $end = [datetime]::UtcNow.AddSeconds(20)
    do { Start-Sleep -Milliseconds 300; $process.Refresh() } until ($process.MainWindowHandle -ne 0 -or $process.HasExited -or [datetime]::UtcNow -gt $end)
    $window = $process.MainWindowHandle
    if ($window -eq 0) { Write-Output 'FastZIP has no visible window in this session'; return }
    [FastZipCapture]::SetForegroundWindow($window) | Out-Null
    Start-Sleep -Seconds 3
    if ([FastZipCapture]::GetForegroundWindow() -ne $window) { Write-Output 'FastZIP is not foreground'; return }
    $rect = New-Object FastZipCapture+Rect
    $point = New-Object FastZipCapture+Point
    if (-not [FastZipCapture]::GetClientRect($window,[ref]$rect) -or -not [FastZipCapture]::ClientToScreen($window,[ref]$point)) { return }
    $width=$rect.Right; $height=$rect.Bottom
    if ($width -lt 400 -or $height -lt 240) { return }
    $bitmap = New-Object Drawing.Bitmap $width,$height
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    try {
        $graphics.CopyFromScreen($point.X,$point.Y,0,0,$bitmap.Size)
        $colors = [Collections.Generic.HashSet[int]]::new()
        for ($y=0; $y -lt $height; $y+=11) { for ($x=0; $x -lt $width; $x+=11) { [void]$colors.Add($bitmap.GetPixel($x,$y).ToArgb()) } }
        if ($colors.Count -lt 24) { Write-Output 'Insufficient visible application content'; return }
        New-Item -Force -ItemType Directory dist/screens | Out-Null
        $bitmap.Save((Join-Path (Get-Location) 'dist/screens/main-gui.png'),[Drawing.Imaging.ImageFormat]::Png)
    } finally { $graphics.Dispose(); $bitmap.Dispose() }
} finally { if (-not $process.HasExited) { $process.Kill(); $process.WaitForExit() } }
