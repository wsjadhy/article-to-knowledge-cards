$ErrorActionPreference = 'SilentlyContinue'
$root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$port = 18765
if ($env:GONGZUOTAI_PORT) { try { $port = [int]$env:GONGZUOTAI_PORT } catch { $port = 18765 } }
$rootPrefix = $root.TrimEnd('\') + '\'
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8';
  '.mjs' = 'text/javascript; charset=utf-8'; '.json' = 'application/json; charset=utf-8'; '.md' = 'text/markdown; charset=utf-8';
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.webp' = 'image/webp';
  '.ico' = 'image/x-icon'; '.pdf' = 'application/pdf'; '.docx' = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  '.wasm' = 'application/wasm'; '.woff2' = 'font/woff2'; '.map' = 'application/json'
}
function Write-HttpResponse($stream, [int]$status, [string]$reason, [string]$contentType, [byte[]]$body, [hashtable]$extra, [bool]$headOnly) {
  $head = "HTTP/1.1 $status $reason`r`nContent-Type: $contentType`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n"
  if ($extra) { foreach ($k in $extra.Keys) { $head += "$k`: $($extra[$k])`r`n" } }
  $head += "`r`n"
  $hb = [System.Text.Encoding]::ASCII.GetBytes($head)
  $stream.Write($hb, 0, $hb.Length)
  if (-not $headOnly -and $body.Length -gt 0) { $stream.Write($body, 0, $body.Length) }
  $stream.Flush()
}
function Get-ErrorBytes([string]$text) { return [System.Text.Encoding]::UTF8.GetBytes($text) }
try {
  $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $port)
  $listener.Start(200)
} catch { exit 1 }
while ($true) {
  $client = $null
  try {
    $client = $listener.AcceptTcpClient()
    $client.ReceiveTimeout = 5000
    $client.SendTimeout = 20000
    $stream = $client.GetStream()
    $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 2048, $true)
    $line = $reader.ReadLine()
    if ([string]::IsNullOrWhiteSpace($line)) { $client.Close(); continue }
    $parts = $line.Split(' ')
    $method = $parts[0].ToUpper()
    $rawPath = if ($parts.Length -ge 2) { $parts[1] } else { '/' }
    $rangeHeader = $null
    while ($true) { $h = $reader.ReadLine(); if ([string]::IsNullOrEmpty($h)) { break }; if ($h -match '^(?i)Range:\s*(.+)$') { $rangeHeader = $Matches[1].Trim() } }
    $rawPath = $rawPath.Split('?')[0]
    $rel = [System.Uri]::UnescapeDataString($rawPath).TrimStart('/').Replace('/', '\')
    if (-not $rel) { $rel = 'index.html' }
    $file = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
    if (-not $file.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase) -or -not [System.IO.File]::Exists($file)) {
      $msg = Get-ErrorBytes 'Not found'
      Write-HttpResponse $stream 404 'Not Found' 'text/plain; charset=utf-8' $msg @{} ($method -eq 'HEAD')
      $client.Close(); continue
    }
    $bytes = [System.IO.File]::ReadAllBytes($file)
    $ext = [System.IO.Path]::GetExtension($file).ToLower()
    $ct = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
    $start = 0; $end = $bytes.Length - 1; $isRange = $false; $total = $bytes.Length
    if ($rangeHeader -and $rangeHeader -match '^bytes=(\d*)-(\d*)$') {
      $a = $Matches[1]; $b = $Matches[2]
      if ($a -eq '' -and $b -ne '') { $suffix = [int]$b; if ($suffix -gt 0) { $start = [Math]::Max(0, $total - $suffix); $end = $total - 1; $isRange = $true } }
      elseif ($a -ne '') { $start = [int]$a; if ($b -ne '') { $end = [Math]::Min([int]$b, $total - 1) } else { $end = $total - 1 }; if ($start -le $end -and $start -lt $total) { $isRange = $true } }
    }
    if ($isRange) {
      $len = $end - $start + 1
      $part = New-Object byte[] $len
      [Array]::Copy($bytes, $start, $part, 0, $len)
      $extra = @{ 'Accept-Ranges' = 'bytes'; 'Content-Range' = "bytes $start-$end/$total"; 'Cache-Control' = 'no-store' }
      Write-HttpResponse $stream 206 'Partial Content' $ct $part $extra ($method -eq 'HEAD')
    } else {
      $extra = @{ 'Accept-Ranges' = 'bytes'; 'Cache-Control' = 'no-store'; 'X-Content-Type-Options' = 'nosniff' }
      Write-HttpResponse $stream 200 'OK' $ct $bytes $extra ($method -eq 'HEAD')
    }
    $client.Close()
  } catch {
    try { if ($client) { $client.Close() } } catch { }
  }
}
