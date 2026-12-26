# ADR-005: Tutoría en Tiempo Real con Server-Sent Events (SSE) + PostgreSQL `LISTEN/NOTIFY`

- **Estado:** Aceptado
- **Fecha:** 2026-12-26

## Contexto

El sistema de tutoría asimétrica (alumno ↔ profesor) requiere entrega instantánea de mensajes sin depender de servicios cloud externos ni introducir brokers de mensajería pesados (Redis/RabbitMQ) que consuman recursos innecesarios.

## Decisión

Implementar el tiempo real de tutoría de forma 100% local utilizando **HTTP `POST`** para el envío de mensajes y **Server-Sent Events (SSE)** conectados a **`LISTEN/NOTIFY` de PostgreSQL 16** para la entrega instantánea al destinatario autorizado, con historial paginado por cursor y resincronización automática tras reconexión.

## Alternativas Descartadas

- **Supabase Realtime / Pusher / Ably:** Dependencia de servicios externos.
- **Socket.io + Redis:** Complejidad e infraestructura innecesaria para un chat 1-a-1 de academia pequeña/mediana (< 100 alumnos).

## Consecuencias

- **Positivas:** Cero dependencias nuevas, nativo sobre HTTP/TLS y Cloudflare Tunnel, consumo mínimo de RAM y código limpio muy atractivo para portfolio.
- **Negativas / Mitigación:** Nginx debe desactivar el buffering (`proxy_buffering off`) en la ruta SSE para entregar eventos sin retraso.
