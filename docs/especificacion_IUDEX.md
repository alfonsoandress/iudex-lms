# Especificación Maestra de Requisitos y Arquitectura — IUDEX Academia

> **Versión:** 1.0 (Línea base definitiva)  
> **Tipo de producto:** Plataforma de aprendizaje cerrada (LMS a medida) para opositores de la Administración de Justicia  
> **Despliegue objetivo:** 100% *self-hosted* con **Docker Compose** en **Ubuntu Server LTS (8 GB RAM / 21 GB disco)** + **Cloudflare Tunnel**  
> **Metodología:** Desarrollo asistido con **Antigravity**, ingeniería orientada a **GitHub / Portfolio** y entrega incremental por hitos.

---

## 1. Visión del Producto y Contexto de Negocio

**IUDEX Academia** es un aula virtual privada diseñada a medida para la preparación de oposiciones a la **Administración de Justicia** en España (**Auxilio Judicial** y **Tramitación Procesal**), respaldada por más de 30 años de experiencia real en el sector jurídico.

El propósito del proyecto es centralizar toda la experiencia formativa dentro de una plataforma propia y soberana —sin dependencias de servicios cloud de pago ni plataformas genéricas— para alcanzar siete objetivos concretos:

1. **Centralización y Analítica Real de Estudio:** Reunir temarios, vídeos, tests, casos prácticos, flashcards y tutoría en un único entorno controlado, midiendo con precisión el tiempo efectivo de estudio y la evolución académica de cada opositor.
2. **Protección y Trazabilidad de la Propiedad Intelectual:** Disuadir la descarga y redistribución no autorizada mediante renderizado ofuscado en `<canvas>`, marcas de agua dinámicas flotantes, streaming fragmentado (HLS), entregas autorizadas efímeras y copias nominales estampadas con trazabilidad forense.
3. **Ritmo Guiado por Calendario:** Controlar el desbloqueo progresivo de materiales mediante un calendario docente y avisar automáticamente a los alumnos vía **Telegram**.
4. **Evaluación Atómica e Inteligente:** Registrar cada respuesta de test, caso práctico y flashcard a nivel de pregunta para detectar debilidades exactas y generar un histórico de fallos repasable.
5. **Tutoría Asimétrica y Privada:** Ofrecer comunicación directa en tiempo real entre alumno y profesor sin distracciones ni visibilidad entre alumnos.
6. **Torre de Control Docente:** Proporcionar al profesor un panel administrativo y analítico completo (gestión de alumnos, calendario de publicación, solicitudes de copias PDF y métricas de rendimiento).
7. **Estándar de Ingeniería para Portfolio:** Construir un repositorio público limpio (`iudex-lms`), con arquitectura documentada, CI/CD, Docker Compose, tests automatizados y dataset sintético de demostración (`seed:demo`), sin exponer jamás propiedad intelectual ni datos reales de alumnos.

---

## 2. Inventario de Activos y Estrategia de Mapeo de Nombres

La academia dispone de un fondo documental completo (~15 GB en disco local de trabajo). Para optimizar al máximo los **21 GB de almacenamiento del servidor**, se adopta una regla fundamental: **cero duplicación de archivos**.

### 2.1. Relación entre `lib/` y `shared/` (Eliminación de Duplicados)

- `lib/` contiene el material docente maestro con nomenclatura técnica (rutas y nombres con guiones bajos, fuentes `.qmd`/`.tex`, PDFs compilados y vídeos `.mp4`).
- `shared/` es únicamente una copia renombrada de esos mismos PDFs y vídeos con nombres legibles para el alumno.
- **Decisión de diseño:** **No se copiará ni mantendrá la carpeta `shared/` en el servidor.** En su lugar:
  1. En el servidor (`/data/media`) se almacena una única copia canónica de cada PDF compilado y cada vídeo transcodificado a HLS, identificados por una clave técnica limpia (ej. `org-judicial/tema-01/apartado-01.pdf`).
  2. La tabla `materiales` de PostgreSQL almacena el **mapeo de nombres** (`clave_almacenamiento` → `titulo_visible` + `nombre_descarga_limpio`).
  3. La interfaz web muestra siempre `titulo_visible`, y cuando el alumno descarga una copia autorizada estampada, la cabecera `Content-Disposition` entrega el archivo con `nombre_descarga_limpio`.

### 2.2. Estructura Curricular Real de IUDEX

El catálogo se organiza en **5 bloques curriculares**:

1. **Organización Judicial:** Temas 1 a 15 + bloque de Repaso (temarios por tema/apartado, vídeos explicativos, tests por apartado, tests completos A/B y solucionarios).
2. **Procedimiento Judicial:** Temas 16 a 26 + bloque de Repaso (misma estructura).
3. **Informática:** Temas 32 a 37.
4. **Casos Prácticos:** 35 supuestos prácticos compuestos por un **enunciado jurídico compartido** + bloque de preguntas tipo test asociadas.
5. **Test Generales:** 20+ simulacros generales transversales.

Adicionalmente, la carpeta `moodle/scripts/` contiene **229 cuestionarios ya extraídos en formato GIFT** que servirán para poblar automáticamente el banco de preguntas desde el primer día mediante scripts de ingesta en Python.

---

## 3. Infraestructura y Presupuesto de Recursos (8 GB RAM / 21 GB Disco)

La plataforma corre íntegramente en el servidor dedicado con **Ubuntu Server LTS, 8 GB de RAM y 21 GB de almacenamiento**, conectado por Ethernet y publicado con HTTPS automático mediante **Cloudflare Tunnel (`cloudflared`)** sin abrir puertos en el router.

### 3.1. Presupuesto de Memoria (8 GB RAM)

| Servicio (Docker Compose) | RAM en Reposo | Picos Previstos | Función |
| :--- | :---: | :---: | :--- |
| Ubuntu Server + Docker daemon | 350–500 MB | 700 MB | Sistema base sin entorno gráfico. |
| `postgres:16-alpine` | 150–300 MB | 800 MB | Base de datos relacional + `LISTEN/NOTIFY` (`shared_buffers=512MB`). |
| `iudex-web` (Next.js standalone) | 150–250 MB | 500 MB | UI, APIs, Auth, SSE y estampado PDF con `pdf-lib` (< 80 MB pico). |
| `nginx` (o `caddy`) | 20–40 MB | 100 MB | Reverse proxy y entrega directa de medios (`X-Accel-Redirect`). |
| `cloudflared` | 30–50 MB | 80 MB | Túnel HTTPS saliente hacia Cloudflare. |
| **Total estimado** | **~0,8–1,1 GB** | **~2,2 GB** | **Margen libre muy holgado (~5,5–6 GB).** |

### 3.2. Presupuesto de Almacenamiento (21 GB Disco — Higiene Obligatoria)

| Elemento | Espacio Estimado | Regla Operativa Obligatoria |
| :--- | :---: | :--- |
| Ubuntu Server LTS + paquetes base + logs | 3,5–4,0 GB | `journald` limitado a 100 MB (`SystemMaxUse=100M`). |
| Docker + imágenes Alpine mínimas | 1,5–2,0 GB | **Prohibido ejecutar `docker build` en el servidor.** Las imágenes se construyen en GitHub Actions (GHCR) o en el Mac y se aplica `docker image prune -f` tras cada despliegue. Rotación de logs Docker (`max-size: 10m`, `max-file: 3`). |
| Volumen `/data/media` (PDFs + Vídeos HLS) | 4,0–5,5 GB | Una única copia canónica sin duplicados. Nunca subir `lib/` completo (`.qmd`/`.docx`/`.tex`) ni backups de Moodle al servidor. |
| Volumen PostgreSQL (`pgdata`) | 0,5–1,0 GB | Backups cifrados enviados fuera del servidor (nunca acumulados en el disco de 21 GB). |
| **Total ocupado** | **~9,5–12,5 GB** | **Margen libre seguro: ~8,5–11,5 GB.** Alerta automática por Telegram al superar el **80%**. |

### 3.3. Arquitectura de Producción

```mermaid
flowchart LR
    subgraph Cliente["Navegador del Usuario"]
        LP["Landing Pública (Responsiva)"]
        AU["Aula del Alumno (Desktop >1024px)"]
        TC["Torre de Control Profesor (Desktop >1024px)"]
    end

    subgraph Perimetro["Perímetro Cloudflare"]
        WAF["DNS + TLS + WAF / Rate Limit"]
        FAIL["Página Contingencia Estática (Cloudflare Pages)"]
    end

    subgraph Servidor["Ubuntu Server (8 GB RAM / 21 GB Disco) — Docker Compose"]
        TUN["cloudflared"]
        PROXY["Nginx (Reverse Proxy + X-Accel-Redirect)"]
        APP["Next.js App Router (TS + Better Auth + pdf-lib + SSE)"]
        DB[("PostgreSQL 16 (Datos + LISTEN/NOTIFY)")]
        MEDIA[("Volumen /data/media (PDFs + Vídeo HLS)")]
        CRON["Cron / Scheduler (Publicaciones + Limpieza + Disco)"]
    end

    TG["Telegram Bot API (Grupo Alumnos + Alertas Profesor)"]

    Cliente -->|HTTPS| WAF
    WAF -->|Origen OK| TUN
    WAF -.->|Origen caído| FAIL
    TUN --> PROXY
    PROXY -->|Web / API / SSE| APP
    PROXY -->|Entrega directa autorizada| MEDIA
    APP <--> DB
    APP --> TG
    CRON --> APP
```

---

## 4. Decisiones Arquitectónicas Cerradas (ADRs)

Todas las decisiones técnicas se formalizarán como archivos `docs/adr/ADR-001.md` a `ADR-008.md` al iniciar el Hito 0:

| ADR | Decisión | Justificación |
| :--- | :--- | :--- |
| **ADR-01: Stack Web** | **Next.js (App Router) + TypeScript estricto + Tailwind CSS** | Un único lenguaje moderno para frontend y backend (`output: 'standalone'`), tipado end-to-end y máximo valor en portfolio. Scripts offline de ingesta en **Python 3**. |
| **ADR-02: Base de Datos y Auth** | **PostgreSQL 16 local + ORM tipado (Drizzle ORM) + Better Auth (o Auth.js)** | 100% soberano dentro del servidor. Login con Google OAuth + Whitelist en PostgreSQL + control total sobre sesiones efímeras y bouncer de sesión única. |
| **ADR-03: Almacenamiento de Medios** | **Volumen local `/data/media` + Nginx `X-Accel-Redirect`** | Next.js autoriza cada petición (sesión, rol, calendario) y delega la lectura del disco a Nginx mediante cabecera interna, evitando cargar PDFs o vídeos en la RAM de Node. |
| **ADR-04: Copias PDF Personalizadas** | **Estampado ligero en servidor con `pdf-lib`** | Estampa marca de agua diagonal + pie con Nombre, DNI, fecha e ID de solicitud sobre los PDFs ya compilados en < 1 segundo. Cero LaTeX en el servidor. |
| **ADR-05: Tiempo Real (Tutoría)** | **Server-Sent Events (SSE) + PostgreSQL `LISTEN/NOTIFY`** | Entrega instantánea 100% local sin brokers externos ni servicios de terceros. Envío vía `POST`, recepción vía SSE con reconexión y cursor. |
| **ADR-06: Notificaciones** | **Telegram Bot API** | Gratuito, soporta grupos/canales privados de alumnos y mensajes privados al profesor de forma nativa, alineado con `@iudexacademia`. |
| **ADR-07: Alcance Analítico (Sin LLM en v1.0)** | **Dashboard analítico SQL sin motor LLM en v1.0** | Mantiene la plataforma 100% autocontenida, sin costes ni claves de APIs de IA externas. El modelo relacional limpio permite incorporar IA en una futura v2.0 si se desea. |
| **ADR-08: Despliegue y Contingencia** | **Docker Compose + Cloudflare Tunnel + Cloudflare Pages (contingencia)** | Portabilidad total en un `docker-compose.yml`. Builds fuera del servidor (CI) y página estática externa ante eventuales mantenimientos o caídas. |

---

## 5. Requisitos Funcionales Detallados

### RF-01. Portal Público y Landing Page (SEO + Captación)

1. **Propuesta de Valor (basada en `docs/helper/src/helper.qmd`):**
   - Hero sobre estabilidad laboral y plaza en **Auxilio Judicial** y **Tramitación Procesal**.
   - Ventajas de la oposición (convocatorias casi anuales, temarios definidos, estrategia probada).
   - Autoridad del profesor (+30 años de experiencia real en el sector jurídico).
   - Método IUDEX (100% online, acompañamiento integral, ritmo controlado por calendario, atención directa).
   - Arsenal didáctico (temarios y esquemas visuales, tests y casos prácticos reales, vídeos explicativos, flashcards).
2. **Responsividad y SEO Técnico:** 100% responsiva (móvil, tablet, escritorio), metadatos completos, Open Graph, `sitemap.xml`, `robots.txt` y JSON-LD veraz, sin trackers de terceros.
3. **CTA y Contacto:** Botón principal "Acceder al Aula Virtual" (sin registro público). Footer con acceso directo a **Telegram (`@iudexacademia`)**, correo (`iudexacademia@gmail.com`) y enlace permanente a **Política de Privacidad (`/privacidad`)**.

### RF-02. Autenticación, Whitelist, RGPD y Control de Sesión

1. **Lista Blanca (Whitelist) en Backend:** Solo acceden correos normalizados dados de alta y activos en PostgreSQL por el profesor. Si un correo no está autorizado o ha sido revocado, se cierra la sesión inmediatamente y se redirige a `/auth-error` sin revelar si la cuenta existe (anti-enumeración).
2. **Roles:** `alumno` y `profesor`, verificados siempre en servidor en cada ruta y API.
3. **Consentimiento RGPD Ineludible:** En el primer acceso (`politica_aceptada = false`), un modal bloqueante exige consentimiento explícito para el registro de tiempos de estudio, evaluaciones e indicadores técnicos de seguridad. La aceptación se registra transaccionalmente junto a la versión de la política.
4. **Sesión Efímera Anti-Compartición:** Cookie de sesión sin persistencia de larga duración (expira al cerrar el navegador / ventana acotada) para dificultar el préstamo de cuentas.
5. **Bouncer de Sesión Única:** Un nuevo inicio de sesión válido del mismo alumno invalida atómicamente la sesión anterior; la pestaña expulsada recibe `session_superseded`, limpia su estado y vuelve a la Landing con aviso.
6. **Heartbeat de Estudio (60 s) y Cierre Automático (3 min):** La pestaña activa envía un latido ligero cada 60 segundos. Si pasan 3 minutos sin latido, un job cierra la sesión tomando el último latido como fin efectivo.
7. **Muro Desktop-Only (`>1024 px`) en Zona Privada:** Doble verificación (servidor + cliente) que muestra una pantalla estática informativa en móvil/tablet y no carga ningún recurso del Aula ni de la Torre de Control.

### RF-03. Portal del Alumno (Aula Virtual)

1. **Navegación Curricular:** Panel lateral oscuro (`slate-900`) jerárquico (**Bloques → Temas → Subtemas → Recursos**) mostrando siempre `titulo_visible` y estados claros (disponible, bloqueado con fecha próxima, completado).
2. **Bloqueo Estricto por Calendario:** Ningún recurso con estado `bloqueado` o `fecha_publicacion > NOW()` (zona horaria `Europe/Madrid`) es accesible ni en UI ni en API.
3. **Visor PDF Ofuscado en `<canvas>`:** Carga diferida, renderizado virtualizado de páginas en `<canvas>`, sin controles nativos de descarga/impresión ni menú contextual, y **marca de agua dinámica flotante** con el email/DNI del alumno.
4. **Reproductor de Vídeo HLS Seguro:** Streaming segmentado HLS entregado desde `/data/media` mediante autorización temporal y Nginx `X-Accel-Redirect`, con controles de velocidad (1x–2x) y salto (±10 s).
5. **Solicitudes de Copia Autorizada en PDF:** El alumno puede solicitar copia imprimible de un tema, consultar el estado (`pendiente`, `aprobada`, `lista`, `descargada`, `rechazada`) y canjear un **enlace temporal de uso único** que entrega el PDF estampado con `nombre_descarga_limpio`.

### RF-04. Motor de Evaluación Activa (Tests, Casos Prácticos y Flashcards)

1. **Modalidades:**
   - Tests por apartado, por tema completo (A/B), de repaso de bloque y Test Generales.
   - **Casos Prácticos:** vista de doble panel con el enunciado jurídico compartido visible de forma fija junto a las preguntas asociadas.
   - **Flashcards:** repaso activo anverso/reverso con atajos de teclado y base preparada para repetición espaciada futura.
2. **Persistencia Atómica e Integridad:** Las respuestas correctas nunca se envían al navegador antes de responder. Cada respuesta se guarda atómicamente con restricción única `(sesion_id, pregunta_id)` y la nota final se calcula exclusivamente en servidor.
3. **Detección Pasiva de Anomalías:** Comparación pasiva de hashes IP/UA durante simulacros (con tolerancia configurable); ante anomalía grave, congela la sesión, impide nuevas respuestas, audita el evento y avisa al profesor por Telegram.
4. **Historial y Repaso de Fallos:** El alumno consulta sus sesiones pasadas y revisa sus preguntas falladas con explicación.

### RF-05. Tutoría Interna Asimétrica (Tiempo Real vía SSE)

1. **Vista Alumno:** Panel lateral colapsable a la derecha del área de estudio para consultar dudas directamente al profesor sin abandonar el PDF o vídeo. Cero visibilidad de otros alumnos.
2. **Vista Profesor (Estilo Slack):** Doble columna rígida (`w-80` lista de alumnos ordenada por última actividad con indicador `online`/`offline` derivado del heartbeat y contador de no leídos + hilo de conversación a la derecha con inicio proactivo).
3. **Persistencia y Tiempo Real:** Mensajes de texto plano validado (anti-XSS, límite de longitud, rate limit), historial paginado por cursor y entrega instantánea mediante **SSE + PostgreSQL `LISTEN/NOTIFY`**.

### RF-06. Torre de Control del Profesor

1. **Gestor Manual de Alumnos:** Alta en whitelist (nombre, email, DNI), edición y revocación inmediata con expulsión instantánea de sesiones activas.
2. **Calendario y Visibilidad de Contenidos:** Control interactivo de estado (`borrador` / `programado` / `publicado` / `bloqueado`) y `fecha_publicacion` (`Europe/Madrid`) sobre el catálogo precargado. **Sin subida web de archivos binarios pesados.**
3. **Bandeja de Solicitudes de Copias PDF:** Aprobar (ejecuta estampado `pdf-lib` con concurrencia = 1, genera token de canje único temporal y limpia ficheros expirados automáticamente) o rechazar con motivo.
4. **Dashboard de Analítica Académica:** Gráficos interactivos y tablas filtrables por día, semana, mes y año (`Europe/Madrid`), grupales e individuales: tiempo efectivo de estudio, evolución en tests y casos prácticos, temas con mayor tasa de fallo, flashcards y alertas de inactividad.

### RF-07. Automatizaciones, Cron y Notificaciones por Telegram

1. **Desbloqueo Independiente:** La visibilidad depende de `fecha_publicacion <= NOW()` en PostgreSQL, independientemente del cron.
2. **Cola Outbox Idempotente:** Cron programado (L–S 08:00 `Europe/Madrid`, configurable) detecta materiales recién publicados aún no notificados, encola entregas idempotentes en `outbox_notificaciones` y publica el aviso en el grupo/canal privado de alumnos en **Telegram** con enlaces directos.
3. **Alertas Privadas al Profesor (Telegram):** Nueva solicitud de copia PDF, sesión congelada por anomalía, resumen diario de estudio y alerta técnica si el disco del servidor supera el 80%.

### RF-08. Pipeline CLI de Ingesta (Python) y Dataset de Demo

1. **Ingesta Real (ejecutada desde el Mac hacia el servidor):**
   - Genera el catálogo de mapeo (`clave_almacenamiento` ↔ `titulo_visible` + `nombre_descarga_limpio`) sin duplicar archivos.
   - Importa los **229 cuestionarios GIFT** y los **35 Casos Prácticos** (enunciado + preguntas) validando integridad.
   - Transcodifica los **83 MP4** a HLS (`ffmpeg`) y sincroniza vía `rsync`/SSH una única copia canónica al volumen `/data/media` del servidor.
2. **Dataset Sintético de Demo (`seed:demo`):** Incluido en el repo público `iudex-lms`; genera profesor, alumnos ficticios, 3 temas de muestra con PDF libre de derechos, tests, un caso práctico, flashcards e historial para probar y mostrar la app en el portfolio sin exponer material real.

---

## 6. Requisitos No Funcionales, Seguridad y Diseño UX/UI

- **Seguridad HTTP y Secretos:** CSP por ruta, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`, `Referrer-Policy`, HSTS (Cloudflare), validación de origen en mutaciones, rate limiting, validación *fail-fast* de `.env`, cero secretos en Git/logs y hashes con sal para IP/UA.
- **RGPD:** Consentimiento explícito versionado, página `/privacidad`, periodos de retención documentados y procedimiento auditable de exportación y supresión de datos personales.
- **Identidad Visual Corporativa:**
  - **Zona pública:** 100% responsiva (*mobile-first*).
  - **Zona privada:** Desktop-Only (`>=1024 px`).
  - **Paleta:** Granate jurídico (`#6B1D3E`), Dorado institucional (`#C5A059`), Área de estudio clara (`slate-50`), Sidebar oscura (`slate-900`).
  - **Accesibilidad:** Contraste WCAG AA, foco visible por teclado y carga diferida de visor PDF y reproductor HLS.

---

## 7. Modelo de Datos Relacional (PostgreSQL 16)

```mermaid
erDiagram
    PERFILES ||--o| AUTORIZACIONES_ACCESO : "autorizado_por"
    PERFILES ||--o{ CONSENTIMIENTOS_PRIVACIDAD : "acepta"
    PERFILES ||--o{ SESIONES_ESTUDIO : "registra"
    PERFILES ||--o{ SESIONES_EVALUACION : "realiza"
    PERFILES ||--o{ SESIONES_FLASHCARDS : "repasa"
    PERFILES ||--o{ SOLICITUDES_COPIA_PDF : "solicita"
    PERFILES ||--o{ MENSAJES_TUTORIA : "envia_o_recibe"
    PERFILES ||--o{ EVENTOS_AUDITORIA : "genera"

    BLOQUES ||--o{ TEMAS : "contiene"
    TEMAS ||--o{ SUBTEMAS : "contiene"
    SUBTEMAS ||--o{ MATERIALES : "publica"
    MATERIALES ||--o{ SOLICITUDES_COPIA_PDF : "origina"

    SUBTEMAS ||--o{ EVALUACIONES : "asocia"
    EVALUACIONES ||--o{ PREGUNTAS : "contiene"
    PREGUNTAS ||--o{ OPCIONES_RESPUESTA : "tiene"
    EVALUACIONES ||--o{ SESIONES_EVALUACION : "instancia"
    SESIONES_EVALUACION ||--o{ RESPUESTAS_EVALUACION : "registra"

    SUBTEMAS ||--o{ FLASHCARDS : "agrupa"
    SESIONES_FLASHCARDS ||--o{ RESPUESTAS_FLASHCARDS : "registra"
    FLASHCARDS ||--o{ RESPUESTAS_FLASHCARDS : "evaluada_en"

    SOLICITUDES_COPIA_PDF ||--o| ENTREGAS_PDF : "genera"
    OUTBOX_NOTIFICACIONES ||--o{ ENTREGAS_NOTIFICACION : "despacha"
```

---

## 8. Metodología de Trabajo con Antigravity, Testing y GitHub

- **Personalización nativa en `.agents/`:** `AGENTS.md` conciso (< 24 KB), reglas específicas en `.agents/rules/`, playbooks bajo demanda en `.agents/skills/*/SKILL.md` y guardas en `.agents/hooks.json`.
- **Código limpio orientado a Portfolio:** Sin comentarios línea por línea ni delimitadores de tarea en el código fuente. Nombres expresivos, tipos estrictos, JSDoc en contratos públicos y aprendizaje guiado mediante **Artefactos** (`implementation_plan.md` antes de codificar y `walkthrough.md` al terminar cada Issue).
- **Pirámide de Testing:**
  1. Calidad estática (TypeScript strict, ESLint, escaneo de secretos).
  2. Tests unitarios (Vitest: calendario, parser GIFT, detección de dispositivo, `pdf-lib`).
  3. Tests de integración (Vitest + PostgreSQL de test: migraciones, permisos, evaluación atómica, SSE, outbox Telegram mockeado).
  4. Tests E2E selectivos (Playwright + verificación visual con el subagente `browser`).
- **Separación de Repositorios:** `iudex-lms` en GitHub contiene solo código, docs, ADRs, Docker Compose y `seed:demo`. La carpeta local de 15 GB con temarios y vídeos nunca se sube a GitHub.
- **Flujo Git Escalable:** Milestones (`M0`–`M8`) → Issues → Ramas (`feat/<num>-<slug>`) → Conventional Commits → Pull Requests con CI verde → Merge a `main` → Releases SemVer (`v0.1.0` → `v1.0.0`) y `CHANGELOG.md`.

---

## 9. Plan de Desarrollo Modular por Hitos (9 Hitos — 45 Issues)

### Hito 0 (`v0.1.0`) — ADRs, Repositorio Portfolio, Scaffolding y Antigravity

- [ ] **M0.1 — Documentar los 8 ADRs cerrados en `docs/adr/`**
- [ ] **M0.2 — Inicializar repositorio `iudex-lms` y estándares GitHub** (`.gitignore`, `SECURITY.md`, `CHANGELOG.md`, plantillas Issue/PR, Milestones M0–M8).
- [ ] **M0.3 — Scaffolding Next.js App Router + TypeScript estricto + Tailwind CSS + validación tipada de `.env`**
- [ ] **M0.4 — Activar ecosistema Antigravity en `iudex-lms`** (`AGENTS.md`, `.agents/rules/`, `.agents/skills/`, `.agents/hooks.json`).
- [ ] **M0.5 — Entorno local con `docker-compose.dev.yml` (PostgreSQL 16 + Nginx + `/data/media`) y CI en GitHub Actions**

### Hito 1 (`v0.2.0`) — Modelo de Datos, Migraciones y Pipeline de Ingesta

- [ ] **M1.1 — Migraciones SQL: Identidad, Whitelist, RGPD, Sesiones y Auditoría**
- [ ] **M1.2 — Migraciones SQL: Currículo (con mapeo de nombres), Materiales y Evaluaciones (Tests + Casos Prácticos + Flashcards)**
- [ ] **M1.3 — Migraciones SQL: Copias PDF, Tutoría, Outbox Telegram e Índices de Rendimiento**
- [ ] **M1.4 — Capa de Acceso a Datos Tipada y Matriz de Tests de Aislamiento por Rol**
- [ ] **M1.5 — Script `seed:demo` con Dataset Sintético para Portfolio**
- [ ] **M1.6 — Pipeline CLI en Python de Ingesta Real** (mapeo de nombres sin duplicar `shared/`, importación de 229 GIFT + 35 Casos Prácticos, transcodificación HLS de 83 MP4 y sincronización a `/data/media`).

### Hito 2 (`v0.3.0`) — Autenticación, Whitelist, RGPD y Seguridad Perimetral

- [ ] **M2.1 — Login con Google OAuth (Better Auth / Auth.js) y Sesión Efímera Anti-Compartición**
- [ ] **M2.2 — Verificación Backend de Whitelist, Cancelación Automática y Pantalla `/auth-error`**
- [ ] **M2.3 — Guard de Rutas por Rol y Muro Desktop-Only (`>1024 px`)**
- [ ] **M2.4 — Modal RGPD Ineludible, Persistencia Transaccional y Página `/privacidad`**
- [ ] **M2.5 — Bouncer de Sesión Única, Heartbeat de 60 s y Cierre Automático tras 3 min**
- [ ] **M2.6 — Cabeceras de Seguridad HTTP (CSP/HSTS/Origin), Rate Limiting y Auditoría con Hashes IP/UA**

### Hito 3 (`v0.4.0`) — Aula Virtual: Calendario, Visor PDF Canvas y Vídeo HLS

- [ ] **M3.1 — Servicio de Visibilidad por Calendario (`Europe/Madrid`) y API de Navegación Curricular**
- [ ] **M3.2 — Autorizador Único de Materiales y Entrega Protegida vía Nginx `X-Accel-Redirect`**
- [ ] **M3.3 — Shell Desktop-Only del Aula, Sidebar Curricular y Estados de Bloqueo por Fecha**
- [ ] **M3.4 — Visor PDF en `<canvas>` Virtualizado con Marca de Agua Dinámica Flotante**
- [ ] **M3.5 — Reproductor de Vídeo HLS con Controles Pedagógicos (1x–2x, ±10 s)**
- [ ] **M3.6 — Flujo del Alumno para Solicitar y Canjear Copias PDF Autorizadas (Token de Uso Único)**

### Hito 4 (`v0.5.0`) — Motor de Evaluación Activa (Tests, Casos Prácticos y Flashcards)

- [ ] **M4.1 — API y Transacciones Atómicas de Tests y Casos Prácticos**
- [ ] **M4.2 — Verificación Pasiva de Integridad de Sesión y Congelación ante Anomalías**
- [ ] **M4.3 — Interfaz de Simulacros y Vista de Doble Panel para Casos Prácticos**
- [ ] **M4.4 — Motor e Interfaz de Flashcards con Atajos de Teclado**
- [ ] **M4.5 — Historial de Evaluaciones y Revisión de Preguntas Falladas**

### Hito 5 (`v0.6.0`) — Tutoría Asimétrica en Tiempo Real (SSE + PostgreSQL)

- [ ] **M5.1 — API de Mensajería, Validación Anti-XSS/Rate-Limit y Permisos Asimétricos**
- [ ] **M5.2 — Canal SSE + PostgreSQL `LISTEN/NOTIFY` con Reconexión Segura y Cursor**
- [ ] **M5.3 — Panel Lateral Colapsable de Tutoría en el Aula del Alumno**
- [ ] **M5.4 — Central de Tutorías Estilo Slack en la Torre de Control**

### Hito 6 (`v0.7.0`) — Torre de Control, Estampado PDF y Analítica Docente

- [ ] **M6.1 — Shell de la Torre de Control y Gestor Manual de Alumnos (Alta/Edición/Revocación)**
- [ ] **M6.2 — Gestor de Calendario y Visibilidad de Contenidos Precargados (Sin Subida Binaria Web)**
- [ ] **M6.3 — Bandeja de Solicitudes y Motor de Estampado PDF con `pdf-lib`**
- [ ] **M6.4 — Consultas Agregadas y Dashboard Analítico (Grupal e Individual, Día/Semana/Mes/Año)**

### Hito 7 (`v0.8.0`) — Landing Page SEO y Automatizaciones por Telegram

- [ ] **M7.1 — Landing Page Pública 100% Responsiva y SEO Técnico**
- [ ] **M7.2 — Cliente Telegram Bot API y Motor Outbox Idempotente**
- [ ] **M7.3 — Cron de Publicaciones Programadas (L–S 08:00) y Alertas Privadas al Profesor**

### Hito 8 (`v1.0.0`) — Hardening, Despliegue Docker en Ubuntu Server, Corte Moodle y Portfolio

- [ ] **M8.1 — Suite E2E Maestra (Playwright) y Auditoría Integral de Seguridad, Secretos y RGPD**
- [ ] **M8.2 — Healthchecks (`/api/health/*`), Logs Rotados y Backups Cifrados Off-Site de PostgreSQL**
- [ ] **M8.3 — `docker-compose.prod.yml` y Workflow de Despliegue desde CI (Sin Builds en el Servidor)**
- [ ] **M8.4 — Página de Contingencia Estática en Cloudflare Pages y Failover Automático**
- [ ] **M8.5 — Ingesta Real de Producción y Corte sin Caídas desde Moodle (`beta.<dominio>` → `aula.<dominio>`)**
- [ ] **M8.6 — Pulido Final del Portfolio (`README.md`, capturas con `seed:demo`, `CHANGELOG.md`) y Release `v1.0.0`**
