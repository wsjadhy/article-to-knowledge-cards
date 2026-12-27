param([switch]$NoBrowser)
$ErrorActionPreference = 'SilentlyContinue'
$root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$port = 18765
if ($env:GONGZUOTAI_PORT) { try { $port = [int]$env:GONGZUOTAI_PORT } catch { $port = 18765 } }
$url = "http://127.0.0.1:$port/"
function Test-App {
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2
    return ($r.StatusCode -eq 200 -and $r.Content -match 'assets/app\.js')
  } catch { return $false }
}
if (-not (Test-App)) {
  $serverScript = Join-Path $PSScriptRoot 'server.ps1'
  Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ('"' + $serverScript + '"')) -WindowStyle Hidden
  $ok = $false
  for ($i = 0; $i -lt 80; $i++) { Start-Sleep -Milliseconds 250; if (Test-App) { $ok = $true; break } }
  if (-not $ok) { try { Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('The local app server could not start. Port 18765 may be in use by another program. Close that program and try again.', 'Company Workbench') | Out-Null } catch { }; exit 1 }
}
if ($NoBrowser) { exit 0 }
$edge = $null
$candidates = @(
  (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\Application\msedge.exe')
)
foreach ($c in $candidates) { if ($c -and (Test-Path -LiteralPath $c)) { $edge = $c; break } }
$profileDir = Join-Path $root '.edge-profile'
if (-not (Test-Path -LiteralPath $profileDir)) { New-Item -ItemType Directory -Force -Path $profileDir | Out-Null }
if ($edge) {
  $argList = @("`"--app=$url`"", "`"--user-data-dir=$profileDir`"", '--no-first-run', '--no-default-browser-check', '--window-size=1440,960')
  Start-Process -FilePath $edge -ArgumentList $argList
} else {
  Start-Process $url
}
exit 0
