import Link from "next/link";
import { notFound } from "next/navigation";
import { StudentTrackingDetailClient } from "@/components/profesor/StudentTrackingDetailClient";
import { getDb } from "@/db/singleton";
import { getStudentTrackingDetail } from "@/lib/admin/tracking-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorSeguimientoAlumnoPage({
  params,
}: {
  params: Promise<{ perfilId: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const { perfilId } = await params;
  const actor = {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  };

  const detail = await getStudentTrackingDetail(getDb(), actor, perfilId);
  if (!detail) {
    notFound();
  }

  const serialized = {
    alumno: {
      ...detail.alumno,
      ultimoAccesoEn: detail.alumno.ultimoAccesoEn
        ? detail.alumno.ultimoAccesoEn.toISOString()
        : null,
    },
    resumenEvaluaciones: detail.resumenEvaluaciones,
    rendimientoPorBloque: detail.rendimientoPorBloque,
    intentos: detail.intentos.map((att) => ({
      ...att,
      inicioEn: att.inicioEn.toISOString(),
      finEn: att.finEn ? att.finEn.toISOString() : null,
    })),
    preguntasMasFalladas: detail.preguntasMasFalladas.map((f) => ({
      ...f,
      ultimoFalloEn: f.ultimoFalloEn.toISOString(),
    })),
    sesionesEstudioRecientes: detail.sesionesEstudioRecientes.map((s) => ({
      ...s,
      inicioEn: s.inicioEn.toISOString(),
      ultimoLatidoEn: s.ultimoLatidoEn.toISOString(),
      finEfectivoEn: s.finEfectivoEn ? s.finEfectivoEn.toISOString() : null,
    })),
  };

  return (
    <main className="space-y-6">
      <header className="space-y-3 border-b border-slate-200 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500">
          <Link
            href="/profesor/seguimiento"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            ← Volver a Seguimiento de Alumnos
          </Link>
          <Link
            href="/profesor/resultados"
            className="text-xs font-semibold text-iudex-primary hover:underline"
          >
            Ir a Análisis de Resultados →
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Ficha Individual de Seguimiento
            </p>
            <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
              {detail.alumno.nombre}
            </h1>
            <p className="mt-0.5 text-xs text-slate-600">
              {detail.alumno.email}
              {detail.alumno.dni ? ` · DNI ${detail.alumno.dni}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!detail.alumno.activo ? (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                Acceso revocado
              </span>
            ) : detail.alumno.enLinea ? (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                ● En línea ahora
              </span>
            ) : detail.alumno.inactivoMas7Dias ? (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                Inactivo más de 7 días
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                Alumno activo
              </span>
            )}
          </div>
        </div>
      </header>

      <StudentTrackingDetailClient detail={serialized} />
    </main>
  );
}
