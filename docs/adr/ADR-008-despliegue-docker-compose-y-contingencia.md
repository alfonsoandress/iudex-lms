# ADR-008: Despliegue Portable con Docker Compose, Cloudflare Tunnel e Higiene de 21 GB

- **Estado:** Aceptado
- **Fecha:** 2026-12-26

## Contexto

La plataforma se desplegará en un servidor **Ubuntu Server LTS con 8 GB de RAM y 21 GB de almacenamiento**, expuesto por HTTPS sin abrir puertos en el router y coexistiendo inicialmente con la instalación actual de Moodle hasta completar el corte definitivo.

## Decisión

1. Orquestar todos los servicios (`iudex-web`, `postgres:16-alpine`, `nginx:alpine`, `cloudflared`) mediante **Docker Compose**.
2. **Prohibir builds en el servidor:** compilar la imagen multi-stage Alpine en GitHub Actions (GHCR) o en local y desplegar solo mediante `docker compose pull && docker compose up -d` seguido de `docker image prune -f`.
3. Aplicar **higiene estricta de disco** para proteger los 21 GB: rotación de logs Docker (`max-size: 10m`, `max-file: 3`), `journald` limitado a 100 MB, backups de PostgreSQL exportados fuera del servidor y alerta automática por Telegram al superar el 80% de ocupación.
4. Mantener una **página estática de contingencia** en Cloudflare Pages ante caídas del túnel/hardware y realizar el corte desde Moodle validando primero en `beta.<dominio>`.

## Alternativas Descartadas

- **Instalación manual nativa sin contenedores:** Menos reproducible, mayor fricción al replicar el entorno local en el servidor y menor portabilidad hacia un VPS futuro.

## Consecuencias

- **Positivas:** Entorno 100% reproducible entre desarrollo y producción, migración en minutos a cualquier VPS si crece la academia y estándar profesional muy valorado en portfolio.
- **Negativas / Mitigación:** Docker consume ~1,5–2 GB adicionales en imágenes; controlado mediante imágenes Alpine mínimas y poda automática tras cada despliegue.
