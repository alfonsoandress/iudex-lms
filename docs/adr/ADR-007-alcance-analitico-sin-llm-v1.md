# ADR-007: Alcance Analítico en v1.0 sin Motor LLM Externo

- **Estado:** Aceptado
- **Fecha:** 2026-12-26

## Contexto

En borradores previos se contemplaba una consola Text-to-SQL conectada a un LLM externo para que el profesor consultara métricas en lenguaje natural. Sin embargo, añade superficie de seguridad, dependencia de APIs externas, gestión de claves/cuotas y complejidad de mantenimiento para el lanzamiento inicial.

## Decisión

**Excluir cualquier motor LLM / Text-to-SQL del alcance de la versión v1.0.** Cubrir todas las necesidades analíticas del profesor mediante un **Dashboard analítico SQL dedicado** (consultas agregadas indexadas filtrables por día, semana, mes y año en `Europe/Madrid`, a nivel grupal e individual).

## Alternativas Descartadas

- **Integrar Groq / Gemini / OpenAI en v1.0:** Incrementa el tiempo hasta producción y rompe el principio de plataforma 100% autocontenida sin aportar valor imprescindible frente a un dashboard bien diseñado.

## Consecuencias

- **Positivas:** Lanzamiento más rápido, cero costes ni claves de APIs de IA, menor superficie de ataque y arquitectura más simple.
- **Negativas / Mitigación:** El profesor no puede hacer consultas ad-hoc en texto libre en v1.0; el esquema normalizado en PostgreSQL deja trivial añadirlo en una futura v2.0 si resulta necesario.
