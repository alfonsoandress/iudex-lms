#!/usr/bin/env bash
set -euo pipefail

# Compressed PostgreSQL 16 backup with 7-day local retention (designed for 20 GB disk).
BACKUP_DIR="${BACKUP_DIR:-/var/backups/iudex}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-iudex-postgres}"
DB_USER="${POSTGRES_USER:-iudex}"
DB_NAME="${POSTGRES_DB:-iudex}"
STAMP="$(date +%Y%m%d_%H%M%S)"

mkdir -p "$BACKUP_DIR"
OUT_FILE="$BACKUP_DIR/iudex_${STAMP}.sql.gz"

docker exec "$CONTAINER_NAME" pg_dump -U "$DB_USER" "$DB_NAME" | gzip -9 > "$OUT_FILE"
find "$BACKUP_DIR" -name "iudex_*.sql.gz" -mtime +7 -delete

echo "[backup-db] OK: $OUT_FILE"
