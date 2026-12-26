---
name: db-migrations
description: >-
  Use this skill when creating or modifying PostgreSQL 16 database tables,
  enums, indexes, migrations, role-isolation tests, or the seed:demo synthetic
  dataset for iudex-lms.
---

# Migraciones y Datos — PostgreSQL 16 (IUDEX)

## Procedimiento para Cambios de Esquema

1. **Diseñar antes de migrar:** Verificar que el cambio respeta el modelo relacional de `especificacion_IUDEX.md` y las reglas de `.agents/rules/database-and-sql.md` (`TIMESTAMPTZ`, `ENUM`, restricciones `UNIQUE` de idempotencia).
2. **Generar migración versionada:** Crear el archivo de migración mediante el ORM elegido (Drizzle Kit) sin editar nunca migraciones ya aplicadas en producción.
3. **Probar en BD limpia:** Ejecutar la migración desde cero contra una base de datos de test (Docker) y comprobar que no hay errores ni advertencias.
4. **Verificar índices y rendimiento:** En consultas críticas (heartbeat, calendario, tutoría paginada, agregados analíticos), validar con `EXPLAIN ANALYZE` sobre datos de prueba.
5. **Actualizar `seed:demo`:** Si se añaden tablas o columnas obligatorias, actualizar el script idempotente `seed:demo` con datos sintéticos (nunca datos reales de alumnos ni temario con copyright).
6. **Tests de aislamiento:** Añadir o ampliar los tests de integración comprobando que un alumno no puede leer ni modificar registros ajenos ni materiales con `fecha_publicacion > NOW()`.
