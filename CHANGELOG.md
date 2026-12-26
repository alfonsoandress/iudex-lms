# Changelog

Todos los cambios relevantes de **IUDEX Academia (`iudex-lms`)** se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Semantic Versioning](https://semver.org/lang/es/).

## [Unreleased]

## [1.0.0] - 2026-12-26

### Added
- Empaquetado de producción minimalista (`Dockerfile` multi-stage Alpine `output: 'standalone'`, `docker-compose.prod.yml` optimizado para Ubuntu Server 2 GB RAM / 20 GB disco con rotación de logs y `scripts/backup-db.sh`) (`M8.1`).
- Acceso rápido local exclusivo de desarrollo (`/dev-login` + `POST /api/auth/dev-login`, bloqueado con HTTP 404 en producción) para probar la plataforma al instante como Profesor o Alumna del dataset `seed:demo` (`M8.1`).
- Documentación operativa completa: `docs/guia_profesor.md` y `docs/runbook_migracion_ubuntu.md` (preparado para la migración futura tras la convocatoria sin tocar Moodle actual) (`M8.1`).

## [0.8.0] - 2026-12-26

### Added
- Landing Page pública SEO responsiva en `/` con presentación de Auxilio Judicial y Tramitación Procesal, metodología IUDEX, contacto y acceso Google OAuth (`M7.1`).
- Motor de notificaciones Telegram Bot API con outbox idempotente (`telegram-service.ts`), endpoint cron `/api/cron/notificaciones` protegido con `CRON_SECRET`, limpieza de temporales PDF y alertas de disco > 80% (`M7.2`).

## [0.7.0] - 2026-12-26

### Added
- Gestión de alumnos y lista blanca CRUD (`students-service.ts`, `/api/profesor/alumnos`, `/profesor/alumnos`) con sincronización atómica entre `autorizaciones_acceso` y `perfiles` (`M6.1`).
- Gestor de visibilidad y calendario docente (`calendar-service.ts`, `/api/profesor/calendario`, `/profesor/calendario`) sin subida de binarios (`M6.2`).
- Motor de estampado PDF forense server-side con `pdf-lib` (`watermark-engine.ts`, concurrencia = 1, marca diagonal, pie forense, token único SHA-256 y limpieza de temporales) y cola docente `/profesor/solicitudes-pdf` (`M6.3`).
- Dashboard de analítica académica en vivo (`analytics-service.ts`, `/api/profesor/analitica`, `/profesor`) con tiempo de estudio, nota media, top 5 preguntas falladas y alertas de inactividad (`M6.4`).

## [0.6.0] - 2026-12-26

### Added
- Servicio de tutoría asimétrica 1-a-1 (`tutoring-service.ts`), presencia online/offline derivada del heartbeat (`< 3 min`), `pg_notify('iudex_tutoria', ...)` y endpoints REST (`GET /api/tutoria/conversaciones`, `GET/POST /api/tutoria/mensajes`, `POST /api/tutoria/leidos`) (`M5.1`).
- Stream en tiempo real `GET /api/tutoria/stream` con Server-Sent Events (SSE) y hub compartido `TutoringNotificationHub` sobre una única conexión PostgreSQL `LISTEN` por proceso (`M5.2`).
- Panel lateral derecho colapsable del alumno (`StudentTutoringDrawer`) en `/aula/*`, bandeja dual estilo Slack del profesor (`/profesor/tutoria`) y navegación lateral docente (`ProfesorSidebarNav`) (`M5.3`).

## [0.5.0] - 2026-12-26

### Added
- Motor de puntuación oficial de oposiciones de Justicia (`+1` acierto, `−0,25` fallo configurable, `0` blanco) y servicio transaccional `evaluation-service.ts` para Tests y Casos Prácticos con ocultación estricta de claves correctas durante el examen (`M4.1`).
- Endpoints REST protegidos (`GET /api/aula/evaluaciones`, `POST /api/aula/evaluaciones/[id]/intentos`, `PATCH /api/aula/intentos/[id]/respuestas`, `POST /api/aula/intentos/[id]/finalizar`, `POST /api/aula/intentos/[id]/incidencias`) y servicio `integrity-service.ts` con auditoría y congelación automática por umbral (`M4.2`).
- Catálogo `/aula/evaluaciones` y runner interactivo `/aula/evaluaciones/[id]` con **pantalla dividida para Casos Prácticos** (`enunciado_compartido` fijo a la izquierda + cuestionario a la derecha), autoguardado inmediato y revisión normativa post-entrega (`M4.3`).
- Monitor pasivo de integridad (`ExamIntegrityMonitor`) sin cámara ni micrófono y **Cuaderno de Preguntas Falladas** (`GET /api/aula/fallos` + `/aula/fallos`) consolidando errores históricos por frecuencia y recencia (`M4.4`).

### Removed
- Eliminadas las tablas y referencias de flashcards (`drizzle/0003_drop_flashcards.sql`: `flashcards`, `sesiones_flashcards`, `respuestas_flashcards`) para centrar la plataforma en Tests y Casos Prácticos (`M4.1`).

## [0.4.0] - 2026-12-26

### Added
- Motor de calendario docente con zona horaria `Europe/Madrid`, árbol jerárquico autorizado `Bloque -> Tema -> Subtema -> Material` y endpoint `GET /api/aula/navegacion` sin exponer claves internas de disco (`M3.1`).
- Endpoints protegidos de entrega de medios `GET /api/aula/materiales/[id]/archivo` y `GET /api/aula/materiales/[id]/hls/[segment]` con prevención de *path traversal* y delegación directa a Nginx vía `X-Accel-Redirect` + `Cache-Control: no-store` (`M3.2`).
- Navegación lateral colapsable en modo oscuro (`slate-900`), elementos futuros bloqueados con fecha de Madrid, dashboard `/aula` y vista `/aula/material/[id]` (`M3.3`).
- Visor PDF protegido en `<canvas>` (`pdfjs-dist` con carga diferida `next/dynamic`), renderizado página a página, bloqueo de impresión/descarga y marca de agua dinámica con email y DNI (`M3.4`).
- Reproductor de vídeo HLS protegido (`hls.js` + HLS nativo en Safari con carga diferida), controles pedagógicos (1x–2x, ±10 s, atajos de teclado), limpieza de buffers y marca de agua sobre fondo oscuro (`M3.5`).
- Flujo de solicitud de copia PDF personalizada (`POST`/`GET /api/aula/solicitudes-pdf`) idempotente y canje atómico de descarga única (`POST /api/aula/solicitudes-pdf/[id]/descarga`) en PostgreSQL 16 con `X-Accel-Redirect` y `nombre_descarga` limpio (`M3.6`).

## [0.3.0] - 2026-12-26

### Added
- Autenticación Google OAuth 2.0 con PKCE (\`S256\`), cookie de estado firmada anti-CSRF, cookie de sesión estrictamente efímera (\`HttpOnly\`, sin \`Max-Age\`/\`Expires\`) y gestión transaccional de sesiones en PostgreSQL (\`M2.1\`).
- Callback \`/api/auth/google/callback\` con verificación estricta de Whitelist en \`autorizaciones_acceso\`, aprovisionamiento automático en primer acceso de invitados y pantalla \`/auth-error\` sin enumeración de usuarios (\`M2.2\`).
- Guard de rutas por rol (\`/aula\` vs \`/profesor\`) y doble barrera Desktop-Only (\`>1024 px\`, servidor con \`User-Agent\` + Client Hints y cliente con viewport/puntero) (\`M2.3\`).
- Modal RGPD ineludible en primer acceso, endpoint transaccional idempotente \`POST /api/privacidad/aceptar\` y página pública versionada \`/privacidad\` (\`M2.4\`).
- Bouncer de sesión única (\`session_superseded\`), monitor de heartbeat cada 60 s solo en pestaña visible, endpoint \`POST /api/sesiones/heartbeat\` y cierre automático tras 3 min de inactividad (\`M2.5\`).
- Hardening HTTP global (CSP, \`nosniff\`, \`DENY\`, \`Referrer-Policy\`, \`Permissions-Policy\`, \`HSTS\`), guarda de origen en mutaciones, rate limiter ligero acotado en memoria y auditoría con hashes HMAC con sal y redacción de claves sensibles (\`M2.6\`).

## [0.2.0] - 2026-12-26

### Added
- Drizzle ORM sobre PostgreSQL 16 con 3 migraciones versionadas (\`0000\`–\`0002\`, 22 tablas completas): identidad/whitelist/RGPD/sesiones/auditoría (\`M1.1\`), currículo con mapeo de nombres sin duplicar \`shared/\` y motor de evaluación incluyendo Casos Prácticos y flashcards (\`M1.2\`), y copias PDF personalizadas, tutoría SSE y outbox de Telegram (\`M1.3\`).
- Capa de repositorios tipados (\`src/db/repositories/\`) con guardas de cuenta activa, consentimiento RGPD, visibilidad por calendario y aislamiento estricto entre alumnos, más matriz de 13 tests de integración reales en PostgreSQL 16 ejecutados en CI (\`M1.4\`).
- Script idempotente \`pnpm run seed:demo\` con dataset sintético realista para desarrollo y portfolio (\`M1.5\`).
- CLI offline en Python 3 (\`scripts/ingest/\`) para parseo y validación de cuestionarios GIFT y Casos Prácticos \`.qmd\`, generación de manifiesto de nombres canónicos y comandos \`ffmpeg\` (HLS) / \`rsync\` hacia \`/data/media\` (\`M1.6\`).

## [0.1.0] - 2026-12-26

### Added
- Inicialización del repositorio `iudex-lms` separado del almacén privado de contenidos (`M0.2`).
- Especificación maestra (`docs/especificacion_IUDEX.md`), guía de arranque (`docs/guia_inicio_IUDEX.md`) y 8 ADRs cerrados (`docs/adr/ADR-001` a `ADR-008`, `M0.1`).
- Scaffolding de Next.js 16 (App Router, `output: 'standalone'`), TypeScript estricto, Tailwind CSS v4 con tokens corporativos IUDEX, validación *fail-fast* de variables de entorno con Zod, `/api/health/live` y tests unitarios en Vitest (`M0.3`).
- Ecosistema nativo de Antigravity (`AGENTS.md`, `.agents/rules/`, 6 skills en `.agents/skills/`, `.agents/hooks.json`) y guardia de secretos `scripts/check-no-secrets.sh` (`M0.4`).
- Entorno local `docker-compose.dev.yml` (PostgreSQL 16 Alpine + Nginx Alpine con `X-Accel-Redirect` y SSE) y pipeline de CI en GitHub Actions (`.github/workflows/ci.yml`, `M0.5`).
