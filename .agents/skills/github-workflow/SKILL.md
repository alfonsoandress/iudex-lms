---
name: github-workflow
description: >-
  Use this skill when creating GitHub issues, branches, commits, pull requests,
  releases, or adding new features to iudex-lms following the scalable GitHub
  portfolio workflow.
---

# GitHub Workflow Escalable — IUDEX Academia

Este flujo garantiza un historial limpio, trazable y de nivel profesional en el repositorio `iudex-lms`.

## 1. Convención de Ramas

Siempre partir desde `main` actualizado (`git checkout main && git pull`). Nunca desarrollar directamente sobre `main`.

- Nueva funcionalidad: `feat/<num-issue>-<slug-corto>` (ej. `feat/12-visor-pdf-canvas`)
- Corrección de error: `fix/<num-issue>-<slug-corto>` (ej. `fix/27-expiracion-heartbeat`)
- Infraestructura / CI / Docker: `infra/<num-issue>-<slug-corto>`
- Documentación / ADRs: `docs/<num-issue>-<slug-corto>`
- Refactor / mantenimiento: `chore/<num-issue>-<slug-corto>`

## 2. Conventional Commits

Formato obligatorio: `<tipo>(<ámbito>): <descripción imperativa en minúsculas>`

Tipos válidos: `feat`, `fix`, `security`, `perf`, `refactor`, `test`, `docs`, `infra`, `chore`.

Ejemplos:
- `feat(auth): implementar verificación de whitelist en backend`
- `security(media): proteger entrega de PDFs mediante X-Accel-Redirect`
- `test(evaluacion): añadir tests de idempotencia en respuestas de test`
- `infra(docker): configurar rotación de logs para disco de 21 GB`

## 3. Ciclo Repetible para Cualquier Issue o Feature Futura

1. **Issue primero:** Crear o revisar el Issue en GitHub asignado a su Milestone (`M0`..`M8`) con criterios de aceptación claros.
2. **Rama dedicada:** Crear la rama desde `main`.
3. **Planificación:** Para cambios medianos o grandes, generar un plan antes de codificar.
4. **Implementación + Tests:** Escribir código limpio (sin comentarios línea por línea) y pruebas acordes a la Pirámide de Testing.
5. **Verificación local:** Ejecutar `lint`, `typecheck`, tests unitarios/integración y verificación visual si toca UI.
6. **Pull Request:** Abrir PR vinculando el Issue (`Closes #<num>`), resumiendo cambios, decisiones y capturas/evidencias de tests.
7. **Merge y Limpieza:** Hacer *Squash & Merge* a `main` tras CI verde y borrar la rama remota/local.
8. **Release de Hito:** Al completar todos los Issues de un Milestone, actualizar `CHANGELOG.md` y crear el tag SemVer (`v0.1.0`, `v0.2.0`, ..., `v1.0.0`).
