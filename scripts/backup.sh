#!/usr/bin/env bash
# Nightly backup of WatPA (Ubuntu): database dump + uploaded files + .env into a dated folder.
# Usage: sudo -u watpa /opt/watpa/scripts/backup.sh /mnt/backup/watpa        (keeps newest 30)
set -euo pipefail
TO="${1:?usage: backup.sh <backup-folder>}"
KEEP="${KEEP:-30}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
URL="$(grep -E '^DATABASE_URL=' "$ROOT/.env" | head -1 | cut -d= -f2-)"
[ -n "$URL" ] || { echo "DATABASE_URL missing in .env" >&2; exit 1; }
DEST="$TO/$(date +%Y-%m-%d_%H%M)"
mkdir -p "$DEST"
pg_dump --format=custom --file "$DEST/watpa.dump" "$URL"
[ -d "$ROOT/data/objects" ] && cp -a "$ROOT/data/objects" "$DEST/objects"
cp "$ROOT/.env" "$DEST/env.backup" && chmod 600 "$DEST/env.backup"
ls -1d "$TO"/*/ | sort -r | tail -n +"$((KEEP + 1))" | xargs -r rm -rf
echo "Backup written to $DEST"
