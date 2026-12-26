---
description: Convenciones de diseño relacional, migraciones, zonas horarias y consultas en PostgreSQL 16 para IUDEX Academia.
---

# Reglas de Base de Datos y SQL (PostgreSQL 16)

1. **Migraciones Versionadas:** Todo cambio de esquema se realiza mediante archivos de migración ordenados y versionados. Prohibido modificar tablas manualmente en producción.
2. **Fechas y Zonas Horarias:** Todas las columnas de fecha/hora usan `TIMESTAMPTZ`. El calendario de publicación y los filtros analíticos se evalúan tomando como referencia `Europe/Madrid`.
3. **Integridad Relacional:**
   - Usar tipos `ENUM` para roles, estados de visibilidad, estados de sesión, tipos de evaluación y estados de solicitudes PDF/outbox.
   - Aplicar restricciones `UNIQUE` explícitas para garantizar idempotencia: `(sesion_id, pregunta_id)` en respuestas de evaluación, `clave_idempotencia` en `outbox_notificaciones` y unicidad de sesión activa por usuario.
4. **Mapeo de Nombres de Materiales:** La tabla `materiales` almacena `clave_almacenamiento` (ruta técnica única en `/data/media`), `titulo_visible` (nombre legible en la web) y `nombre_descarga` (nombre limpio para copias PDF), evitando duplicar archivos en disco.
5. **Tiempo Real sin Brokers:** La tutoría asimétrica utiliza `NOTIFY` desde PostgreSQL al insertar en `mensajes_tutoria` y `LISTEN` en el endpoint SSE, paginando el historial siempre por cursor (`(creado_en, id)`).
6. **Rendimiento:** Indexar claves foráneas frecuentes y consultas críticas (sesión activa por usuario, materiales publicados por fecha, mensajes por conversación/fecha, outbox pendiente).
