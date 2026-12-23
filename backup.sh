#!/usr/bin/env bash
# Daily backup of the database and uploaded files. Run from cron on the server.
set -euo pipefail
cd "$(dirname "$0")"
DIR=/var/backups/servicedesk
mkdir -p "$DIR"
STAMP=$(date +%F)

# database
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U "$(grep POSTGRES_USER .env | cut -d= -f2)" "$(grep POSTGRES_DB .env | cut -d= -f2)" \
  | gzip > "$DIR/db_$STAMP.sql.gz"

# uploaded photos / signatures / bills
docker run --rm -v "$(basename "$PWD")_uploads:/data:ro" -v "$DIR:/backup" alpine \
  tar czf "/backup/uploads_$STAMP.tar.gz" -C /data .

# keep 30 days
find "$DIR" -type f -mtime +30 -delete
