#!/usr/bin/env bash
# Restore a backup made by backup.sh. Stop the service first: sudo systemctl stop watpa
# Usage: sudo -u watpa /opt/watpa/scripts/restore.sh /mnt/backup/watpa/2026-12-16_0200
set -euo pipefail
FROM="${1:?usage: restore.sh <backup-folder>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
URL="$(grep -E '^DATABASE_URL=' "$ROOT/.env" | head -1 | cut -d= -f2-)"
pg_restore --clean --if-exists --no-owner --dbname "$URL" "$FROM/watpa.dump"
if [ -d "$FROM/objects" ]; then mkdir -p "$ROOT/data/objects"; cp -a "$FROM/objects/." "$ROOT/data/objects/"; fi
echo "Restored from $FROM. Start the service: sudo systemctl start watpa"
