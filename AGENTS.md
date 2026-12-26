---
description: Reglas globales del proyecto IUDEX Academia (LMS self-hosted en Next.js, TypeScript, PostgreSQL 16 y Docker Compose).
---

# AGENTS.md — IUDEX Academia LMS

## 1. Contexto del Proyecto y Perfil del Usuario

IUDEX Academia es un LMS cerrado y 100% *self-hosted* para opositores a la Administración de Justicia (Auxilio Judicial y Tramitación Procesal), diseñado con calidad de ingeniería orientada a portfolio profesional en GitHub (`iudex-lms`).

- **Especificación maestra:** `features/src/especificacion_IUDEX.md` (o `docs/especificacion_IUDEX.md` una vez copiada al repo `iudex-lms`).
- **Perfil del desarrollador:** Estudiante de Ciencia de Datos (domina Python y datos, aprendiendo desarrollo Full-Stack y DevOps). Explica las decisiones arquitectónicas en lenguaje claro y didáctico dentro de los **Walkthroughs** y **Planes**, nunca ensuciando el código fuente.

## 2. Stack Tecnológico Cerrado

- **Aplicación Web (Full-Stack):** Next.js (App Router, `output: 'standalone'`) + TypeScript en modo estricto (`strict: true`) + Tailwind CSS.
- **Base de Datos y Auth:** PostgreSQL 16 local (Docker) + ORM tipado (Drizzle ORM) + Better Auth (o Auth.js) con Google OAuth y Whitelist en BD.
- **Almacenamiento de Medios:** Volumen local `/data/media` (sin duplicar `shared/`; el mapeo de nombres legibles vive en PostgreSQL) servido mediante Nginx `X-Accel-Redirect`.
- **Copias PDF Personalizadas:** Estampado ligero server-side con `pdf-lib` (concurrencia = 1). Prohibido instalar TeXLive/LaTeX en el servidor.
- **Tiempo Real (Tutoría):** Server-Sent Events (SSE) + PostgreSQL `LISTEN/NOTIFY`. Prohibido añadir servicios externos o brokers pesados.
- **Notificaciones:** Telegram Bot API (grupos/canales de alumnos y alertas privadas al profesor). Sin WhatsApp ni LLM en v1.0.
- **Despliegue:** Docker Compose + Cloudflare Tunnel en **Ubuntu Server LTS (8 GB RAM / 21 GB disco)**.
- **Scripts de Ingesta Offline:** Python 3 (ejecutados en el equipo local del desarrollador, nunca en el servidor).

## 3. Restricciones de Hardware (8 GB RAM / 21 GB Disco)

- **Nunca** ejecutar `docker build` ni compilar bundles en el servidor de producción (construir siempre en CI o en local y desplegar imágenes Alpine mínimas).
- **Nunca** cargar PDFs o vídeos completos en la RAM de Node/Next.js; la entrega de binarios se delega siempre a Nginx vía `X-Accel-Redirect`.
- **Nunca** duplicar `shared/` en el servidor; almacenar una única copia canónica por recurso y resolver `titulo_visible` y `nombre_descarga_limpio` desde PostgreSQL.
- **Nunca** incluir archivos reales de la academia (PDFs, MP4s, backups de Moodle, datos de alumnos) en el repositorio GitHub `iudex-lms`. Usar siempre `seed:demo` para datos de desarrollo y portfolio.

## 4. Estándares de Código (Portfolio / CV)

- **Prohibido** escribir comentarios línea por línea tipo tutorial o marcas de delimitadores (`// === INICIO TAREA ===`).
- Código autoexplicativo, nombres claros, tipado estricto (sin `any` injustificados), JSDoc en funciones/contratos públicos y comentarios breves solo para explicar el *porqué* de decisiones no obvias.
- Toda funcionalidad nueva sigue el flujo **Issue → Rama (`feat/<num>-<slug>`) → Plan → Implementación + Tests → Commit Convencional → PR → Walkthrough**.
- **Pirámide de Testing:** calidad estática (typecheck + lint) → tests unitarios (Vitest) → tests de integración contra PostgreSQL de test → E2E selectivos (Playwright) y verificación visual con el subagente `browser`.

## 5. Skills Disponibles en `.agents/skills/`

Activa la skill correspondiente cuando trabajes en su dominio:
- `github-workflow`: ramas, Conventional Commits, PRs, Milestones y Releases.
- `db-migrations`: migraciones SQL, aislamiento de roles y `seed:demo`.
- `content-ingestion`: scripts Python de mapeo de nombres, GIFT, Casos Prácticos y HLS.
- `pdf-watermark`: estampado con `pdf-lib`, canje único y limpieza de temporales.
- `e2e-verification`: pirámide de pruebas y validación visual con `browser`.
- `deploy-docker`: Docker Compose, Cloudflare Tunnel e higiene del disco de 21 GB.
