---
name: content-ingestion
description: >-
  Use this skill when writing or running offline Python ETL scripts to map
  canonical lib/ materials to human-readable titles, parse Moodle GIFT quizzes
  or Casos Practicos, transcode MP4 videos to HLS, or sync /data/media to the
  Ubuntu Server.
---

# Pipeline de Ingesta de Contenidos (Python Offline)

Este pipeline corre **siempre en el equipo local del desarrollador** (nunca en el servidor de 21 GB ni dentro de Next.js) y mantiene la propiedad intelectual completamente fuera del repositorio público `iudex-lms`.

## Principio de Cero Duplicación (`lib/` vs `shared/`)

- No copiar `shared/` al servidor.
- Tomar una única fuente canónica de PDFs compilados y vídeos MP4, asignando a cada recurso:
  - `clave_almacenamiento`: ruta técnica estable en `/data/media` (ej. `org-judicial/tema-01/apartado-01.pdf`).
  - `titulo_visible`: nombre limpio y legible para la web (ej. `Tema 1 - Apartado 1. La Constitución Española de 1978`).
  - `nombre_descarga`: nombre limpio para descargas autorizadas de copias estampadas.

## Pasos del Pipeline

1. **Generar manifiesto declarativo:** Escanear los archivos fuente, calcular checksums SHA-256 y producir un JSON validado con la jerarquía `Bloque → Tema → Subtema → Material`.
2. **Importar cuestionarios (229 GIFT + 35 Casos Prácticos):**
   - Parsear los `.txt` GIFT de `moodle/scripts/` y los enunciados + preguntas de Casos Prácticos de `lib/tests/practicos/`.
   - Validar antes de insertar: enunciado no vacío, al menos 3–4 opciones, exactamente 1 respuesta correcta y codificación UTF-8 limpia.
   - Insertar de forma idempotente en PostgreSQL (`ON CONFLICT DO UPDATE`).
3. **Transcodificar vídeos a HLS:** Convertir los 83 MP4 con `ffmpeg` a segmentos `.ts`/`.m4s` + manifiesto `.m3u8` (perfil H.264/AAC optimizado para ocupar el mínimo espacio posible dentro del presupuesto de 4–5,5 GB).
4. **Sincronizar al servidor:** Usar `rsync -avz --delete` sobre SSH hacia `/data/media` en Ubuntu Server y comprobar el espacio libre restante (`df -h`).
