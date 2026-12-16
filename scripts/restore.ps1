# Restore a backup made by backup.ps1 into an EMPTY database. Stop the WatPA service first.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -From D:\WatPA-Backups\2026-12-16_0200
param([Parameter(Mandatory = $true)][string]$From)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$bin = if ($env:PG_BIN) { $env:PG_BIN } else { "C:\Program Files\PostgreSQL\17\bin" }
$line = Get-Content (Join-Path $root ".env") | Where-Object { $_ -match "^DATABASE_URL=" } | Select-Object -First 1
$url = $line -replace "^DATABASE_URL=", ""
& "$bin\pg_restore.exe" --clean --if-exists --no-owner --dbname $url (Join-Path $From "watpa.dump")
if ($LASTEXITCODE -ne 0) { throw "pg_restore failed" }
$objects = Join-Path $From "objects"
if (Test-Path $objects) {
  $target = Join-Path $root "data\objects"
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  Copy-Item (Join-Path $objects "*") $target -Recurse -Force
}
Write-Host "Restored from $From. Start the WatPA service and test before using."
