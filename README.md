# IUDEX Academia — LMS Self-Hosted (`iudex-lms`)

> Aula virtual cerrada y 100% *self-hosted* diseñada a medida para opositores a la **Administración de Justicia** en España (Auxilio Judicial y Tramitación Procesal).

## Visión General

**IUDEX LMS** centraliza temarios PDF protegidos, vídeo explicativo en streaming HLS, simulacros tipo test, casos prácticos con enunciado compartido, flashcards, tutoría asimétrica en tiempo real y analítica académica en un único despliegue portable con **Docker Compose**, optimizado para correr en un servidor dedicado **Ubuntu Server (8 GB RAM / 21 GB disco)** a coste **0 €/mes**.

## Arquitectura

```mermaid
flowchart LR
    Cliente["Navegador (Landing / Aula / Torre de Control)"] -->|HTTPS| CF["Cloudflare (DNS + TLS + Failover Pages)"]
    CF --> TUN["cloudflared Tunnel"]
    TUN --> NGINX["Nginx (Reverse Proxy + X-Accel-Redirect)"]
    NGINX --> APP["Next.js App Router (TS + Better Auth + pdf-lib + SSE)"]
    NGINX -->|Entrega directa protegida| MEDIA[("/data/media (PDF + HLS)")]
    APP <--> DB[("PostgreSQL 16 (Datos + LISTEN/NOTIFY)")]
    APP --> TG["Telegram Bot API"]
```

## Stack Tecnológico

- **Web Full-Stack:** Next.js (App Router, `output: 'standalone'`) + TypeScript estricto + Tailwind CSS
- **Base de Datos y Auth:** PostgreSQL 16 + Drizzle ORM + Better Auth (Google OAuth + Whitelist en BD)
- **Entrega de Medios:** Volumen local `/data/media` (sin duplicados; mapeo de nombres legibles en BD) + Nginx `X-Accel-Redirect`
- **Copias PDF Personalizadas:** Estampado ligero en servidor con `pdf-lib` (marca de agua nominal + token de canje único)
- **Tiempo Real (Tutoría):** Server-Sent Events (SSE) + PostgreSQL `LISTEN/NOTIFY`
- **Notificaciones:** Telegram Bot API + cola Outbox idempotente
- **Infraestructura:** Docker Compose + Cloudflare Tunnel + GitHub Actions CI/CD

## Documentación del Proyecto

- [Especificación Maestra de Requisitos](docs/especificacion_IUDEX.md)
- [Registro de Decisiones Arquitectónicas (ADRs)](docs/adr/README.md)
- [Guía de Arranque y Flujo GitHub](docs/guia_inicio_IUDEX.md)
- [Política de Seguridad](SECURITY.md)
- [Historial de Cambios](CHANGELOG.md)

## Arranque en Desarrollo Local

Requisitos previos: **Node.js 22+**, **pnpm 11+** y **Docker** (Docker Desktop o OrbStack).

```bash
# 1. Instalar dependencias
pnpm install

# 2. Copiar plantilla de entorno
cp .env.example .env.local

# 3. Levantar PostgreSQL 16 y Nginx (X-Accel-Redirect) en local
docker compose -f docker-compose.dev.yml up -d

# 4. Aplicar migraciones y poblar con el dataset sintético de demo
pnpm run db:migrate
pnpm run seed:demo

# 5. Iniciar la aplicación Next.js
pnpm dev
```

- Aplicación directa: `http://localhost:3000`
- A través de Nginx (con `X-Accel-Redirect` y SSE): `http://localhost:8080`
- Comprobación de calidad local:

```bash
pnpm run check:secrets && pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Estado Actual

- **Hito 0 (`v0.1.0`):** Setup, ADRs, Docker Compose local y CI en GitHub Actions.
- **Siguiente hito (`M1`):** Modelo de datos PostgreSQL 16, migraciones Drizzle, `seed:demo` y pipeline de ingesta Python.

## Licencia

Distribuido bajo licencia [MIT](LICENSE). Este repositorio no incluye propiedad intelectual de la academia ni datos reales de alumnos.
