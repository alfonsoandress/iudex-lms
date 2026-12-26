---
name: pdf-watermark
description: >-
  Use this skill when implementing, modifying, or verifying server-side PDF
  watermarking with pdf-lib, one-time download tokens, concurrency limits, or
  automatic cleanup of temporary personalized PDFs.
---

# Motor de Copias PDF Personalizadas (`pdf-lib`)

En IUDEX **no se instala LaTeX ni Quarto en el servidor**. Todas las copias nominales se generan estampando los PDFs ya compilados de `/data/media`.

## Requisitos de Implementación

1. **Aprobación docente obligatoria:** Solo el rol `profesor` puede disparar la generación al aprobar una `solicitud_copia_pdf`. La operación debe ser idempotente.
2. **Concurrencia controlada (= 1):** Procesar un trabajo de estampado a la vez para evitar picos de RAM/CPU y proteger el servidor.
3. **Estampado con `pdf-lib`:**
   - Leer el PDF original desde `/data/media/<clave_almacenamiento>` (nunca aceptar rutas arbitrarias enviadas por el cliente; prevenir *path traversal*).
   - Estampar en cada página una marca de agua diagonal semitransparente + pie discreto con: **Nombre del alumno, DNI, fecha de emisión e ID de solicitud**.
   - Incrustar metadatos forenses en las propiedades del PDF.
   - Guardar el resultado en un directorio temporal privado fuera del acceso público (ej. `/data/tmp-pdf/<entrega_id>.pdf`).
4. **Canje de uso único:**
   - Al solicitar la descarga, validar que el usuario autenticado es el propietario de la solicitud.
   - Consumir el token de forma atómica en una transacción SQL (`canjeado_en = NOW() WHERE canjeado_en IS NULL AND expira_en > NOW()`).
   - Entregar el archivo con `Content-Disposition: attachment; filename="<nombre_descarga>"` vía Nginx `X-Accel-Redirect`.
5. **Limpieza automática:** Un cron periódico elimina ficheros temporales y registros expirados para no consumir el disco de 21 GB.
