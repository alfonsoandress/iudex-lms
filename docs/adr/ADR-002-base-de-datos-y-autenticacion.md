# ADR-002: Base de Datos y Autenticación — PostgreSQL 16 Local + Drizzle ORM + Better Auth

- **Estado:** Aceptado
- **Fecha:** 2026-12-26

## Contexto

La academia requiere soberanía total de los datos (0 €/mes, sin dependencia de plataformas cloud que puedan cambiar tarifas o pausar instancias inactivas), control estricto de Whitelist, sesiones efímeras anti-compartición y un bouncer de sesión única. El servidor dispone de 8 GB de RAM.

## Decisión

Ejecutar **PostgreSQL 16 (`postgres:16-alpine`)** localmente dentro de Docker Compose, acceder mediante **Drizzle ORM** (migraciones SQL versionadas y tipado estricto sin overhead) y gestionar la autenticación dentro de la propia aplicación con **Better Auth** (o **Auth.js**) integrado con Google OAuth y validación obligatoria contra la tabla de Whitelist en PostgreSQL.

## Alternativas Descartadas

- **Supabase (plan gratuito):** Dependencia externa, riesgo de pausa por inactividad y mayor fricción para implementar sesiones efímeras y bouncer de sesión única completamente controlados por backend.
- **SQLite:** Menor ergonomía para `LISTEN/NOTIFY` (ADR-005), concurrencia de escritura en simulacros y analítica temporal compleja.

## Consecuencias

- **Positivas:** Soberanía total, latencia de red < 1 ms entre Next.js y PostgreSQL, soporte nativo de `TIMESTAMPTZ`, `ENUM` y `LISTEN/NOTIFY`.
- **Negativas / Mitigación:** La responsabilidad de backups recae en nuestra operación; mitigado mediante `pg_dump` cifrado y automatizado fuera del disco de 21 GB (ADR-008).
