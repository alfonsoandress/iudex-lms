# Registro de Decisiones Arquitectónicas (ADRs) — IUDEX LMS

Este directorio documenta las decisiones técnicas fundamentales de **IUDEX Academia (`iudex-lms`)**, el contexto que las motivó y los trade-offs asumidos para operar de forma 100% *self-hosted* en **Ubuntu Server LTS (8 GB RAM / 21 GB disco)**.

| ID | Título | Estado |
| :--- | :--- | :---: |
| [ADR-001](ADR-001-stack-web-fullstack.md) | Stack Web Full-Stack: Next.js App Router + TypeScript + Tailwind CSS | Aceptado |
| [ADR-002](ADR-002-base-de-datos-y-autenticacion.md) | Base de Datos y Auth: PostgreSQL 16 local + Drizzle ORM + Better Auth | Aceptado |
| [ADR-003](ADR-003-almacenamiento-local-y-nginx.md) | Almacenamiento Local `/data/media` sin Duplicar `shared/` + Nginx `X-Accel-Redirect` | Aceptado |
| [ADR-004](ADR-004-estampado-pdf-ligero.md) | Copias PDF Personalizadas mediante Estampado Ligero con `pdf-lib` | Aceptado |
| [ADR-005](ADR-005-tiempo-real-sse-postgres.md) | Tutoría en Tiempo Real con Server-Sent Events (SSE) + PostgreSQL `LISTEN/NOTIFY` | Aceptado |
| [ADR-006](ADR-006-notificaciones-telegram.md) | Notificaciones y Alertas mediante Telegram Bot API | Aceptado |
| [ADR-007](ADR-007-alcance-analitico-sin-llm-v1.md) | Alcance Analítico en v1.0 sin Motor LLM Externo | Aceptado |
| [ADR-008](ADR-008-despliegue-docker-compose-y-contingencia.md) | Despliegue Portable con Docker Compose, Cloudflare Tunnel e Higiene de 21 GB | Aceptado |
