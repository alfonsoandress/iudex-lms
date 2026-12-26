# ADR-003: Almacenamiento Local `/data/media` sin Duplicar `shared/` + Nginx `X-Accel-Redirect`

- **Estado:** Aceptado
- **Fecha:** 2026-12-26

## Contexto

El servidor tiene **21 GB de disco** y el material docente (631 PDFs + 83 vídeos) ocupa ~4–5,5 GB. Además, la carpeta local `shared/` contiene los mismos archivos que `lib/` con nombres legibles para el alumno. Servir PDFs y segmentos HLS leyendo buffers desde Node.js penalizaría la RAM y el rendimiento.

## Decisión

1. Almacenar una **única copia canónica** de cada PDF compilado y cada vídeo transcodificado a HLS en un volumen local protegido (`/data/media`), identificado por clave técnica estable. **No se copia ni duplica `shared/` en el servidor.**
2. Resolver el mapeo de nombres legibles (`titulo_visible` para la web y `nombre_descarga` para copias autorizadas) directamente en la tabla `materiales` de PostgreSQL.
3. Proteger todos los recursos mediante **Nginx `X-Accel-Redirect`**: Next.js valida sesión, rol, consentimiento RGPD y calendario de publicación, y responde con la cabecera interna para que Nginx entregue el archivo desde `/data/media` (montado en solo lectura `:ro`).

## Alternativas Descartadas

- **Cloudflare R2 / S3 externo:** Descartado por decisión de mantener el 100% de los datos y medios dentro del servidor propio.
- **Servir archivos con `fs.readFile` en Next.js:** Consumo innecesario de RAM y peor rendimiento en streaming de vídeo HLS.

## Consecuencias

- **Positivas:** Cero duplicación en disco, entrega de medios ultrarrápida con consumo mínimo de RAM y URLs internas inaccesibles sin autorización previa.
- **Negativas / Mitigación:** Los 21 GB limitan el crecimiento indefinido de vídeos; mitigado con compresión HLS eficiente, alertas al 80% y volumen Docker fácil de mover a un disco mayor o VPS.
