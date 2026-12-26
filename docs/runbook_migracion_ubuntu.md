# Runbook de Migración Futura a Ubuntu Server (2 GB RAM / 20 GB Disco)

> **Estado actual:** Moodle permanece intacto en producción mientras los alumnos cursan la convocatoria vigente. Este runbook se ejecutará **únicamente al finalizar la convocatoria** y cuando exista acceso SSH al servidor real.

## 1. Reglas de Hardware (2 GB RAM / 20 GB Disco)
- **Prohibido** ejecutar `docker build` o `pnpm build` en el servidor Ubuntu. Construir la imagen Docker en local o GitHub Actions (`Dockerfile` Alpine multi-stage) y descargarla con `docker compose pull`.
- **Prohibido** duplicar `shared/`: sincronizar únicamente los archivos canónicos en `/data/media`.
- Rotación de logs Docker limitada a `10m × 3` y `journald` a `100 MB`.

## 2. Preparación del Servidor vía SSH
1. Respaldar Moodle actual y comprobar espacio libre (`df -h` y `free -m`).
2. Crear directorios de datos:
   ```bash
   sudo mkdir -p /data/media /data/tmp-pdf /var/backups/iudex
   ```
3. Sincronizar materiales canónicos y HLS desde el equipo local:
   ```bash
   rsync -avz --delete ./media_preparado/ usuario@servidor:/data/media/
   ```
4. Configurar `.env.production` (Google OAuth, `DATABASE_URL`, `AUTH_SECRET`, `SECURITY_HASH_SALT`, `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `CLOUDFLARE_TUNNEL_TOKEN`).

## 3. Arranque y Corte
```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```
Configurar `cron` en el host para ejecutar cada 5 minutos el mantenimiento (`POST /api/cron/notificaciones` con `Authorization: Bearer $CRON_SECRET`) y diariamente a las 03:00 `scripts/backup-db.sh`.
