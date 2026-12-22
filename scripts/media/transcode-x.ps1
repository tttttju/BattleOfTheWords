# 把 MediaRecorder 录出的分段式 MP4 转成 X 稳收的普通 MP4（H.264 + AAC，1080p）。
# 用的是 Windows 自带的 Media Foundation 转码（WinRT MediaTranscoder），不用装 ffmpeg。
# WinRT 只能在 Windows PowerShell 5.1 里直接用，所以本脚本要用 powershell.exe 跑：
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\transcode-x.ps1 -In <源.mp4> -Out <目标.mp4>
param(
  [Parameter(Mandatory = $true)][string]$In,
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$VideoKbps = 12000,
  [double]$TrimStart = 0,  # 从开头裁掉几秒
  [double]$TrimEnd = 0     # 从结尾裁掉几秒
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Transcoding.MediaTranscoder, Windows.Media.Transcoding, ContentType = WindowsRuntime]
$null = [Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media.MediaProperties, ContentType = WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$asTaskActionProgress = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress`1' })[0]
function Await($op, [Type]$resultType) {
  $t = $asTaskGeneric.MakeGenericMethod($resultType).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result
}
function AwaitActionProgress($op, [Type]$progressType) {
  $t = $asTaskActionProgress.MakeGenericMethod($progressType).Invoke($null, @($op)); $t.Wait(-1) | Out-Null
}

$inPath = (Resolve-Path $In).Path
$outDir = Split-Path -Parent ([System.IO.Path]::GetFullPath($Out))
$outName = Split-Path -Leaf $Out
if (Test-Path $Out) { Remove-Item $Out -Force }

$src = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($inPath)) ([Windows.Storage.StorageFile])
$folder = Await ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($outDir)) ([Windows.Storage.StorageFolder])
$dst = Await ($folder.CreateFileAsync($outName, [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])

$profile = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateMp4([Windows.Media.MediaProperties.VideoEncodingQuality]::HD1080p)
$profile.Video.Width = 1920; $profile.Video.Height = 1080
$profile.Video.Bitrate = [uint32]($VideoKbps * 1000)
$profile.Video.FrameRate.Numerator = 30; $profile.Video.FrameRate.Denominator = 1
$profile.Audio.SampleRate = 48000; $profile.Audio.ChannelCount = 2; $profile.Audio.Bitrate = 192000

if ($TrimStart -gt 0 -or $TrimEnd -gt 0) {
  # 要裁头尾时走 MediaComposition（MediaTranscoder 的 TrimStartTime/TrimStopTime 在 PowerShell 里一设就报空引用）
  $null = [Windows.Media.Editing.MediaComposition, Windows.Media.Editing, ContentType = WindowsRuntime]
  $null = [Windows.Media.Editing.MediaClip, Windows.Media.Editing, ContentType = WindowsRuntime]
  $clip = Await ([Windows.Media.Editing.MediaClip]::CreateFromFileAsync($src)) ([Windows.Media.Editing.MediaClip])
  $clip.TrimTimeFromStart = [TimeSpan]::FromSeconds($TrimStart)
  $clip.TrimTimeFromEnd = [TimeSpan]::FromSeconds($TrimEnd)
  $comp = New-Object Windows.Media.Editing.MediaComposition
  # PowerShell 5.1 对 WinRT 集合的投影不直接暴露 Add，用反射调 ICollection<MediaClip>.Add
  [System.Collections.Generic.ICollection[Windows.Media.Editing.MediaClip]].GetMethod('Add').Invoke($comp.Clips, @($clip)) | Out-Null
  $asTaskOpProgress = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperationWithProgress`2' })[0]
  $op = $comp.RenderToFileAsync($dst, [Windows.Media.Editing.MediaTrimmingPreference]::Precise, $profile)
  $t = $asTaskOpProgress.MakeGenericMethod([Windows.Media.Transcoding.TranscodeFailureReason], [double]).Invoke($null, @($op)); $t.Wait(-1) | Out-Null
  if ($t.Result -ne [Windows.Media.Transcoding.TranscodeFailureReason]::None) { throw "剪辑输出失败：$($t.Result)" }
  $len = (Get-Item $Out).Length
  "OK $Out $([Math]::Round($len / 1MB, 1)) MB（裁掉开头 $TrimStart 秒、结尾 $TrimEnd 秒）"
  return
}
$tc = New-Object Windows.Media.Transcoding.MediaTranscoder
$tc.HardwareAccelerationEnabled = $true
$prep = Await ($tc.PrepareFileTranscodeAsync($src, $dst, $profile)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
if (-not $prep.CanTranscode) { throw "不能转码：$($prep.FailureReason)" }
AwaitActionProgress ($prep.TranscodeAsync()) ([double])
$len = (Get-Item $Out).Length
"OK $Out $([Math]::Round($len / 1MB, 1)) MB"
