---
name: e2e-verification
description: >-
  Use this skill when designing, running, or verifying tests in iudex-lms across
  the Testing Pyramid (static checks, Vitest unit/integration tests, Playwright
  E2E suites, and visual verification with the browser subagent).
---

# Verificación y Pirámide de Testing (IUDEX)

No usar Playwright para probar lógica pura o esquemas de base de datos. Aplicar siempre el nivel más rápido y fiable de la pirámide:

## 1. Nivel Estático (Siempre)
- `typecheck` (TypeScript estricto sin errores) y `lint`.
- Comprobar que no se filtran secretos ni variables privadas en código cliente.

## 2. Nivel Unitario (Vitest — Milisegundos)
Probar aquí toda lógica pura:
- Regla de visibilidad por calendario en `Europe/Madrid` (incluyendo cambios horario verano/invierno).
- Clasificación de dispositivo multiplataforma (móvil, tablet, escritorio).
- Parsers de GIFT y Casos Prácticos.
- Generación/validación de tokens y hashes IP/UA.
- Estampado de PDF con `pdf-lib` sobre un PDF de muestra.

## 3. Nivel de Integración (Vitest + PostgreSQL de Test — Segundos)
Probar aquí contratos de API y BD:
- Migraciones limpias y restricciones `UNIQUE`.
- Whitelist, rechazo en `/auth-error` y bloqueo sin consentimiento RGPD.
- Aislamiento de datos entre alumnos y bloqueo de materiales futuros.
- Idempotencia de respuestas de test y cálculo de nota en servidor.
- SSE + `LISTEN/NOTIFY` y outbox de Telegram (con HTTP mockeado).

## 4. Nivel E2E y Visual (Playwright + Subagente `browser`)
Reservar Playwright para los **6–8 recorridos críticos completos** (Landing, Login/RGPD, Aula/Canvas/HLS, Simulacro/Caso Práctico, Tarjetas dinámicas, Tutoría SSE, Torre de Control) en escritorio y móvil.
Cuando se modifique cualquier pantalla de UI, lanzar el subagente `browser` sobre `localhost` para verificar visualmente el diseño (colores `#6B1D3E` / `#C5A059`, responsividad de Landing, Aula y Torre de Control en escritorio y móvil sin desbordamiento horizontal).
