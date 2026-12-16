# Nightly backup of WatPA: database dump + uploaded files, into a dated folder.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -To D:\WatPA-Backups
# Keeps the newest 30 backups. Schedule it daily with Task Scheduler.
param(
  [Parameter(Mandatory = $true)][string]$To,
  [int]$Keep = 30
)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$bin = if ($env:PG_BIN) { $env:PG_BIN } else { "C:\Program Files\PostgreSQL\17\bin" }
# DATABASE_URL comes from .env
$line = Get-Content (Join-Path $root ".env") | Where-Object { $_ -match "^DATABASE_URL=" } | Select-Object -First 1
if (-not $line) { throw "DATABASE_URL not found in .env" }
$url = $line -replace "^DATABASE_URL=", ""
$dest = Join-Path $To (Get-Date -Format "yyyy-MM-dd_HHmm")
New-Item -ItemType Directory -Force -Path $dest | Out-Null
& "$bin\pg_dump.exe" --format=custom --file (Join-Path $dest "watpa.dump") $url
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
$objects = Join-Path $root "data\objects"
if (Test-Path $objects) { Copy-Item $objects (Join-Path $dest "objects") -Recurse }
Copy-Item (Join-Path $root ".env") (Join-Path $dest "env.backup")
Get-ChildItem $To -Directory | Sort-Object Name -Descending | Select-Object -Skip $Keep | Remove-Item -Recurse -Force
Write-Host "Backup written to $dest"
