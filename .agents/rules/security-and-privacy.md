---
description: Invariantes obligatorias de seguridad, control de acceso, privacidad RGPD y protección de medios para IUDEX Academia.
---

# Reglas de Seguridad y Privacidad (IUDEX)

1. **Autorización en Servidor:** Toda ruta privada (`/aula/*`, `/profesor/*`, `/api/*` salvo `/api/health/*` y callbacks públicos) debe verificar en servidor: sesión válida, rol (`alumno` o `profesor`), whitelist activa en PostgreSQL, consentimiento RGPD aceptado (`politica_aceptada = true`) y vigencia de sesión única.
2. **Anti-Enumeración:** `/auth-error` y los endpoints de login nunca revelan si un correo existe, no está matriculado o fue revocado.
3. **Sesión Efímera y Bouncer:** Prohibido guardar tokens de sesión en `localStorage` o cookies persistentes de larga duración. Un nuevo login válido del mismo usuario invalida atómicamente la sesión anterior (`session_superseded`).
4. **Acceso Multiplataforma Responsivo:** La Landing, `/privacidad`, el Aula Virtual y la Torre de Control Docente son 100% responsivos en móvil, tablet y escritorio, manteniendo siempre todas las comprobaciones de sesión, rol y RGPD en servidor.
5. **Protección de Medios:**
   - Ningún recurso con `estado != 'publicado'` o `fecha_publicacion > NOW()` (`Europe/Madrid`) puede entregarse ni listarse como accesible.
   - Los PDFs y segmentos HLS se entregan exclusivamente mediante Nginx `X-Accel-Redirect` tras validación en Next.js y con `Cache-Control: no-store`.
   - Prohibido crear controles web (`input[type="file"]`) para subir PDFs o vídeos pesados desde la Torre de Control.
6. **Evaluaciones Íntegras:** Nunca enviar respuestas correctas al navegador antes de contestar/finalizar. Persistir respuestas atómicamente con restricción única `(sesion_id, pregunta_id)` y calcular notas solo en servidor.
7. **Minimización RGPD y Secretos:**
   - IP y User-Agent se almacenan únicamente como hashes con sal secreta rotada; nunca se imprimen en claro en logs.
   - Cero credenciales, tokens o claves en Git, en bundles de cliente ni en mensajes de error HTTP.
   - Validar todas las variables de entorno requeridas al arrancar (*fail-fast*).
