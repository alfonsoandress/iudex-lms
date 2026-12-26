# ADR-006: Notificaciones y Alertas mediante Telegram Bot API

- **Estado:** Aceptado
- **Fecha:** 2026-12-26

## Contexto

La academia necesita enviar avisos automáticos al grupo/canal de alumnos cuando el calendario publica nuevos materiales y enviar alertas privadas inmediatas al profesor (solicitudes de copia PDF, anomalías en tests, alertas de disco > 80%). La API oficial de WhatsApp Cloud de Meta no soporta envío libre a grupos tradicionales y exige plantillas aprobadas/costes por conversación; emular WhatsApp Web (Baileys) viola términos de servicio y arriesga el bloqueo de la cuenta.

## Decisión

Utilizar exclusivamente **Telegram Bot API** mediante peticiones HTTP estándar (`fetch`) backed por una cola **Outbox idempotente** en PostgreSQL (`outbox_notificaciones`). Se descarta WhatsApp de forma definitiva.

## Alternativas Descartadas

- **WhatsApp Cloud API (Meta):** Sin soporte de grupos tradicionales y mayor fricción administrativa/coste.
- **Baileys / Scraping WhatsApp Web:** Frágil, consume memoria y conlleva riesgo de suspensión de cuenta.

## Consecuencias

- **Positivas:** 100% gratuito, soporte nativo de grupos/canales y chats privados, API trivial y alineado con el canal oficial existente de la academia (`@iudexacademia`).
- **Negativas / Mitigación:** Requiere que los alumnos estén en el grupo/canal de Telegram de la academia (práctica ya habitual en IUDEX).
