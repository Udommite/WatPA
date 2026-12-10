# Starts the project's own PostgreSQL 17 server (data in .\data\pg, port 5433).
# First run creates the cluster. Create the role and database once:
#   psql -h 127.0.0.1 -p 5433 -U postgres -c "CREATE ROLE watassets LOGIN CREATEDB PASSWORD '...'" -c "CREATE DATABASE watassets OWNER watassets"
# then put DATABASE_URL=postgres://watassets:...@127.0.0.1:5433/watassets in .env
$bin = if ($env:PG_BIN) { $env:PG_BIN } else { "C:\Program Files\PostgreSQL\17\bin" }
$data = Join-Path $PSScriptRoot "..\data\pg"
if (-not (Test-Path $data)) {
  & "$bin\initdb.exe" -D $data -U postgres --auth=trust -E UTF8 --locale=C
}
& "$bin\pg_isready.exe" -h 127.0.0.1 -p 5433 | Out-Null
if ($LASTEXITCODE -ne 0) {
  & "$bin\pg_ctl.exe" -D $data -o "-p 5433 -c listen_addresses=127.0.0.1" -l (Join-Path $data "..\pg.log") start
}
