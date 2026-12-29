"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  ResultsInteractiveChart,
  type SerializedAnalyticsAttemptPoint,
  type SerializedResultsStudentOption,
} from "@/components/profesor/ResultsInteractiveChart";
import type { SerializedInternalResults } from "@/components/profesor/TeacherEvaluationWorkspaceClient";
import type { TipoEvaluacion } from "@/lib/evaluation/evaluation-service";

export interface SerializedEvalSummaryItem {
  id: string;
  slug: string;
  tipo: TipoEvaluacion;
  tituloVisible: string;
  bloqueId: string | null;
  bloqueOrden: number;
  bloqueTitulo: string;
  temaId: string | null;
  temaOrden: number;
  temaNumero: number | null;
  temaTitulo: string | null;
  esRepaso: boolean;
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
  alumnos: SerializedResultsStudentOption[];
  evaluaciones: SerializedEvalSummaryItem[];
  intentosDataset: SerializedAnalyticsAttemptPoint[];
}

interface TreeStatsRollup {
  totalTests: number;
  testsConIntentos: number;
  intentosCompletados: number;
  notaMediaSobre10: number | null;
  tasaAciertoPorcentaje: number | null;
  totalFallos: number;
}

interface TopicTreeNode {
  key: string;
  titulo: string;
  orden: number;
  esRepaso: boolean;
  stats: TreeStatsRollup;
  tests: SerializedEvalSummaryItem[];
}

interface CategoryTreeNode {
  key: string;
  titulo: string;
  orden: number;
  stats: TreeStatsRollup;
  /** Direct tests for flat categories like Casos Prácticos or Test Generales */
  directTests: SerializedEvalSummaryItem[];
  /** Ordered topics first (Tema 1..N), followed by Repaso at the end */
  topics: TopicTreeNode[];
}

const esCollator = new Intl.Collator("es", {
  numeric: true,
  sensitivity: "base",
});

function roundTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function evaluationTypeLabel(tipo: TipoEvaluacion): string {
  switch (tipo) {
    case "caso_practico":
      return "Caso Práctico";
    case "test_apartado":
      return "Apartado";
    case "test_tema":
      return "Tema Completo";
    case "test_repaso":
      return "Repaso";
    case "test_general":
      return "Simulacro";
  }
}

function testTypeSortWeight(tipo: TipoEvaluacion): number {
  switch (tipo) {
    case "test_apartado":
      return 1;
    case "test_tema":
      return 2;
    case "test_repaso":
      return 3;
    case "caso_practico":
      return 4;
    case "test_general":
      return 5;
  }
}

function computeRollup(items: SerializedEvalSummaryItem[]): TreeStatsRollup {
  let testsConIntentos = 0;
  let intentosCompletados = 0;
  let weightedScoreSum = 0;
  let totalAciertos = 0;
  let totalFallos = 0;
  let totalBlancas = 0;

  for (const ev of items) {
    if (ev.intentosCompletados > 0) {
      testsConIntentos += 1;
      intentosCompletados += ev.intentosCompletados;
      if (ev.notaMediaSobre10 !== null) {
        weightedScoreSum += ev.notaMediaSobre10 * ev.intentosCompletados;
      }
      totalAciertos += ev.totalAciertos;
      totalFallos += ev.totalFallos;
      totalBlancas += ev.totalBlancas;
    }
  }

  const totalSlots = totalAciertos + totalFallos + totalBlancas;
  return {
    totalTests: items.length,
    testsConIntentos,
    intentosCompletados,
    notaMediaSobre10:
      intentosCompletados > 0
        ? roundTwo(weightedScoreSum / intentosCompletados)
        : null,
    tasaAciertoPorcentaje:
      totalSlots > 0 ? roundTwo((totalAciertos / totalSlots) * 100) : null,
    totalFallos,
  };
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
        expanded ? "rotate-90" : "rotate-0"
      }`}
    >
      <path d="M7.5 5l5 5-5 5" />
    </svg>
  );
}

export interface ResultsAnalyticsClientProps {
  overview: SerializedTeacherResultsOverview;
  initialTab?: "arbol" | "graficas";
  initialAlumnoId?: string | null;
  initialBloqueTitulo?: string | null;
  initialEvaluacionId?: string | null;
}

export function ResultsAnalyticsClient({
  overview,
  initialTab = "arbol",
  initialAlumnoId = null,
  initialBloqueTitulo = null,
  initialEvaluacionId = null,
}: ResultsAnalyticsClientProps) {
  const [activeTab, setActiveTab] = useState<"arbol" | "graficas">(initialTab);
  const [chartAlumnoFilter, setChartAlumnoFilter] = useState<string | null>(
    initialAlumnoId,
  );
  const [search, setSearch] = useState("");
  const [onlyWithAttempts, setOnlyWithAttempts] = useState(false);

  // Expanded node keys for Categories and Topics/Repaso
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    // Auto-expand categories that already have student attempts
    for (const ev of overview.evaluaciones) {
      if (ev.intentosCompletados > 0) {
        initial.add(`cat:${ev.bloqueTitulo}`);
        if (ev.temaTitulo) {
          initial.add(`topic:${ev.bloqueTitulo}::${ev.temaTitulo}`);
        }
      }
    }
    return initial;
  });

  // Inline quick drill-down for a selected test inside the tree
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [selectedTestDetail, setSelectedTestDetail] =
    useState<SerializedInternalResults | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Build hierarchical depth tree: Category (Bloque) -> Tema 1..N -> Repaso -> Tests
  const categoryTree = useMemo<CategoryTreeNode[]>(() => {
    const q = search.trim().toLowerCase();

    const filtered = overview.evaluaciones.filter((ev) => {
      if (onlyWithAttempts && ev.intentosCompletados === 0) return false;
      if (q) {
        const hay = `${ev.tituloVisible} ${ev.bloqueTitulo} ${ev.temaTitulo ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const catMap = new Map<
      string,
      { titulo: string; orden: number; items: SerializedEvalSummaryItem[] }
    >();

    for (const ev of filtered) {
      const existing = catMap.get(ev.bloqueTitulo);
      if (!existing) {
        catMap.set(ev.bloqueTitulo, {
          titulo: ev.bloqueTitulo,
          orden: ev.bloqueOrden,
          items: [ev],
        });
      } else {
        existing.items.push(ev);
      }
    }

    const categories: CategoryTreeNode[] = [...catMap.values()]
      .sort(
        (a, b) => a.orden - b.orden || esCollator.compare(a.titulo, b.titulo),
      )
      .map((cat) => {
        const directTests: SerializedEvalSummaryItem[] = [];
        const topicMap = new Map<
          string,
          {
            titulo: string;
            orden: number;
            esRepaso: boolean;
            tests: SerializedEvalSummaryItem[];
          }
        >();

        for (const ev of cat.items) {
          if (!ev.temaTitulo) {
            directTests.push(ev);
            continue;
          }
          const tKey = ev.temaTitulo;
          const existing = topicMap.get(tKey);
          if (!existing) {
            topicMap.set(tKey, {
              titulo: ev.temaTitulo,
              orden: ev.temaOrden,
              esRepaso: ev.esRepaso,
              tests: [ev],
            });
          } else {
            existing.tests.push(ev);
          }
        }

        const sortTests = (list: SerializedEvalSummaryItem[]) =>
          [...list].sort((a, b) => {
            const wDiff =
              testTypeSortWeight(a.tipo) - testTypeSortWeight(b.tipo);
            if (wDiff !== 0) return wDiff;
            return esCollator.compare(a.tituloVisible, b.tituloVisible);
          });

        // Order topics: regular Temas first (ascending order), then Repaso at the end!
        const topics: TopicTreeNode[] = [...topicMap.values()]
          .sort((a, b) => {
            if (a.esRepaso !== b.esRepaso) return a.esRepaso ? 1 : -1;
            if (a.orden !== b.orden) return a.orden - b.orden;
            return esCollator.compare(a.titulo, b.titulo);
          })
          .map((t) => {
            const sortedTests = sortTests(t.tests);
            return {
              key: `topic:${cat.titulo}::${t.titulo}`,
              titulo: t.titulo,
              orden: t.orden,
              esRepaso: t.esRepaso,
              stats: computeRollup(sortedTests),
              tests: sortedTests,
            };
          });

        return {
          key: `cat:${cat.titulo}`,
          titulo: cat.titulo,
          orden: cat.orden,
          stats: computeRollup(cat.items),
          directTests: sortTests(directTests),
          topics,
        };
      });

    return categories;
  }, [onlyWithAttempts, overview.evaluaciones, search]);

  const allExpandableKeys = useMemo(() => {
    const keys: string[] = [];
    for (const cat of categoryTree) {
      keys.push(cat.key);
      for (const topic of cat.topics) {
        keys.push(topic.key);
      }
    }
    return keys;
  }, [categoryTree]);

  const isSearching = search.trim().length > 0;
  const allExpanded =
    allExpandableKeys.length > 0 &&
    allExpandableKeys.every((k) => expandedNodes.has(k));

  function toggleNode(key: string) {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function handleToggleAll() {
    if (allExpanded) {
      setExpandedNodes(new Set());
    } else {
      setExpandedNodes(new Set(allExpandableKeys));
    }
  }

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

  const topFailedQuestionsForSelectedTest = useMemo(() => {
    if (!selectedTestDetail) return [];
    return [...selectedTestDetail.preguntasAnalisis]
      .filter((q) => q.fallos > 0)
      .sort((a, b) => {
        if (b.fallos !== a.fallos) return b.fallos - a.fallos;
        return a.orden - b.orden;
      });
  }, [selectedTestDetail]);

  function openStudentInChart(perfilId: string) {
    setChartAlumnoFilter(perfilId);
    setActiveTab("graficas");
  }

  function renderTestLeafRow(ev: SerializedEvalSummaryItem) {
    const isExpandedDetail = selectedTestId === ev.id;
    return (
      <div
        key={ev.id}
        className={`rounded-xl border transition ${
          isExpandedDetail
            ? "border-iudex-primary/40 bg-iudex-primary/[0.03]"
            : "border-slate-200/80 bg-white hover:border-slate-300"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/profesor/evaluaciones/${ev.id}?tab=resultados`}
                className="text-xs font-semibold text-slate-900 hover:text-iudex-primary hover:underline"
              >
                {ev.tituloVisible}
              </Link>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                {evaluationTypeLabel(ev.tipo)}
              </span>
              <span className="text-[11px] text-slate-400">
                {ev.totalPreguntas} preg.
              </span>
            </div>
            {ev.preguntaMasFallada ? (
              <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">
                <strong className="text-red-700">
                  Más fallada P.{ev.preguntaMasFallada.orden} (
                  {ev.preguntaMasFallada.totalFallos}×):
                </strong>{" "}
                {ev.preguntaMasFallada.enunciado}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-3 text-[11px]">
              <span className="text-slate-600">
                <strong className="text-slate-900">
                  {ev.intentosCompletados}
                </strong>{" "}
                int. ({ev.alumnosDistintos} al.)
              </span>
              <span className="font-bold text-iudex-primary">
                {ev.notaMediaSobre10 !== null
                  ? `${ev.notaMediaSobre10.toFixed(2)}/10`
                  : "—"}
              </span>
              {ev.tasaAciertoPorcentaje !== null ? (
                <span className="font-semibold text-emerald-700">
                  {ev.tasaAciertoPorcentaje.toFixed(0)}%
                </span>
              ) : null}
              {ev.totalFallos > 0 ? (
                <span className="font-semibold text-red-700">
                  {ev.totalFallos} F
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5">
              {ev.intentosCompletados > 0 ? (
                <button
                  type="button"
                  onClick={() => void handleLoadQuickDetail(ev.id)}
                  className="cursor-pointer rounded-lg border border-iudex-primary/30 bg-iudex-primary/5 px-2.5 py-1 text-[11px] font-semibold text-iudex-primary transition hover:bg-iudex-primary/10"
                >
                  {isExpandedDetail ? "Ocultar" : "Desglose"}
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
          </div>
        </div>

        {/* Desglose rápido inline debajo del test */}
        {isExpandedDetail ? (
          <div className="border-t border-iudex-primary/20 bg-slate-50/70 px-4 py-4">
            {loadingDetailId === ev.id ? (
              <p className="text-xs text-slate-500">
                Cargando preguntas más falladas y alumnos...
              </p>
            ) : detailError ? (
              <p role="alert" className="text-xs text-red-700">
                {detailError}
              </p>
            ) : selectedTestDetail ? (
              topFailedQuestionsForSelectedTest.length === 0 ? (
                <p className="text-xs text-slate-600">
                  No hay preguntas falladas registradas en este test.
                </p>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Preguntas más falladas en este test (
                      {topFailedQuestionsForSelectedTest.length} con fallos):
                    </p>
                    <Link
                      href={`/profesor/evaluaciones/${ev.id}?tab=resultados`}
                      className="text-xs font-semibold text-iudex-primary hover:underline"
                    >
                      Ver análisis completo del test →
                    </Link>
                  </div>
                  {topFailedQuestionsForSelectedTest.slice(0, 6).map((q) => (
                    <article
                      key={q.preguntaId}
                      className="rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="max-w-3xl text-xs font-semibold text-slate-900">
                          <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700">
                            P.{q.orden}
                          </span>
                          {q.enunciado}
                        </p>
                        <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                          {q.fallos} {q.fallos === 1 ? "fallo" : "fallos"} (
                          {q.tasaFalloPorcentaje?.toFixed(0) ?? 0}%)
                        </span>
                      </div>
                      {q.opcionCorrecta ? (
                        <p className="mt-1 text-[11px] text-emerald-800">
                          <strong>Correcta:</strong> {q.opcionCorrecta}
                        </p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {q.alumnosQueFallaron.map((st) => (
                          <button
                            key={st.perfilId}
                            type="button"
                            onClick={() => openStudentInChart(st.perfilId)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-red-200 bg-red-50/50 px-2.5 py-0.5 text-[11px] font-medium text-red-800 transition hover:bg-red-100"
                            title={
                              st.ultimaOpcionMarcada
                                ? `Marcó: ${st.ultimaOpcionMarcada} — Clic para ver en gráfica`
                                : "Clic para ver en gráfica"
                            }
                          >
                            {st.nombre}
                            <span className="font-bold">
                              ({st.vecesFallada}×)
                            </span>
                          </button>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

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
            {overview.resumenGlobal.alumnosConIntentos} alumnos evaluados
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
            Baremo oficial por cuerpo
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Tasa de acierto</p>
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

      {/* Pestañas principales */}
      <div
        role="tablist"
        aria-label="Vistas de análisis de resultados"
        className="flex items-center gap-2 overflow-x-auto border-b border-slate-200"
      >
        <button
          type="button"
          role="tab"
          id="results-tab-arbol"
          aria-selected={activeTab === "arbol"}
          onClick={() => setActiveTab("arbol")}
          className={`relative shrink-0 cursor-pointer px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "arbol"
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
          id="results-tab-graficas"
          aria-selected={activeTab === "graficas"}
          onClick={() => setActiveTab("graficas")}
          className={`relative shrink-0 cursor-pointer px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "graficas"
              ? "text-iudex-primary after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-iudex-primary"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Gráfica interactiva
          <span className="ml-2 rounded-full bg-iudex-primary/10 px-2 py-0.5 text-xs font-bold text-iudex-primary">
            {overview.intentosDataset.length}
          </span>
        </button>
      </div>

      {/* TAB 1: ÁRBOL DE PROFUNDIDAD */}
      <div
        role="tabpanel"
        aria-labelledby="results-tab-arbol"
        hidden={activeTab !== "arbol"}
      >
        {activeTab === "arbol" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar categoría, tema, repaso o test..."
                aria-label="Buscar en el árbol de tests"
                className="min-h-10 min-w-0 w-full flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-iudex-primary focus:outline-none sm:min-h-0 sm:min-w-[240px] sm:w-auto"
              />

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={onlyWithAttempts}
                    onChange={(e) => setOnlyWithAttempts(e.target.checked)}
                    className="h-4 w-4 rounded accent-iudex-primary"
                  />
                  Solo con intentos
                </label>

                <button
                  type="button"
                  aria-expanded={allExpanded}
                  onClick={handleToggleAll}
                  className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {allExpanded ? "Contraer todo" : "Expandir todo"}
                </button>
              </div>
            </div>

            {categoryTree.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                No se encontraron tests con los filtros actuales.
                {onlyWithAttempts ? (
                  <button
                    type="button"
                    onClick={() => setOnlyWithAttempts(false)}
                    className="ml-2 cursor-pointer font-semibold text-iudex-primary underline"
                  >
                    Mostrar el árbol completo ({overview.evaluaciones.length})
                  </button>
                ) : null}
              </div>
            ) : (
              <section
                aria-label="Árbol jerárquico de resultados por categoría, tema y repaso"
                className="space-y-3"
              >
                {categoryTree.map((cat) => {
                  const catOpen = isSearching || expandedNodes.has(cat.key);
                  return (
                    <div
                      key={cat.key}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                    >
                      {/* Nivel 1: Categoría / Bloque */}
                      <button
                        type="button"
                        aria-expanded={catOpen}
                        onClick={() => toggleNode(cat.key)}
                        className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 bg-slate-50/80 px-5 py-4 text-left transition hover:bg-slate-100/80"
                      >
                        <div className="flex items-center gap-2.5">
                          <ChevronIcon expanded={catOpen} />
                          <span className="text-sm font-bold text-iudex-primary">
                            {cat.titulo}
                          </span>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-2xs">
                            {cat.stats.totalTests}{" "}
                            {cat.stats.totalTests === 1 ? "test" : "tests"}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              cat.stats.intentosCompletados > 0
                                ? "bg-iudex-primary/10 text-iudex-primary"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {cat.stats.intentosCompletados} intentos
                          </span>
                          {cat.stats.notaMediaSobre10 !== null ? (
                            <span className="font-bold text-slate-900">
                              Media {cat.stats.notaMediaSobre10.toFixed(2)}/10
                            </span>
                          ) : null}
                          {cat.stats.tasaAciertoPorcentaje !== null ? (
                            <span className="font-semibold text-emerald-700">
                              {cat.stats.tasaAciertoPorcentaje.toFixed(0)}%
                              acierto
                            </span>
                          ) : null}
                        </div>
                      </button>

                      {/* Contenido desplegado de Categoría */}
                      {catOpen ? (
                        <div className="space-y-2.5 border-t border-slate-200 bg-white p-4">
                          {/* Nivel 2: Temas (primero) y Repaso (al final) */}
                          {cat.topics.map((topic) => {
                            const topicOpen =
                              isSearching || expandedNodes.has(topic.key);
                            return (
                              <div
                                key={topic.key}
                                className={`overflow-hidden rounded-xl border ${
                                  topic.esRepaso
                                    ? "border-iudex-accent/40 bg-amber-50/30"
                                    : "border-slate-200 bg-slate-50/40"
                                }`}
                              >
                                <button
                                  type="button"
                                  aria-expanded={topicOpen}
                                  onClick={() => toggleNode(topic.key)}
                                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-100/70"
                                >
                                  <div className="flex items-center gap-2">
                                    <ChevronIcon expanded={topicOpen} />
                                    <span
                                      className={`text-xs font-bold ${
                                        topic.esRepaso
                                          ? "text-iudex-primary"
                                          : "text-slate-800"
                                      }`}
                                    >
                                      {topic.titulo}
                                    </span>
                                    {topic.esRepaso ? (
                                      <span className="rounded-full bg-iudex-accent/20 px-2 py-0.5 text-[10px] font-bold text-iudex-primary uppercase">
                                        Repaso
                                      </span>
                                    ) : null}
                                    <span className="text-[11px] text-slate-500">
                                      ({topic.stats.totalTests}{" "}
                                      {topic.stats.totalTests === 1
                                        ? "test"
                                        : "tests"}
                                      )
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                                    <span
                                      className={`rounded-full px-2 py-0.5 font-semibold ${
                                        topic.stats.intentosCompletados > 0
                                          ? "bg-white text-iudex-primary shadow-2xs"
                                          : "text-slate-400"
                                      }`}
                                    >
                                      {topic.stats.intentosCompletados} int.
                                    </span>
                                    {topic.stats.notaMediaSobre10 !== null ? (
                                      <span className="font-bold text-slate-800">
                                        {topic.stats.notaMediaSobre10.toFixed(2)}
                                        /10
                                      </span>
                                    ) : null}
                                    {topic.stats.tasaAciertoPorcentaje !==
                                    null ? (
                                      <span className="font-semibold text-emerald-700">
                                        {topic.stats.tasaAciertoPorcentaje.toFixed(
                                          0,
                                        )}
                                        %
                                      </span>
                                    ) : null}
                                  </div>
                                </button>

                                {/* Nivel 3: Tests del Tema o Repaso */}
                                {topicOpen ? (
                                  <div className="space-y-2 border-t border-slate-200/70 bg-white/80 p-3 pl-6">
                                    {topic.tests.map((ev) =>
                                      renderTestLeafRow(ev),
                                    )}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}

                          {/* Tests directos (para Casos Prácticos / Test Generales sin subtema) */}
                          {cat.directTests.length > 0 ? (
                            <div className="space-y-2 pl-2">
                              {cat.directTests.map((ev) =>
                                renderTestLeafRow(ev),
                              )}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        ) : null}
      </div>

      {/* TAB 2: GRÁFICA INTERACTIVA DINÁMICA */}
      <div
        role="tabpanel"
        aria-labelledby="results-tab-graficas"
        hidden={activeTab !== "graficas"}
      >
        {activeTab === "graficas" ? (
          <ResultsInteractiveChart
            key={`chart-${chartAlumnoFilter ?? "todos"}`}
            alumnos={overview.alumnos}
            evaluaciones={overview.evaluaciones}
            attempts={overview.intentosDataset}
            initialAlumnoId={chartAlumnoFilter}
            initialBloqueTitulo={initialBloqueTitulo}
            initialEvaluacionId={initialEvaluacionId}
          />
        ) : null}
      </div>
    </div>
  );
}
