# ADR-001: Stack Web Full-Stack — Next.js App Router + TypeScript + Tailwind CSS

- **Estado:** Aceptado
- **Fecha:** 2026-12-26

## Contexto

IUDEX Academia necesita una aplicación web moderna que combine una Landing Page pública con SEO técnico excelente y dos aplicaciones privadas ricas en interactividad (Aula Virtual y Torre de Control), con mantenimiento sencillo por un único desarrollador y alto valor técnico para portfolio.

## Decisión

Adoptar **Next.js (App Router, `output: 'standalone'`)** con **TypeScript en modo estricto (`strict: true`)** y **Tailwind CSS** como único framework Full-Stack para la aplicación web. Los scripts offline de ingesta de contenidos (`lib/` y `moodle/scripts/`) se mantendrán en **Python 3** ejecutados en el equipo local del desarrollador.

## Alternativas Descartadas

- **Frontend SPA + Backend dedicado (FastAPI / Go):** Añade dos repositorios/runtimes, doble contrato de tipos y mayor fricción operativa para un desarrollador individual, sin ventaja decisiva para la concurrencia esperada.
- **Astro + SPA separada:** Excelente para sitios estáticos, pero introduce más piezas de integración cuando casi todo el valor reside en el Aula y la Torre de Control autenticadas.

## Consecuencias

- **Positivas:** Tipado end-to-end en un solo lenguaje, SSR/SEO nativo en la Landing, artefacto `standalone` ligero (~150–250 MB RAM) y ecosistema estándar de la industria.
- **Negativas / Mitigación:** Exige disciplina para no cargar binarios pesados ni lógica de compilación en el servidor Node; mitigado delegando medios a Nginx (ADR-003) y compilando imágenes en CI (ADR-008).
