---
name: deploy-docker
description: >-
  Use this skill when configuring Dockerfiles, docker-compose files, Nginx
  X-Accel-Redirect, Cloudflare Tunnel, disk hygiene on the 21 GB Ubuntu Server,
  backups, or zero-downtime cutover from Moodle.
---

# Despliegue Docker Compose en Ubuntu Server (8 GB RAM / 21 GB Disco)

## Reglas Innegociables de Producción

1. **Cero builds en el servidor:** Construir siempre la imagen `iudex-web` (multi-stage con `node:22-alpine` y `output: 'standalone'`) en GitHub Actions (GHCR) o en el Mac. En Ubuntu Server solo se ejecuta `docker compose pull && docker compose up -d`.
2. **Higiene obligatoria del disco de 21 GB:**
   - Configurar rotación de logs en todos los servicios de `docker-compose.prod.yml` (`logging: driver: json-file`, `max-size: "10m"`, `max-file: "3"`).
   - Limitar `systemd-journald` a 100 MB (`SystemMaxUse=100M`).
   - Ejecutar `docker image prune -f` tras cada despliegue exitoso.
   - Mantener una alerta diaria por Telegram si el uso de `/` supera el **80%**.
3. **Entrega segura de medios:** Nginx monta `/data/media` en modo solo lectura (`:ro`) y sirve archivos exclusivamente bajo una `location internal;` invocada por la cabecera `X-Accel-Redirect` de Next.js.
4. **Backups fuera del servidor:** `pg_dump` comprimido y cifrado exportado fuera del disco de 21 GB (al equipo local o almacenamiento externo), con ensayo periódico de restauración.
5. **Corte seguro desde Moodle (Zero-Downtime Cutover):**
   - Desplegar y validar primero en `beta.<dominio>` mediante una ruta adicional en `cloudflared`.
   - Mantener una página estática de contingencia en Cloudflare Pages.
   - Solo cuando el profesor valide `beta.<dominio>`, conmutar `aula.<dominio>` conservando el respaldo frío de Moodle.
