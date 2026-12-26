# ADR-004: Copias PDF Personalizadas mediante Estampado Ligero con `pdf-lib`

- **Estado:** Aceptado
- **Fecha:** 2026-12-26

## Contexto

Los alumnos pueden solicitar copias imprimibles autorizadas de un tema. Estas copias deben llevar una marca de agua nominal (Nombre, DNI, fecha e ID de solicitud) para trazabilidad. Instalar Quarto y TeXLive completo en producción consumiría 3–5 GB del disco de 21 GB y añadiría complejidad operativa y superficie de riesgo (inyección LaTeX).

## Decisión

Generar las copias personalizadas en el servidor mediante **estampado ligero con `pdf-lib`** sobre los PDFs ya compilados de `/data/media` (concurrencia = 1), añadiendo marca de agua diagonal, pie discreto y metadatos forenses. El resultado se guarda en un directorio temporal privado, se entrega mediante **token de canje único** vía Nginx `X-Accel-Redirect` con `nombre_descarga` limpio y se elimina automáticamente tras expirar.

## Alternativas Descartadas

- **Recompilación local con Quarto + LuaLaTeX:** Inviable para un disco de 21 GB y excesivamente lento (~10–30 s por documento vs. < 1 s con `pdf-lib`).

## Consecuencias

- **Positivas:** 0 GB de LaTeX en producción, generación en < 1 segundo y < 80 MB de RAM pico, cero riesgo de inyección LaTeX.
- **Negativas / Mitigación:** El estampado es una capa superpuesta sobre el PDF final en lugar de recomponer el índice LaTeX; completamente suficiente para el objetivo de trazabilidad y disuasión.
