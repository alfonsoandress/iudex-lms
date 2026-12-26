# Changelog

Todos los cambios relevantes de **IUDEX Academia (`iudex-lms`)** se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Semantic Versioning](https://semver.org/lang/es/).

## [Unreleased]

## [0.1.0] - 2026-12-26

### Added
- Inicialización del repositorio `iudex-lms` separado del almacén privado de contenidos (`M0.2`).
- Especificación maestra (`docs/especificacion_IUDEX.md`), guía de arranque (`docs/guia_inicio_IUDEX.md`) y 8 ADRs cerrados (`docs/adr/ADR-001` a `ADR-008`, `M0.1`).
- Scaffolding de Next.js 16 (App Router, `output: 'standalone'`), TypeScript estricto, Tailwind CSS v4 con tokens corporativos IUDEX, validación *fail-fast* de variables de entorno con Zod, `/api/health/live` y tests unitarios en Vitest (`M0.3`).
- Ecosistema nativo de Antigravity (`AGENTS.md`, `.agents/rules/`, 6 skills en `.agents/skills/`, `.agents/hooks.json`) y guardia de secretos `scripts/check-no-secrets.sh` (`M0.4`).
- Entorno local `docker-compose.dev.yml` (PostgreSQL 16 Alpine + Nginx Alpine con `X-Accel-Redirect` y SSE) y pipeline de CI en GitHub Actions (`.github/workflows/ci.yml`, `M0.5`).
