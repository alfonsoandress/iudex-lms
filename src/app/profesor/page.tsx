import Link from "next/link";
import { getDb } from "@/db/singleton";
import { getTeacherAnalyticsOverview } from "@/lib/admin/analytics-service";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { formatMadridDateTime } from "@/lib/calendar/madrid";

export default async function ProfesorHomePage() {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") return null;

  const stats = await getTeacherAnalyticsOverview(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  return (
    <main className="space-y-8">
      <header className="border-b border-slate-200 pb-5">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Analítica Académica en Vivo
        </p>
        <h1 className="mt-1 text-3xl font-bold text-iudex-primary">
          Torre de Control Docente
        </h1>
      </header>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Alumnos activos</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {stats.alumnosActivos}
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            {stats.alumnosOnlineAhora} en línea ahora
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Tiempo de estudio acumulado
          </p>
          <p className="mt-2 text-2xl font-bold text-iudex-primary">
            {stats.minutosEstudioTotales} min
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Registrado vía heartbeat
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Nota media (Tests y Casos)
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {stats.notaMediaSobre10.toFixed(2)} / 10
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.intentosCompletados} exámenes entregados
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Pendientes de gestión
          </p>
          <p className="mt-2 text-2xl font-bold text-iudex-accent">
            {stats.solicitudesPdfPendientes} PDF · {stats.mensajesNoLeidos} chat
          </p>
          <div className="mt-1 flex gap-3 text-xs">
            <Link
              href="/profesor/solicitudes-pdf"
              className="font-medium text-iudex-primary hover:underline"
            >
              Ver cola PDF
            </Link>
            <Link
              href="/profesor/tutoria"
              className="font-medium text-iudex-primary hover:underline"
            >
              Ir a tutoría
            </Link>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Top 5 preguntas más falladas
          </h2>
          {stats.preguntasMasFalladas.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              Sin fallos registrados todavía.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {stats.preguntasMasFalladas.map((q) => (
                <li
                  key={q.preguntaId}
                  className="flex items-start justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-900">{q.enunciado}</p>
                    <p className="mt-0.5 text-slate-500">
                      {q.evaluacionTitulo}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-0.5 font-semibold text-red-700">
                    {q.totalFallos} fallos
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Alertas de inactividad (&gt; 7 días)
          </h2>
          {stats.alertasInactividad.length === 0 ? (
            <p className="mt-4 text-xs text-emerald-700">
              Todos los alumnos activos han estudiado en los últimos 7 días.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {stats.alertasInactividad.map((al) => (
                <li
                  key={al.perfilId}
                  className="flex items-center justify-between py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{al.nombre}</p>
                    <p className="text-slate-500">{al.email}</p>
                  </div>
                  <span className="text-amber-700">
                    {al.ultimoAcceso
                      ? formatMadridDateTime(al.ultimoAcceso)
                      : "Sin accesos aún"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
