import Link from "next/link";
import { getDb } from "@/db/singleton";
import { getAuthorizedNavigationTree } from "@/lib/aula/navigation-service";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { listStudentPdfCopyRequests } from "@/lib/pdf/copy-request-service";

export default async function AulaHomePage() {
  const guard = await requirePortalSession({ requiredRole: "alumno" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const actor = {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  };

  const [bloques, pdfRequests] = await Promise.all([
    getAuthorizedNavigationTree(getDb(), actor),
    listStudentPdfCopyRequests(getDb(), actor),
  ]);

  const allMaterials = bloques.flatMap((b) =>
    b.temas.flatMap((t) => t.subtemas.flatMap((s) => s.materiales)),
  );
  const available = allMaterials.filter((m) => m.estadoAcceso === "disponible");
  const upcoming = allMaterials.filter((m) => m.estadoAcceso === "proximo");

  return (
    <main className="mx-auto max-w-5xl space-y-8">
      <header className="border-b border-slate-200 pb-6">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Planificación Guiada
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-iudex-primary">
          Bienvenido/a al Aula Virtual, {guard.perfil.nombre}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Selecciona cualquier recurso disponible en el panel lateral para
          estudiar temarios PDF protegidos o ver vídeos explicativos.
        </p>
      </header>

      <section className="grid grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Bloques activos</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {bloques.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Materiales disponibles
          </p>
          <p className="mt-2 text-2xl font-bold text-iudex-primary">
            {available.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Próximas publicaciones
          </p>
          <p className="mt-2 text-2xl font-bold text-iudex-accent">
            {upcoming.length}
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          Acceso rápido a materiales publicados
        </h2>
        {available.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            Todavía no tienes materiales desbloqueados. Consulta las fechas de
            próxima publicación en la barra lateral.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {available.slice(0, 6).map((mat) => (
              <Link
                key={mat.id}
                href={`/aula/material/${mat.id}`}
                className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-iudex-primary"
              >
                <p className="text-[11px] font-semibold tracking-wider text-iudex-accent uppercase">
                  {mat.tipo === "video_hls"
                    ? "Vídeo HLS"
                    : mat.tipo === "esquema"
                      ? "Esquema"
                      : "Temario PDF"}
                </p>
                <p className="mt-1 font-semibold text-slate-900 group-hover:text-iudex-primary">
                  {mat.tituloVisible}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          Mis solicitudes de copia PDF
        </h2>
        {pdfRequests.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No has solicitado copias PDF personalizadas todavía. Puedes pedirlas
            desde la página de cualquier temario publicado.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-sm">
            {pdfRequests.slice(0, 8).map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between gap-4 px-5 py-3.5"
              >
                <div className="min-w-0">
                  <Link
                    href={`/aula/material/${req.materialId}`}
                    className="truncate text-sm font-semibold text-slate-900 hover:text-iudex-primary"
                  >
                    {req.tituloVisible}
                  </Link>
                  <p className="text-xs text-slate-500">{req.nombreDescarga}</p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 capitalize">
                  {req.estado}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
