# Guía Rápida para el Profesor — IUDEX Academia

## 1. Cómo entrar en local para probar la plataforma
1. Arrancar Docker Desktop y levantar PostgreSQL + Nginx:
   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```
2. Cargar datos de demostración (solo la primera vez):
   ```bash
   pnpm run seed:demo
   ```
3. Iniciar la web en local:
   ```bash
   pnpm dev
   ```
4. Abrir en el navegador **`http://localhost:3000/dev-login`** y pulsar **«Entrar como Profesor (Torre de Control)»**.

## 2. Qué puedes hacer desde la Torre de Control (`/profesor`)
- **Resumen y Analítica (`/profesor`):** ver alumnos conectados ahora mismo, tiempo total de estudio, nota media en tests/casos prácticos, las 5 preguntas más falladas y alertas de alumnos inactivos (> 7 días).
- **Alumnos y Whitelist (`/profesor/alumnos`):** dar de alta nuevos opositores con su correo Gmail, nombre y DNI (usado para marcas de agua) y revocar o reactivar accesos al instante.
- **Calendario Docente (`/profesor/calendario`):** cambiar el estado de temarios, vídeos y tests (`borrador`, `programado`, `publicado`, `bloqueado`).
- **Copias PDF (`/profesor/solicitudes-pdf`):** aprobar solicitudes de copia PDF nominal (se estampa automáticamente con `pdf-lib`) o rechazarlas.
- **Tutoría en Vivo (`/profesor/tutoria`):** responder dudas 1-a-1 en tiempo real viendo qué alumnos están conectados en el Aula.
