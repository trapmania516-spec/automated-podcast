# Install the YouTube downloader and FFmpeg for the Casual Jobs Windows GitHub runner.
# Run this once in PowerShell on the PC that will host the self-hosted runner.
$ErrorActionPreference = "Stop"

$toolsRoot = "C:\actions-runner\tools"
$ytDlpPath = Join-Path $toolsRoot "yt-dlp.exe"
$downloadRoot = Join-Path $env:TEMP "casualjobs-youtube-tools"
$archivePath = Join-Path $downloadRoot "ffmpeg-release-essentials.zip"
$extractPath = Join-Path $downloadRoot "ffmpeg-extracted"
$ffmpegBinPath = Join-Path $toolsRoot "ffmpeg\bin"

New-Item -ItemType Directory -Force -Path $toolsRoot, $downloadRoot, $ffmpegBinPath | Out-Null

Write-Host "Downloading the official Windows yt-dlp executable..."
Invoke-WebRequest -Uri "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe" -OutFile $ytDlpPath

Write-Host "Downloading the FFmpeg essentials build..."
Invoke-WebRequest -Uri "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip" -OutFile $archivePath
if (Test-Path $extractPath) { Remove-Item -Recurse -Force $extractPath }
Expand-Archive -LiteralPath $archivePath -DestinationPath $extractPath -Force

$ffmpegExe = Get-ChildItem -Path $extractPath -Filter "ffmpeg.exe" -Recurse -File | Select-Object -First 1
if (-not $ffmpegExe) { throw "FFmpeg archive did not contain ffmpeg.exe." }
$sourceBin = $ffmpegExe.Directory.FullName
# Copy the DLLs as well as the executables; this FFmpeg build depends on them.
Get-ChildItem -LiteralPath $sourceBin -File | Copy-Item -Destination $ffmpegBinPath -Force
foreach ($name in @("ffmpeg.exe", "ffprobe.exe")) {
    if (-not (Test-Path (Join-Path $ffmpegBinPath $name))) { throw "FFmpeg archive did not contain $name." }
}

Write-Host "Checking installed tools..."
& $ytDlpPath --version
& (Join-Path $ffmpegBinPath "ffmpeg.exe") -version | Select-Object -First 1
& (Join-Path $ffmpegBinPath "ffprobe.exe") -version | Select-Object -First 1
Write-Host "Success. yt-dlp and FFmpeg are installed under $toolsRoot."
Write-Host "No cookies or account passwords were exported."
