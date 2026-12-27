"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import type { SerializedInternalResults } from "@/components/profesor/TeacherEvaluationWorkspaceClient";
import type { TipoEvaluacion } from "@/lib/evaluation/evaluation-service";

export interface SerializedEvalSummaryItem {
  id: string;
  slug: string;
  tipo: TipoEvaluacion;
  tituloVisible: string;
  bloqueTitulo: string | null;
  temaTitulo: string | null;
  estadoVisibilidad: string;
  totalPreguntas: number;
  intentosCompletados: number;
  intentosEnCurso: number;
  intentosCongelados: number;
  alumnosDistintos: number;
  notaMediaSobre10: number | null;
  notaMaxSobre10: number | null;
  notaMinSobre10: number | null;
  totalAciertos: number;
  totalFallos: number;
  totalBlancas: number;
  tasaAciertoPorcentaje: number | null;
  ultimoIntentoEn: string | null;
  preguntaMasFallada: {
    preguntaId: string;
    orden: number;
    enunciado: string;
    totalFallos: number;
  } | null;
}

export interface SerializedGlobalFailedQuestion {
  preguntaId: string;
  evaluacionId: string;
  evaluacionTitulo: string;
  orden: number;
  enunciado: string;
  opcionCorrecta: string | null;
  totalFallos: number;
  totalAciertos: number;
  totalIntentosPregunta: number;
  tasaFalloPorcentaje: number;
  alumnosQueFallaron: Array<{
    perfilId: string;
    nombre: string;
    email: string;
    vecesFallada: number;
    ultimaOpcionMarcada: string | null;
    ultimoFalloEn: string;
  }>;
}

export interface SerializedTeacherResultsOverview {
  resumenGlobal: {
    totalEvaluaciones: number;
    evaluacionesConIntentos: number;
    intentosCompletados: number;
    alumnosConIntentos: number;
    notaMediaSobre10: number | null;
    tasaAciertoGlobal: number | null;
    totalAciertos: number;
    totalFallos: number;
    totalBlancas: number;
  };
  evaluaciones: SerializedEvalSummaryItem[];
  preguntasMasFalladasGlobal: SerializedGlobalFailedQuestion[];
}

type SortKey =
  | "titulo"
  | "alumnos"
  | "intentos"
  | "nota"
  | "acierto"
  | "fallos";

const esCollator = new Intl.Collator("es", {
  numeric: true,
  sensitivity: "base",
});

function evaluationTypeLabel(tipo: TipoEvaluacion): string {
  switch (tipo) {
    case "caso_practico":
      return "Caso Práctico";
    case "test_apartado":
      return "Test Apartado";
    case "test_tema":
      return "Test Tema";
    case "test_repaso":
      return "Test Repaso";
    case "test_general":
      return "Simulacro";
  }
}

export function ResultsAnalyticsClient({
  overview,
}: {
  overview: SerializedTeacherResultsOverview;
}) {
  const [activeTab, setActiveTab] = useState<"tests" | "preguntas">("tests");
  const [search, setSearch] = useState("");
  const [tipoFilter, setTipoFilter] = useState<string>("todos");
  const [onlyWithAttempts, setOnlyWithAttempts] = useState(
    overview.resumenGlobal.evaluacionesConIntentos > 0,
  );
  const [sortKey, setSortKey] = useState<SortKey>("intentos");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [sortAnnouncement, setSortAnnouncement] = useState("");

  const [questionSearch, setQuestionSearch] = useState("");

  // Quick drill-down for a selected test directly inside /profesor/resultados
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [selectedTestDetail, setSelectedTestDetail] =
    useState<SerializedInternalResults | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const handleSort = useCallback(
    (key: SortKey, label: string) => {
      let nextDir: "asc" | "desc" = "desc";
      if (sortKey === key) {
        nextDir = sortDir === "asc" ? "desc" : "asc";
      } else if (key === "titulo") {
        nextDir = "asc";
      }
      setSortKey(key);
      setSortDir(nextDir);
      setSortAnnouncement(
        `Tabla ordenada por ${label}, ${nextDir === "asc" ? "ascendente" : "descendente"}`,
      );
    },
    [sortDir, sortKey],
  );

  const handleLoadQuickDetail = useCallback(
    async (evaluacionId: string) => {
      if (selectedTestId === evaluacionId && selectedTestDetail) {
        setSelectedTestId(null);
        setSelectedTestDetail(null);
        return;
      }
      setSelectedTestId(evaluacionId);
      setLoadingDetailId(evaluacionId);
      setDetailError(null);
      try {
        const res = await fetch(
          `/api/profesor/resultados/${encodeURIComponent(evaluacionId)}`,
        );
        if (!res.ok) {
          setDetailError("No se pudo cargar el análisis detallado del test.");
          setSelectedTestDetail(null);
          return;
        }
        const data = (await res.json()) as {
          resultados: SerializedInternalResults;
        };
        setSelectedTestDetail(data.resultados);
      } catch {
        setDetailError("Error de conexión al consultar los resultados.");
        setSelectedTestDetail(null);
      } finally {
        setLoadingDetailId(null);
      }
    },
    [selectedTestDetail, selectedTestId],
  );

  const filteredEvaluations = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = overview.evaluaciones.filter((ev) => {
      if (onlyWithAttempts && ev.intentosCompletados === 0) return false;
      if (tipoFilter !== "todos" && ev.tipo !== tipoFilter) return false;
      if (q) {
        const haystack = `${ev.tituloVisible} ${ev.bloqueTitulo ?? ""} ${ev.temaTitulo ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const factor = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case "titulo":
          return factor * esCollator.compare(a.tituloVisible, b.tituloVisible);
        case "alumnos":
          return factor * (a.alumnosDistintos - b.alumnosDistintos);
        case "intentos":
          return factor * (a.intentosCompletados - b.intentosCompletados);
        case "nota":
          return (
            factor *
            ((a.notaMediaSobre10 ?? -1) - (b.notaMediaSobre10 ?? -1))
          );
        case "acierto":
          return (
            factor *
            ((a.tasaAciertoPorcentaje ?? -1) - (b.tasaAciertoPorcentaje ?? -1))
          );
        case "fallos":
          return factor * (a.totalFallos - b.totalFallos);
      }
    });
  }, [
    onlyWithAttempts,
    overview.evaluaciones,
    search,
    sortDir,
    sortKey,
    tipoFilter,
  ]);

  const filteredGlobalQuestions = useMemo(() => {
    const q = questionSearch.trim().toLowerCase();
    if (!q) return overview.preguntasMasFalladasGlobal;
    return overview.preguntasMasFalladasGlobal.filter((item) => {
      const students = item.alumnosQueFallaron
        .map((s) => `${s.nombre} ${s.email}`)
        .join(" ");
      const haystack = `${item.enunciado} ${item.evaluacionTitulo} ${students}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [overview.preguntasMasFalladasGlobal, questionSearch]);

  const topFailedQuestionsForSelectedTest = useMemo(() => {
    if (!selectedTestDetail) return [];
    return [...selectedTestDetail.preguntasAnalisis]
      .filter((q) => q.fallos > 0)
      .sort((a, b) => {
        if (b.fallos !== a.fallos) return b.fallos - a.fallos;
        return a.orden - b.orden;
      });
  }, [selectedTestDetail]);

  return (
    <div className="space-y-8">
      {/* KPIs globales */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Tests con actividad
          </p>
          <p className="mt-1.5 text-2xl font-bold text-iudex-primary">
            {overview.resumenGlobal.evaluacionesConIntentos}
            <span className="text-sm font-medium text-slate-400">
              {" "}
              / {overview.resumenGlobal.totalEvaluaciones}
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Formularios evaluados
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Intentos completados
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {overview.resumenGlobal.intentosCompletados}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {overview.resumenGlobal.alumnosConIntentos} alumnos activos en tests
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Nota media global
          </p>
          <p className="mt-1.5 text-2xl font-bold text-iudex-primary">
            {overview.resumenGlobal.notaMediaSobre10 !== null
              ? `${overview.resumenGlobal.notaMediaSobre10.toFixed(2)} / 10`
              : "—"}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Corrección +1 / −0,25
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Tasa de acierto
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700">
            {overview.resumenGlobal.tasaAciertoGlobal !== null
              ? `${overview.resumenGlobal.tasaAciertoGlobal.toFixed(1)}%`
              : "—"}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {overview.resumenGlobal.totalAciertos} aciertos totales
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Fallos acumulados
          </p>
          <p className="mt-1.5 text-2xl font-bold text-red-700">
            {overview.resumenGlobal.totalFallos}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {overview.resumenGlobal.totalBlancas} en blanco
          </p>
        </div>
      </section>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Vistas de análisis de resultados"
        className="flex items-center gap-2 overflow-x-auto border-b border-slate-200"
      >
        <button
          type="button"
          role="tab"
          id="results-tab-tests"
          aria-selected={activeTab === "tests"}
          onClick={() => setActiveTab("tests")}
          className={`relative shrink-0 cursor-pointer px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "tests"
              ? "text-iudex-primary after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-iudex-primary"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Resultados por test
          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
            {overview.evaluaciones.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          id="results-tab-preguntas"
          aria-selected={activeTab === "preguntas"}
          onClick={() => setActiveTab("preguntas")}
          className={`relative shrink-0 cursor-pointer px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "preguntas"
              ? "text-iudex-primary after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-iudex-primary"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Preguntas más falladas (Global)
          <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">
            {overview.preguntasMasFalladasGlobal.length}
          </span>
        </button>
      </div>

      {/* TAB 1: RESULTADOS POR TEST */}
      <div
        role="tabpanel"
        aria-labelledby="results-tab-tests"
        hidden={activeTab !== "tests"}
      >
        {activeTab === "tests" ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-1 flex-wrap items-center gap-3">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nombre de test, bloque o tema..."
                  aria-label="Buscar tests"
                  className="min-w-[240px] flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-iudex-primary focus:outline-none"
                />

                <select
                  aria-label="Filtrar por tipo de test"
                  value={tipoFilter}
                  onChange={(e) => setTipoFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="todos">Todos los tipos</option>
                  <option value="test_apartado">Test de Apartado</option>
                  <option value="test_tema">Test de Tema</option>
                  <option value="test_repaso">Test de Repaso</option>
                  <option value="test_general">Simulacro General</option>
                  <option value="caso_practico">Caso Práctico</option>
                </select>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyWithAttempts}
                  onChange={(e) => setOnlyWithAttempts(e.target.checked)}
                  className="h-4 w-4 rounded accent-iudex-primary"
                />
                Solo tests con intentos
              </label>
            </div>

            {/* Desglose rápido del test seleccionado */}
            {selectedTestId ? (
              <section className="rounded-2xl border-2 border-iudex-primary/30 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                      Desglose rápido del test
                    </p>
                    <h2 className="mt-0.5 text-lg font-bold text-iudex-primary">
                      {selectedTestDetail?.evaluacion.tituloVisible ??
                        "Cargando análisis..."}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/profesor/evaluaciones/${selectedTestId}?tab=resultados`}
                      className="rounded-lg bg-iudex-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-iudex-primary-hover"
                    >
                      Abrir análisis completo →
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTestId(null);
                        setSelectedTestDetail(null);
                      }}
                      className="cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>

                {loadingDetailId === selectedTestId ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Cargando preguntas más falladas y alumnos...
                  </p>
                ) : detailError ? (
                  <p role="alert" className="mt-4 text-xs text-red-700">
                    {detailError}
                  </p>
                ) : selectedTestDetail ? (
                  <div className="mt-4 space-y-4">
                    {topFailedQuestionsForSelectedTest.length === 0 ? (
                      <p className="text-xs text-slate-600">
                        No hay preguntas falladas registradas en este test.
                      </p>
                    ) : (
                      <>
                        <p className="text-xs font-semibold text-slate-700">
                          Preguntas más falladas en este test (
                          {topFailedQuestionsForSelectedTest.length} con fallos):
                        </p>
                        <div className="space-y-2.5">
                          {topFailedQuestionsForSelectedTest
                            .slice(0, 8)
                            .map((q) => (
                              <article
                                key={q.preguntaId}
                                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <p className="max-w-3xl text-xs font-semibold text-slate-900">
                                    <span className="mr-1.5 rounded bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-700">
                                      P.{q.orden}
                                    </span>
                                    {q.enunciado}
                                  </p>
                                  <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
                                    {q.fallos}{" "}
                                    {q.fallos === 1 ? "fallo" : "fallos"} (
                                    {q.tasaFalloPorcentaje?.toFixed(0) ?? 0}%)
                                  </span>
                                </div>
                                {q.opcionCorrecta ? (
                                  <p className="mt-1 text-[11px] text-emerald-800">
                                    <strong>Correcta:</strong>{" "}
                                    {q.opcionCorrecta}
                                  </p>
                                ) : null}
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {q.alumnosQueFallaron.map((st) => (
                                    <Link
                                      key={st.perfilId}
                                      href={`/profesor/seguimiento/${st.perfilId}`}
                                      className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-red-800 hover:bg-red-50"
                                      title={
                                        st.ultimaOpcionMarcada
                                          ? `Marcó: ${st.ultimaOpcionMarcada}`
                                          : undefined
                                      }
                                    >
                                      {st.nombre}
                                      <span className="font-bold">
                                        ({st.vecesFallada}×)
                                      </span>
                                    </Link>
                                  ))}
                                </div>
                              </article>
                            ))}
                        </div>
                      </>
                    )}
                  </div>
                ) : null}
              </section>
            ) : null}

            <span id="results-sortable-hint" className="sr-only">
              Columna ordenable
            </span>
            <span
              role="status"
              className="sr-only"
              aria-live="polite"
            >
              {sortAnnouncement}
            </span>

            {filteredEvaluations.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                No se encontraron tests con los filtros actuales.
                {onlyWithAttempts ? (
                  <button
                    type="button"
                    onClick={() => setOnlyWithAttempts(false)}
                    className="ml-2 cursor-pointer font-semibold text-iudex-primary underline"
                  >
                    Mostrar todos los tests ({overview.evaluaciones.length})
                  </button>
                ) : null}
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="results-tests-caption"
                className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <table className="min-w-[880px] w-full border-collapse text-left text-xs">
                  <caption id="results-tests-caption" className="sr-only">
                    Análisis de resultados de alumnos por test
                  </caption>
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th
                        scope="col"
                        aria-sort={
                          sortKey === "titulo"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                        className="p-0"
                      >
                        <button
                          type="button"
                          aria-describedby="results-sortable-hint"
                          onClick={() => handleSort("titulo", "Test")}
                          className="flex w-full cursor-pointer items-center gap-1 px-4 py-3 font-semibold hover:text-iudex-primary"
                        >
                          Test
                          <span aria-hidden="true" className="text-[10px]">
                            {sortKey === "titulo"
                              ? sortDir === "asc"
                                ? "▲"
                                : "▼"
                              : "⇅"}
                          </span>
                        </button>
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          sortKey === "alumnos"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                        className="p-0"
                      >
                        <button
                          type="button"
                          aria-describedby="results-sortable-hint"
                          onClick={() => handleSort("alumnos", "Alumnos")}
                          className="flex w-full cursor-pointer items-center gap-1 px-3 py-3 font-semibold hover:text-iudex-primary"
                        >
                          Alumnos
                          <span aria-hidden="true" className="text-[10px]">
                            {sortKey === "alumnos"
                              ? sortDir === "asc"
                                ? "▲"
                                : "▼"
                              : "⇅"}
                          </span>
                        </button>
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          sortKey === "intentos"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                        className="p-0"
                      >
                        <button
                          type="button"
                          aria-describedby="results-sortable-hint"
                          onClick={() => handleSort("intentos", "Intentos")}
                          className="flex w-full cursor-pointer items-center gap-1 px-3 py-3 font-semibold hover:text-iudex-primary"
                        >
                          Intentos
                          <span aria-hidden="true" className="text-[10px]">
                            {sortKey === "intentos"
                              ? sortDir === "asc"
                                ? "▲"
                                : "▼"
                              : "⇅"}
                          </span>
                        </button>
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          sortKey === "nota"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                        className="p-0"
                      >
                        <button
                          type="button"
                          aria-describedby="results-sortable-hint"
                          onClick={() => handleSort("nota", "Nota media")}
                          className="flex w-full cursor-pointer items-center gap-1 px-3 py-3 font-semibold hover:text-iudex-primary"
                        >
                          Nota media
                          <span aria-hidden="true" className="text-[10px]">
                            {sortKey === "nota"
                              ? sortDir === "asc"
                                ? "▲"
                                : "▼"
                              : "⇅"}
                          </span>
                        </button>
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          sortKey === "acierto"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                        className="p-0"
                      >
                        <button
                          type="button"
                          aria-describedby="results-sortable-hint"
                          onClick={() => handleSort("acierto", "% Acierto")}
                          className="flex w-full cursor-pointer items-center gap-1 px-3 py-3 font-semibold hover:text-iudex-primary"
                        >
                          % Acierto
                          <span aria-hidden="true" className="text-[10px]">
                            {sortKey === "acierto"
                              ? sortDir === "asc"
                                ? "▲"
                                : "▼"
                              : "⇅"}
                          </span>
                        </button>
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          sortKey === "fallos"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                        className="p-0"
                      >
                        <button
                          type="button"
                          aria-describedby="results-sortable-hint"
                          onClick={() => handleSort("fallos", "Fallos")}
                          className="flex w-full cursor-pointer items-center gap-1 px-3 py-3 font-semibold hover:text-iudex-primary"
                        >
                          Fallos
                          <span aria-hidden="true" className="text-[10px]">
                            {sortKey === "fallos"
                              ? sortDir === "asc"
                                ? "▲"
                                : "▼"
                              : "⇅"}
                          </span>
                        </button>
                      </th>
                      <th scope="col" className="px-3 py-3 font-semibold">
                        Pregunta más fallada
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-right font-semibold"
                      >
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEvaluations.map((ev) => (
                      <tr
                        key={ev.id}
                        className={`hover:bg-slate-50/70 ${
                          selectedTestId === ev.id ? "bg-iudex-primary/5" : ""
                        }`}
                      >
                        <th
                          scope="row"
                          className="max-w-xs px-4 py-3 font-semibold text-slate-900"
                        >
                          <Link
                            href={`/profesor/evaluaciones/${ev.id}?tab=resultados`}
                            className="hover:text-iudex-primary hover:underline"
                          >
                            {ev.tituloVisible}
                          </Link>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-normal text-slate-500">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {evaluationTypeLabel(ev.tipo)}
                            </span>
                            {ev.bloqueTitulo ? (
                              <span>{ev.bloqueTitulo}</span>
                            ) : null}
                            <span>· {ev.totalPreguntas} preg.</span>
                          </div>
                        </th>
                        <td className="px-3 py-3 font-medium text-slate-700">
                          {ev.alumnosDistintos}
                        </td>
                        <td className="px-3 py-3 font-semibold text-slate-900">
                          {ev.intentosCompletados}
                        </td>
                        <td className="px-3 py-3 font-bold text-iudex-primary">
                          {ev.notaMediaSobre10 !== null
                            ? `${ev.notaMediaSobre10.toFixed(2)} / 10`
                            : "—"}
                        </td>
                        <td className="px-3 py-3 font-semibold text-emerald-700">
                          {ev.tasaAciertoPorcentaje !== null
                            ? `${ev.tasaAciertoPorcentaje.toFixed(1)}%`
                            : "—"}
                        </td>
                        <td className="px-3 py-3 font-semibold text-red-700">
                          {ev.totalFallos}
                        </td>
                        <td className="max-w-xs px-3 py-3 text-[11px] text-slate-600">
                          {ev.preguntaMasFallada ? (
                            <span className="line-clamp-2">
                              <strong className="text-red-700">
                                P.{ev.preguntaMasFallada.orden} (
                                {ev.preguntaMasFallada.totalFallos}×):
                              </strong>{" "}
                              {ev.preguntaMasFallada.enunciado}
                            </span>
                          ) : (
                            <span className="text-slate-400">Sin fallos</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {ev.intentosCompletados > 0 ? (
                              <button
                                type="button"
                                onClick={() => void handleLoadQuickDetail(ev.id)}
                                className="cursor-pointer rounded-lg border border-iudex-primary/30 bg-iudex-primary/5 px-2.5 py-1 text-[11px] font-semibold text-iudex-primary transition hover:bg-iudex-primary/10"
                              >
                                {selectedTestId === ev.id
                                  ? "Ocultar"
                                  : "Desglose"}
                              </button>
                            ) : null}
                            <Link
                              href={`/profesor/evaluaciones/${ev.id}?tab=resultados`}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
                            >
                              Resultados
                            </Link>
                            <Link
                              href={`/profesor/evaluaciones/${ev.id}?tab=hacer`}
                              className="rounded-lg bg-iudex-primary px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-iudex-primary-hover"
                            >
                              Hacer
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* TAB 2: PREGUNTAS MÁS FALLADAS GLOBALMENTE */}
      <div
        role="tabpanel"
        aria-labelledby="results-tab-preguntas"
        hidden={activeTab !== "preguntas"}
      >
        {activeTab === "preguntas" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <input
                type="search"
                value={questionSearch}
                onChange={(e) => setQuestionSearch(e.target.value)}
                placeholder="Filtrar por enunciado, nombre de test o nombre de alumno..."
                aria-label="Filtrar preguntas más falladas"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-iudex-primary focus:outline-none"
              />
            </div>

            {filteredGlobalQuestions.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                Todavía no hay preguntas falladas registradas por los alumnos.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredGlobalQuestions.map((item) => (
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
                        <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-bold text-red-700">
                          {item.totalFallos}{" "}
                          {item.totalFallos === 1 ? "fallo" : "fallos"} (
                          {item.tasaFalloPorcentaje.toFixed(0)}%)
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                          {item.totalAciertos} aciertos
                        </span>
                      </div>
                    </div>

                    <h3 className="mt-2 text-sm font-semibold leading-relaxed text-slate-900">
                      {item.enunciado}
                    </h3>

                    {item.opcionCorrecta ? (
                      <p className="mt-1.5 text-xs text-emerald-800">
                        <strong>Respuesta correcta:</strong>{" "}
                        {item.opcionCorrecta}
                      </p>
                    ) : null}

                    <div className="mt-3 rounded-xl border border-red-100 bg-red-50/50 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-red-800">
                        Alumnos que la fallaron (
                        {item.alumnosQueFallaron.length})
                      </p>
                      <ul className="mt-2 space-y-1.5">
                        {item.alumnosQueFallaron.map((st) => (
                          <li
                            key={st.perfilId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/profesor/seguimiento/${st.perfilId}`}
                                className="font-semibold text-iudex-primary hover:underline"
                              >
                                {st.nombre}
                              </Link>
                              <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-800">
                                {st.vecesFallada}×
                              </span>
                            </div>
                            {st.ultimaOpcionMarcada ? (
                              <span className="text-[11px] text-slate-600">
                                Marcó:{" "}
                                <em className="text-red-800">
                                  {st.ultimaOpcionMarcada}
                                </em>
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
