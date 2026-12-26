# Guía de Arranque y Hoja de Ruta Escalable — IUDEX Academia (`iudex-lms`)

Esta guía está pensada para que, **aunque nunca hayas montado un proyecto Full-Stack profesional en GitHub**, puedas dejar todo configurado paso a paso y trabajar siempre con el mismo método limpio, ordenado y escalable desde el día 1.

---

## Paso 0 — Regla de Oro Antes de Empezar: Dos Carpetas Separadas

En tu Mac vas a mantener **dos carpetas completamente independientes** dentro de `~/Developer/`:

| Carpeta | Qué Contiene | ¿Se sube a GitHub? |
| :--- | :--- | :---: |
| `~/Developer/IUDEX` *(la que ya tienes, ~15 GB)* | Tus temarios reales, vídeos, tests oficiales, respaldo Moodle y documentación interna. | **NUNCA.** Es propiedad intelectual privada de la academia. |
| `~/Developer/iudex-lms` *(la nueva que crearemos ahora)* | Solo el **código fuente del aula virtual**, Docker Compose, tests, ADRs, configuración de Antigravity y un dataset sintético de demo (`seed:demo`). | **SÍ.** Será tu repositorio estrella para el currículum y portfolio. |

> **Por qué esto es vital:** Así jamás subirás por accidente 15 GB de PDFs/vídeos con derechos de autor ni datos personales de alumnos a GitHub, y cualquier reclutador podrá clonar `iudex-lms` y probar la plataforma en 5 minutos con datos de ejemplo.

---

## Paso 1 — Preparar Git, GitHub y Docker en tu Mac

Abre la **Terminal** en macOS y ejecuta estos pasos en orden (si ya tienes algo instalado, simplemente pasa al siguiente):

### 1.1. Comprobar Git y configurar tu identidad
```bash
git --version
git config --global user.name "Tu Nombre y Apellidos"
git config --global user.email "tu-correo-de-github@ejemplo.com"
git config --global init.defaultBranch main
```

### 1.2. Instalar e iniciar sesión en GitHub CLI (`gh`)
`gh` te permite crear repositorios, Issues, Milestones y Pull Requests desde la terminal (y permite que Antigravity te ayude con ello si instalas el plugin oficial de GitHub).

```bash
# Si usas Homebrew:
brew install gh

# Iniciar sesión en tu cuenta de GitHub (te abrirá el navegador):
gh auth login
```
Cuando `gh auth login` te pregunte, elige:
1. **GitHub.com**
2. **HTTPS** (o SSH si ya tienes clave SSH)
3. **Yes** a autenticar Git con tus credenciales de GitHub
4. **Login with a web browser** → copia el código y autorízalo en el navegador.

Comprueba que estás conectado:
```bash
gh auth status
```

### 1.3. Instalar Docker (para PostgreSQL y pruebas locales)
Necesitarás **Docker Desktop** (o **OrbStack**, más ligero en Mac) instalado y abierto para levantar PostgreSQL 16 y Nginx en local durante el desarrollo.

---

## Paso 2 — Crear el Repositorio `iudex-lms` y Llevar el Entorno Antigravity

Ejecuta estos comandos para crear la carpeta del proyecto, inicializar Git y copiar el entorno de agentes que ya te he dejado preparado:

```bash
# 1. Crear la carpeta limpia del nuevo repositorio
mkdir -p ~/Developer/iudex-lms/docs
cd ~/Developer/iudex-lms

# 2. Inicializar Git en rama main
git init

# 3. Copiar la especificación maestra y el entorno completo de Antigravity
cp ~/Developer/IUDEX/AGENTS.md .
cp -R ~/Developer/IUDEX/.agents .
cp ~/Developer/IUDEX/features/src/especificacion_IUDEX.md docs/especificacion_IUDEX.md
cp ~/Developer/IUDEX/features/src/guia_inicio_IUDEX.md docs/guia_inicio_IUDEX.md

# 4. Crear el repositorio en GitHub (empieza como privado o público, como prefieras)
gh repo create iudex-lms --private --source=. --remote=origin
```
*(Si prefieres que sea público desde el principio para tu portfolio, cambia `--private` por `--public`. Siempre puedes hacerlo público al llegar a `v1.0.0`).*

Haz tu **primer commit** limpio:
```bash
git add AGENTS.md .agents docs/
git commit -m "docs(init): añadir especificación maestra y entorno Antigravity"
git push -u origin main
```

> **A partir de este momento:** abre **`~/Developer/iudex-lms`** como tu workspace en Antigravity. Antigravity detectará automáticamente `AGENTS.md`, las reglas de `.agents/rules/` y las 6 skills de `.agents/skills/`.

---

## Paso 3 — Configurar Milestones y Etiquetas en GitHub (Hoja de Ruta Escalable)

Para que tu repositorio parezca dirigido por un equipo senior, organiza el trabajo con **Milestones** (los 9 Hitos de `especificacion_IUDEX.md`) y **etiquetas claras**. Puedes crearlos de golpe desde `~/Developer/iudex-lms`:

```bash
# Crear etiquetas por área
gh label create "area:auth" --color "B60205" --description "Autenticación, whitelist, RGPD y sesiones"
gh label create "area:lms" --color "0E8A16" --description "Aula virtual, visor PDF, vídeo HLS y calendario"
gh label create "area:eval" --color "1D76DB" --description "Tests, casos prácticos y flashcards"
gh label create "area:tutoria" --color "5319E7" --description "Mensajería asimétrica y SSE"
gh label create "area:admin" --color "FBCA04" --description "Torre de Control, analítica y copias PDF"
gh label create "area:infra" --color "006B75" --description "Docker, Nginx, Cloudflare, CI y Telegram"

# Crear los 9 Milestones (M0 a M8)
gh api repos/:owner/:repo/milestones -f title="M0 — Setup, ADRs y CI (v0.1.0)"
gh api repos/:owner/:repo/milestones -f title="M1 — Base de Datos e Ingesta (v0.2.0)"
gh api repos/:owner/:repo/milestones -f title="M2 — Auth, Whitelist y RGPD (v0.3.0)"
gh api repos/:owner/:repo/milestones -f title="M3 — Aula Virtual, PDF y HLS (v0.4.0)"
gh api repos/:owner/:repo/milestones -f title="M4 — Motor de Evaluación (v0.5.0)"
gh api repos/:owner/:repo/milestones -f title="M5 — Tutoría SSE en Tiempo Real (v0.6.0)"
gh api repos/:owner/:repo/milestones -f title="M6 — Torre de Control y Analítica (v0.7.0)"
gh api repos/:owner/:repo/milestones -f title="M7 — Landing SEO y Telegram (v0.8.0)"
gh api repos/:owner/:repo/milestones -f title="M8 — Despliegue Ubuntu, Corte Moodle y Portfolio (v1.0.0)"
```

---

## Paso 4 — El Flujo Diario de Trabajo (Cómo Ejecutar Cada Issue)

Cada tarea de los 45 Issues de `docs/especificacion_IUDEX.md` se ejecuta **siempre exactamente igual**. Este patrón repetible es lo que hace que el proyecto escale sin romperse:

```text
main (siempre estable)
  └── feat/12-visor-pdf-canvas  ──►  Tests + Browser Check  ──►  Pull Request (CI verde)  ──►  Squash & Merge a main
```

### Ciclo en 7 pasos para cada Issue

1. **Crear el Issue en GitHub** (o pedirle a Antigravity que lo cree con `gh issue create`) asignado a su Milestone y etiqueta.
2. **Crear una rama nueva desde `main`:**
   ```bash
   git checkout main && git pull
   git checkout -b feat/1-documentar-adrs
   ```
3. **Planificar con Antigravity (`/plan`):**
   - Dile: *"Vamos a trabajar en el Issue #X (M0.X). Usa `/plan` para proponer el plan antes de escribir código."*
   - Revisa el artefacto `implementation_plan.md` y apruébalo.
4. **Implementar y verificar:**
   - Antigravity escribe código limpio (sin comentarios línea por línea) y los tests correspondientes (Vitest / Playwright).
   - Si el Issue toca interfaz visual, pídele que lo verifique en vivo con el subagente `browser`.
   - Lee el **Walkthrough** que genera Antigravity para entender exactamente qué se ha hecho y aprender el stack.
5. **Commit con formato Conventional Commits:**
   ```bash
   git status
   git add .
   git commit -m "feat(auth): implementar verificación de whitelist en backend"
   git push -u origin feat/1-documentar-adrs
   ```
6. **Abrir Pull Request y fusionar:**
   ```bash
   gh pr create --fill --body "Closes #1"
   ```
   Espera a que los checks automáticos de GitHub Actions salgan en verde y haz **Squash & Merge** desde GitHub (o `gh pr merge --squash --delete-branch`).
7. **Cerrar Hito (Release SemVer):**
   Cuando termines todos los Issues de un Milestone (por ejemplo M0):
   - Actualiza `CHANGELOG.md`.
   - Crea el tag y release:
     ```bash
     git checkout main && git pull
     git tag -a v0.1.0 -m "Release v0.1.0: Hito 0 completado"
     git push origin v0.1.0
     gh release create v0.1.0 --generate-notes
     ```

---

## Paso 5 — Cómo Añadir una Funcionalidad Nueva en el Futuro (Escalabilidad)

Si dentro de 6 meses decides añadir una mejora nueva (por ejemplo, *repetición espaciada en flashcards* o *consola IA Text-to-SQL en v2.0*), sigue **exactamente este protocolo en 6 pasos** para que el proyecto nunca pierda orden:

1. **Si cambia arquitectura o añade librería clave:** escribe un nuevo ADR (`docs/adr/ADR-009-nombre.md`) explicando el *porqué* y los trade-offs.
2. **Abre un Issue** describiendo el objetivo y los criterios de aceptación (qué debe pasar para darlo por terminado).
3. **Si toca base de datos:** crea una migración nueva (nunca edites una migración pasada) y actualiza `seed:demo`.
4. **Aplica la Pirámide de Testing:** añade tests unitarios/integración para la nueva lógica y E2E solo si afecta un flujo crítico de usuario.
5. **Si introduce una nueva convención o aprendizaje:** usa `/learn` en Antigravity para guardarlo en `.agents/rules/` o `.agents/skills/`.
6. **Merge por PR + actualización de `CHANGELOG.md` + versión SemVer** (`v1.1.0` para nueva funcionalidad compatible, `v1.0.1` para corrección de bug).

---

## Paso 6 — Chuleta de Comandos de Antigravity para el Día a Día

| Comando / Herramienta | Cuándo Usarlo |
| :--- | :--- |
| `/plan` | Antes de empezar cada Issue mediano o complejo, para revisar el plan antes de tocar archivos. |
| `/grill-me` | Cuando dudes sobre cómo diseñar una pantalla o flujo y quieras que Antigravity te haga preguntas guiadas para decidir bien. |
| `/boost` | Para los módulos más delicados (Bouncer de sesión única, Nginx `X-Accel-Redirect`, SSE + `LISTEN/NOTIFY`, estampado `pdf-lib`, corte desde Moodle). |
| `/learn` | Cuando corrijas algo al agente o resuelvas una configuración delicada y quieras que lo recuerde siempre. |
| `/compact` | Cuando una conversación se haga larga, para resumir contexto y mantener máxima calidad. |
| Subagente `browser` | Pide *"verifica visualmente la pantalla en localhost"* para que Antigravity abra el navegador integrado y compruebe el diseño real. |

---

## Paso 7 — Checklist de Primer Día (Tu Primer Hito)

- [ ] Instalar/verificar `git`, `gh` y Docker en tu Mac.
- [ ] Ejecutar `gh auth login`.
- [ ] Instalar los plugins recomendados del Marketplace de Antigravity (Modern Web Guidance, Context7 y GitHub).
- [ ] Crear `~/Developer/iudex-lms`, copiar `AGENTS.md`, `.agents/` y `docs/`, y hacer el primer push a GitHub.
- [ ] Crear las etiquetas y Milestones `M0`–`M8`.
- [ ] Abrir `~/Developer/iudex-lms` en Antigravity y decir: **"Empecemos el Hito 0 con M0.1: documentar los 8 ADRs cerrados en `docs/adr/`"**.
