"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import {
  AttemptReviewPanel,
  type ReviewFilter,
  type SerializedCompletedReview,
} from "@/components/evaluation/AttemptReviewPanel";
import type { TipoEvaluacion } from "@/lib/evaluation/evaluation-service";

export interface SerializedStudentTrackingDetail {
  alumno: {
    perfilId: string;
    nombre: string;
    email: string;
    dni: string | null;
    activo: boolean;
    politicaAceptada: boolean;
    enLinea: boolean;
    ultimoAccesoEn: string | null;
    inactivoMas7Dias: boolean;
    minutosEstudioTotales: number;
    totalSesionesEstudio: number;
    accesoCursosRestringido: boolean;
    bloquesMatriculados: string[];
  };
  resumenEvaluaciones: {
    intentosCompletados: number;
    testsDistintosCompletados: number;
    intentosEnCurso: number;
    intentosCongelados: number;
    notaMediaSobre10: number | null;
    mejorNotaSobre10: number | null;
    totalAciertos: number;
    totalFallos: number;
    totalBlancas: number;
    tasaAciertoPorcentaje: number | null;
  };
  rendimientoPorBloque: Array<{
    bloqueTitulo: string;
    intentosCompletados: number;
    testsDistintos: number;
    notaMediaSobre10: number;
    aciertos: number;
    fallos: number;
    tasaAciertoPorcentaje: number;
  }>;
  intentos: Array<{
    sesionId: string;
    evaluacionId: string;
    evaluacionTitulo: string;
    evaluacionTipo: TipoEvaluacion;
    bloqueTitulo: string | null;
    estado: "en_curso" | "completada" | "congelada";
    totalPreguntas: number;
    aciertos: number;
    fallos: number;
    blancas: number;
    notaSobre10: number | null;
    porcentajeAciertos: number | null;
    motivoCongelacion: string | null;
    inicioEn: string;
    finEn: string | null;
  }>;
  preguntasMasFalladas: Array<{
    preguntaId: string;
    evaluacionId: string;
    evaluacionTitulo: string;
    orden: number;
    enunciado: string;
    vecesFallada: number;
    ultimoFalloEn: string;
    ultimaOpcionMarcada: string | null;
    opcionCorrecta: string | null;
  }>;
  sesionesEstudioRecientes: Array<{
    id: string;
    estado: "activa" | "cerrada" | "sustituida" | "inactiva";
    inicioEn: string;
    ultimoLatidoEn: string;
    finEfectivoEn: string | null;
    duracionMinutos: number;
  }>;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatMadridDateClient(iso: string | null): string {
  if (!iso) return "Sin registro";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function StudentTrackingDetailClient({
  detail,
}: {
  detail: SerializedStudentTrackingDetail;
}) {
  const [activeTab, setActiveTab] = useState<
    "intentos" | "fallos" | "sesiones"
  >("intentos");
  const [selectedReview, setSelectedReview] =
    useState<SerializedCompletedReview | null>(null);
  const [selectedReviewFilter, setSelectedReviewFilter] =
    useState<ReviewFilter>("todas");
  const [loadingAttemptId, setLoadingAttemptId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const handleOpenAttempt = useCallback(
    async (sesionId: string, filter: ReviewFilter) => {
      setLoadingAttemptId(sesionId);
      setReviewError(null);
      try {
        const res = await fetch(
          `/api/aula/intentos/${encodeURIComponent(sesionId)}`,
        );
        if (!res.ok) {
          setReviewError("No se pudo cargar la corrección de este intento.");
          return;
        }
        const data = (await res.json()) as {
          revision: SerializedCompletedReview;
        };
        setSelectedReviewFilter(filter);
        setSelectedReview(data.revision);
      } catch {
        setReviewError("Error de conexión al cargar el examen.");
      } finally {
        setLoadingAttemptId(null);
      }
    },
    [],
  );

  if (selectedReview) {
    return (
      <AttemptReviewPanel
        key={`${selectedReview.sesionId}-${selectedReviewFilter}`}
        review={selectedReview}
        initialFilter={selectedReviewFilter}
        showStudentBanner={true}
        onBackToHistory={() => setSelectedReview(null)}
        backToHistoryLabel={`Volver al seguimiento de ${detail.alumno.nombre}`}
      />
    );
  }

  return (
    <div className="space-y-8">
      {/* KPIs del alumno */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Tiempo de estudio</p>
          <p className="mt-1 text-2xl font-bold text-iudex-primary">
            {formatDuration(detail.alumno.minutosEstudioTotales)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {detail.alumno.totalSesionesEstudio} sesiones
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Nota media</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {detail.resumenEvaluaciones.notaMediaSobre10 !== null
              ? `${detail.resumenEvaluaciones.notaMediaSobre10.toFixed(2)} / 10`
              : "—"}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {detail.resumenEvaluaciones.mejorNotaSobre10 !== null
              ? `Mejor nota: ${detail.resumenEvaluaciones.mejorNotaSobre10.toFixed(2)}`
              : "Sin intentos"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Tests completados
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {detail.resumenEvaluaciones.intentosCompletados}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {detail.resumenEvaluaciones.testsDistintosCompletados} tests
            distintos
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Tasa de acierto</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {detail.resumenEvaluaciones.tasaAciertoPorcentaje !== null
              ? `${detail.resumenEvaluaciones.tasaAciertoPorcentaje.toFixed(1)}%`
              : "—"}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {detail.resumenEvaluaciones.totalAciertos} A ·{" "}
            {detail.resumenEvaluaciones.totalFallos} F ·{" "}
            {detail.resumenEvaluaciones.totalBlancas} B
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Último acceso</p>
          <p className="mt-1.5 text-sm font-bold text-slate-900">
            {formatMadridDateClient(detail.alumno.ultimoAccesoEn)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {detail.resumenEvaluaciones.intentosCongelados > 0
              ? `${detail.resumenEvaluaciones.intentosCongelados} intentos congelados`
              : "Sin incidencias graves"}
          </p>
        </div>
      </section>

      {/* Rendimiento por bloque */}
      {detail.rendimientoPorBloque.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">
            Rendimiento por bloque / curso
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {detail.rendimientoPorBloque.map((blk) => (
              <article
                key={blk.bloqueTitulo}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <p className="text-xs font-semibold text-iudex-primary">
                  {blk.bloqueTitulo}
                </p>
                <div className="mt-2 flex items-baseline justify-between">
                  <p className="text-xl font-bold text-slate-900">
                    {blk.notaMediaSobre10.toFixed(2)} / 10
                  </p>
                  <span className="text-xs font-semibold text-emerald-700">
                    {blk.tasaAciertoPorcentaje.toFixed(1)}% acierto
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {blk.intentosCompletados} intentos ({blk.testsDistintos}{" "}
                  tests) · {blk.aciertos} A / {blk.fallos} F
                </p>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* Cursos matriculados */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-700">
              Cursos habilitados:
            </span>
            {detail.alumno.bloquesMatriculados.length === 0 ? (
              <span className="text-slate-500">Ninguno asignado</span>
            ) : (
              detail.alumno.bloquesMatriculados.map((titulo) => (
                <span
                  key={titulo}
                  className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                >
                  {titulo}
                </span>
              ))
            )}
          </div>
          <Link
            href="/profesor/alumnos"
            className="text-xs font-semibold text-iudex-primary hover:underline"
          >
            Gestionar matrícula →
          </Link>
        </div>
      </section>

      {reviewError ? (
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {reviewError}
        </p>
      ) : null}

      {/* Pestañas de detalle */}
      <div
        role="tablist"
        aria-label="Secciones de seguimiento del alumno"
        className="flex items-center gap-2 overflow-x-auto border-b border-slate-200"
      >
        <button
          type="button"
          role="tab"
          id="student-tab-intentos"
          aria-selected={activeTab === "intentos"}
          onClick={() => setActiveTab("intentos")}
          className={`relative shrink-0 cursor-pointer px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "intentos"
              ? "text-iudex-primary after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-iudex-primary"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Historial de tests
          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
            {detail.intentos.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          id="student-tab-fallos"
          aria-selected={activeTab === "fallos"}
          onClick={() => setActiveTab("fallos")}
          className={`relative shrink-0 cursor-pointer px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "fallos"
              ? "text-iudex-primary after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-iudex-primary"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Preguntas más falladas
          <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">
            {detail.preguntasMasFalladas.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          id="student-tab-sesiones"
          aria-selected={activeTab === "sesiones"}
          onClick={() => setActiveTab("sesiones")}
          className={`relative shrink-0 cursor-pointer px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "sesiones"
              ? "text-iudex-primary after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-iudex-primary"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Sesiones de estudio
          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
            {detail.sesionesEstudioRecientes.length}
          </span>
        </button>
      </div>

      {/* TAB: HISTORIAL DE TESTS */}
      <div
        role="tabpanel"
        aria-labelledby="student-tab-intentos"
        hidden={activeTab !== "intentos"}
      >
        {activeTab === "intentos" ? (
          detail.intentos.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
              Este alumno todavía no ha iniciado ningún test.
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="student-attempts-caption"
              className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <table className="min-w-[780px] w-full border-collapse text-left text-xs">
                <caption id="student-attempts-caption" className="sr-only">
                  Historial de tests realizados por {detail.alumno.nombre}
                </caption>
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Test
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Fecha
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Estado
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Nota
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      A / F / B
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-right font-semibold"
                    >
                      Inspección
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.intentos.map((att) => {
                    const isLoading = loadingAttemptId === att.sesionId;
                    return (
                      <tr key={att.sesionId} className="hover:bg-slate-50/70">
                        <th
                          scope="row"
                          className="px-4 py-3 font-semibold text-slate-900"
                        >
                          <Link
                            href={`/profesor/evaluaciones/${att.evaluacionId}?tab=resultados`}
                            className="hover:text-iudex-primary hover:underline"
                          >
                            {att.evaluacionTitulo}
                          </Link>
                          {att.bloqueTitulo ? (
                            <span className="block text-[11px] font-normal text-slate-500">
                              {att.bloqueTitulo}
                            </span>
                          ) : null}
                        </th>
                        <td className="px-3 py-3 text-slate-600">
                          {formatMadridDateClient(att.finEn ?? att.inicioEn)}
                        </td>
                        <td className="px-3 py-3">
                          {att.estado === "completada" ? (
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                              Completado
                            </span>
                          ) : att.estado === "en_curso" ? (
                            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              En curso
                            </span>
                          ) : (
                            <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                              Congelado
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-bold text-iudex-primary">
                          {att.notaSobre10 !== null
                            ? `${att.notaSobre10.toFixed(2)} / 10`
                            : "—"}
                        </td>
                        <td className="px-3 py-3">
                          {att.estado === "completada" ? (
                            <span>
                              <strong className="text-emerald-700">
                                {att.aciertos}
                              </strong>{" "}
                              /{" "}
                              <strong className="text-red-700">
                                {att.fallos}
                              </strong>{" "}
                              /{" "}
                              <span className="text-slate-500">
                                {att.blancas}
                              </span>
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {att.estado === "completada" ? (
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() =>
                                  void handleOpenAttempt(att.sesionId, "todas")
                                }
                                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                              >
                                {isLoading ? "Cargando..." : "Ver examen"}
                              </button>
                              {att.fallos > 0 ? (
                                <button
                                  type="button"
                                  disabled={isLoading}
                                  onClick={() =>
                                    void handleOpenAttempt(
                                      att.sesionId,
                                      "falladas",
                                    )
                                  }
                                  className="cursor-pointer rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                                >
                                  Falladas ({att.fallos})
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {att.motivoCongelacion ?? "Sin entregar"}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </div>

      {/* TAB: PREGUNTAS MÁS FALLADAS DEL ALUMNO */}
      <div
        role="tabpanel"
        aria-labelledby="student-tab-fallos"
        hidden={activeTab !== "fallos"}
      >
        {activeTab === "fallos" ? (
          detail.preguntasMasFalladas.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
              Este alumno no tiene preguntas falladas en intentos completados.
            </div>
          ) : (
            <div className="space-y-4">
              {detail.preguntasMasFalladas.map((item) => (
                <article
                  key={item.preguntaId}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/profesor/evaluaciones/${item.evaluacionId}?tab=resultados`}
                      className="text-xs font-semibold text-iudex-accent hover:underline"
                    >
                      {item.evaluacionTitulo} · Pregunta #{item.orden}
                    </Link>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-semibold text-red-700">
                        Fallada {item.vecesFallada}{" "}
                        {item.vecesFallada === 1 ? "vez" : "veces"}
                      </span>
                      <span className="text-slate-400">
                        {formatMadridDateClient(item.ultimoFalloEn)}
                      </span>
                    </div>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold leading-relaxed text-slate-900">
                    {item.enunciado}
                  </h3>
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {item.ultimaOpcionMarcada ? (
                      <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-xs text-red-900">
                        <p className="font-semibold text-red-700">
                          Última respuesta del alumno:
                        </p>
                        <p className="mt-0.5">{item.ultimaOpcionMarcada}</p>
                      </div>
                    ) : null}
                    {item.opcionCorrecta ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                        <p className="font-semibold text-emerald-700">
                          Respuesta correcta:
                        </p>
                        <p className="mt-0.5">{item.opcionCorrecta}</p>
                      </div>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          )
        ) : null}
      </div>

      {/* TAB: SESIONES DE ESTUDIO */}
      <div
        role="tabpanel"
        aria-labelledby="student-tab-sesiones"
        hidden={activeTab !== "sesiones"}
      >
        {activeTab === "sesiones" ? (
          detail.sesionesEstudioRecientes.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
              No hay sesiones de estudio registradas para este alumno.
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="student-sessions-caption"
              className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <table className="min-w-[600px] w-full border-collapse text-left text-xs">
                <caption id="student-sessions-caption" className="sr-only">
                  Sesiones de estudio recientes de {detail.alumno.nombre}
                </caption>
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Inicio
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Última actividad / Fin
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Duración
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Estado
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.sesionesEstudioRecientes.map((sess) => (
                    <tr key={sess.id} className="hover:bg-slate-50/60">
                      <th
                        scope="row"
                        className="px-4 py-3 font-medium text-slate-900"
                      >
                        {formatMadridDateClient(sess.inicioEn)}
                      </th>
                      <td className="px-3 py-3 text-slate-600">
                        {formatMadridDateClient(
                          sess.finEfectivoEn ?? sess.ultimoLatidoEn,
                        )}
                      </td>
                      <td className="px-3 py-3 font-semibold text-iudex-primary">
                        {formatDuration(sess.duracionMinutos)}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-700">
                        {sess.estado}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </div>
    </div>
  );
}
