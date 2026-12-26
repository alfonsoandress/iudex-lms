# Política de Seguridad — IUDEX Academia (`iudex-lms`)

## Alcance

Este repositorio contiene exclusivamente el código fuente del LMS **IUDEX Academia** y un dataset sintético de demostración (`seed:demo`). No almacena credenciales de producción, datos personales de alumnos ni temarios con propiedad intelectual.

## Principios de Seguridad del Proyecto

- **Autorización en servidor:** Todas las rutas privadas validan sesión efímera, rol (`alumno` o `profesor`), whitelist activa en PostgreSQL, consentimiento RGPD y sesión única.
- **Protección de medios:** Los PDFs y segmentos HLS viven fuera de la raíz web (`/data/media`) y se sirven únicamente tras validación de Next.js mediante Nginx `X-Accel-Redirect`.
- **Minimización RGPD:** IP y User-Agent se almacenan como hashes con sal secreta rotada; nunca se registran en claro en logs.
- **Cero secretos en Git:** Todas las credenciales se inyectan mediante variables de entorno validadas al arrancar (*fail-fast*).

## Reportar una Vulnerabilidad

Si detectas una vulnerabilidad de seguridad, **no abras un Issue público**. Contacta directamente por correo a `iudexacademia@gmail.com` indicando:
1. Descripción clara del problema y su impacto potencial.
2. Pasos reproducibles en entorno local.
3. Propuesta de mitigación si la hubiera.
