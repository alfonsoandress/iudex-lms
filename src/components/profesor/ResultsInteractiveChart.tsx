"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  AttemptReviewPanel,
  type ReviewFilter,
  type SerializedCompletedReview,
} from "@/components/evaluation/AttemptReviewPanel";
import type { TipoEvaluacion } from "@/lib/evaluation/evaluation-service";

export interface SerializedResultsStudentOption {
  perfilId: string;
  nombre: string;
  email: string;
}

export interface SerializedAnalyticsAttemptPoint {
  sesionId: string;
  perfilId: string;
  alumnoNombre: string;
  alumnoEmail: string;
  evaluacionId: string;
  evaluacionTitulo: string;
  evaluacionTipo: TipoEvaluacion;
  bloqueId: string | null;
  bloqueTitulo: string;
  temaId: string | null;
  temaTitulo: string;
  esRepaso: boolean;
  totalPreguntas: number;
  aciertos: number;
  fallos: number;
  blancas: number;
  notaSobre10: number;
  porcentajeAciertos: number;
  fechaEn: string;
}

export interface SerializedEvalOption {
  id: string;
  tituloVisible: string;
  tipo: TipoEvaluacion;
  bloqueId: string | null;
  bloqueOrden: number;
  bloqueTitulo: string;
  temaId: string | null;
  temaOrden: number;
  temaTitulo: string | null;
  esRepaso: boolean;
  intentosCompletados: number;
}

type ChartMode = "evolucion" | "alumnos" | "agrupacion" | "distribucion";
type ChartMetric = "nota" | "acierto";
type GroupLevel = "bloque" | "tema" | "test";
type PeriodFilter = "todo" | "7d" | "30d" | "90d";

const SERIES_COLORS = [
  "#6B1D3E",
  "#C5A059",
  "#0F766E",
  "#2563EB",
  "#9333EA",
  "#EA580C",
  "#0284C7",
  "#BE123C",
] as const;

const esCollator = new Intl.Collator("es", {
  numeric: true,
  sensitivity: "base",
});

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
  }).format(d);
}

function formatFullDateTime(iso: string): string {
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

function truncateLabel(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1))}…`;
}

function roundTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface ResultsInteractiveChartProps {
  alumnos: SerializedResultsStudentOption[];
  evaluaciones: SerializedEvalOption[];
  attempts: SerializedAnalyticsAttemptPoint[];
  initialAlumnoId?: string | null;
  initialBloqueTitulo?: string | null;
  initialEvaluacionId?: string | null;
}

export function ResultsInteractiveChart({
  alumnos,
  evaluaciones,
  attempts,
  initialAlumnoId = null,
  initialBloqueTitulo = null,
  initialEvaluacionId = null,
}: ResultsInteractiveChartProps) {
  const [chartMode, setChartMode] = useState<ChartMode>("evolucion");
  const [metric, setMetric] = useState<ChartMetric>("nota");
  const [groupLevel, setGroupLevel] = useState<GroupLevel>("bloque");
  const [distGroupBy, setDistGroupBy] = useState<"alumno" | "test">("alumno");

  const [selectedAlumnoId, setSelectedAlumnoId] = useState<string>(
    initialAlumnoId ?? "todos",
  );
  const [hiddenStudentIds, setHiddenStudentIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [selectedBloque, setSelectedBloque] = useState<string>(
    initialBloqueTitulo ?? "todos",
  );
  const [selectedTema, setSelectedTema] = useState<string>("todos");
  const [selectedTestId, setSelectedTestId] = useState<string>(
    initialEvaluacionId ?? "todos",
  );
  const [selectedTipo, setSelectedTipo] = useState<string>("todos");
  const [period, setPeriod] = useState<PeriodFilter>("todo");
  const [referenceNowMs] = useState<number>(() => Date.now());

  const [hoveredAttempt, setHoveredAttempt] =
    useState<SerializedAnalyticsAttemptPoint | null>(null);
  const [hoveredBarKey, setHoveredBarKey] = useState<string | null>(null);

  const [selectedReview, setSelectedReview] =
    useState<SerializedCompletedReview | null>(null);
  const [selectedReviewFilter, setSelectedReviewFilter] =
    useState<ReviewFilter>("todas");
  const [loadingReviewId, setLoadingReviewId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Cascading options derived from evaluations
  const bloqueOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of evaluaciones) {
      if (!map.has(ev.bloqueTitulo)) {
        map.set(ev.bloqueTitulo, ev.bloqueOrden);
      }
    }
    return [...map.entries()]
      .sort((a, b) => a[1] - b[1] || esCollator.compare(a[0], b[0]))
      .map(([titulo]) => titulo);
  }, [evaluaciones]);

  const temaOptions = useMemo(() => {
    const map = new Map<string, { orden: number; esRepaso: boolean }>();
    for (const ev of evaluaciones) {
      if (selectedBloque !== "todos" && ev.bloqueTitulo !== selectedBloque) {
        continue;
      }
      if (!ev.temaTitulo) continue;
      if (!map.has(ev.temaTitulo)) {
        map.set(ev.temaTitulo, { orden: ev.temaOrden, esRepaso: ev.esRepaso });
      }
    }
    return [...map.entries()]
      .sort((a, b) => {
        if (a[1].esRepaso !== b[1].esRepaso) return a[1].esRepaso ? 1 : -1;
        if (selectedBloque !== "todos" && a[1].orden !== b[1].orden) {
          return a[1].orden - b[1].orden;
        }
        return esCollator.compare(a[0], b[0]);
      })
      .map(([titulo]) => titulo);
  }, [evaluaciones, selectedBloque]);

  const testOptions = useMemo(() => {
    return evaluaciones
      .filter((ev) => {
        if (selectedBloque !== "todos" && ev.bloqueTitulo !== selectedBloque) {
          return false;
        }
        if (selectedTema !== "todos" && ev.temaTitulo !== selectedTema) {
          return false;
        }
        if (selectedTipo !== "todos" && ev.tipo !== selectedTipo) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (b.intentosCompletados !== a.intentosCompletados) {
          return b.intentosCompletados - a.intentosCompletados;
        }
        return esCollator.compare(a.tituloVisible, b.tituloVisible);
      });
  }, [evaluaciones, selectedBloque, selectedTema, selectedTipo]);

  const studentColorMap = useMemo(() => {
    const map = new Map<string, string>();
    alumnos.forEach((st, idx) => {
      map.set(st.perfilId, SERIES_COLORS[idx % SERIES_COLORS.length]!);
    });
    return map;
  }, [alumnos]);

  const filteredAttempts = useMemo(() => {
    const cutoffMs =
      period === "7d"
        ? referenceNowMs - 7 * 86_400_000
        : period === "30d"
          ? referenceNowMs - 30 * 86_400_000
          : period === "90d"
            ? referenceNowMs - 90 * 86_400_000
            : 0;

    return attempts.filter((att) => {
      if (selectedAlumnoId !== "todos" && att.perfilId !== selectedAlumnoId) {
        return false;
      }
      if (selectedAlumnoId === "todos" && hiddenStudentIds.has(att.perfilId)) {
        return false;
      }
      if (selectedBloque !== "todos" && att.bloqueTitulo !== selectedBloque) {
        return false;
      }
      if (selectedTema !== "todos" && att.temaTitulo !== selectedTema) {
        return false;
      }
      if (selectedTestId !== "todos" && att.evaluacionId !== selectedTestId) {
        return false;
      }
      if (selectedTipo !== "todos" && att.evaluacionTipo !== selectedTipo) {
        return false;
      }
      if (cutoffMs > 0) {
        const ms = new Date(att.fechaEn).getTime();
        if (ms < cutoffMs) return false;
      }
      return true;
    });
  }, [
    attempts,
    hiddenStudentIds,
    period,
    referenceNowMs,
    selectedAlumnoId,
    selectedBloque,
    selectedTema,
    selectedTestId,
    selectedTipo,
  ]);

  const filteredSummary = useMemo(() => {
    if (filteredAttempts.length === 0) {
      return {
        intentos: 0,
        alumnos: 0,
        notaMedia: null as number | null,
        notaMax: null as number | null,
        notaMin: null as number | null,
        aciertos: 0,
        fallos: 0,
        blancas: 0,
        tasaAcierto: null as number | null,
      };
    }

    const students = new Set<string>();
    let scoreSum = 0;
    let notaMax = -Infinity;
    let notaMin = Infinity;
    let aciertos = 0;
    let fallos = 0;
    let blancas = 0;

    for (const att of filteredAttempts) {
      students.add(att.perfilId);
      scoreSum += att.notaSobre10;
      if (att.notaSobre10 > notaMax) notaMax = att.notaSobre10;
      if (att.notaSobre10 < notaMin) notaMin = att.notaSobre10;
      aciertos += att.aciertos;
      fallos += att.fallos;
      blancas += att.blancas;
    }

    const slots = aciertos + fallos + blancas;
    return {
      intentos: filteredAttempts.length,
      alumnos: students.size,
      notaMedia: roundTwo(scoreSum / filteredAttempts.length),
      notaMax: roundTwo(notaMax),
      notaMin: roundTwo(notaMin),
      aciertos,
      fallos,
      blancas,
      tasaAcierto: slots > 0 ? roundTwo((aciertos / slots) * 100) : null,
    };
  }, [filteredAttempts]);

  // Series for Evolution chart (grouped by student)
  const evolutionSeries = useMemo(() => {
    const byStudent = new Map<
      string,
      {
        perfilId: string;
        nombre: string;
        color: string;
        points: Array<{
          attempt: SerializedAnalyticsAttemptPoint;
          globalIndex: number;
          value: number;
        }>;
      }
    >();

    filteredAttempts.forEach((att, idx) => {
      const value =
        metric === "nota" ? att.notaSobre10 : att.porcentajeAciertos;
      const existing = byStudent.get(att.perfilId);
      if (!existing) {
        byStudent.set(att.perfilId, {
          perfilId: att.perfilId,
          nombre: att.alumnoNombre,
          color: studentColorMap.get(att.perfilId) ?? SERIES_COLORS[0],
          points: [{ attempt: att, globalIndex: idx, value }],
        });
      } else {
        existing.points.push({ attempt: att, globalIndex: idx, value });
      }
    });

    return [...byStudent.values()];
  }, [filteredAttempts, metric, studentColorMap]);

  // Student comparison bars
  const studentBars = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        label: string;
        sublabel: string;
        color: string;
        intentos: number;
        scoreSum: number;
        bestScore: number;
        aciertos: number;
        fallos: number;
        blancas: number;
      }
    >();

    for (const att of filteredAttempts) {
      const existing = map.get(att.perfilId);
      if (!existing) {
        map.set(att.perfilId, {
          key: att.perfilId,
          label: att.alumnoNombre,
          sublabel: att.alumnoEmail,
          color: studentColorMap.get(att.perfilId) ?? SERIES_COLORS[0],
          intentos: 1,
          scoreSum: att.notaSobre10,
          bestScore: att.notaSobre10,
          aciertos: att.aciertos,
          fallos: att.fallos,
          blancas: att.blancas,
        });
      } else {
        existing.intentos += 1;
        existing.scoreSum += att.notaSobre10;
        if (att.notaSobre10 > existing.bestScore) {
          existing.bestScore = att.notaSobre10;
        }
        existing.aciertos += att.aciertos;
        existing.fallos += att.fallos;
        existing.blancas += att.blancas;
      }
    }

    return [...map.values()]
      .map((item) => {
        const slots = item.aciertos + item.fallos + item.blancas;
        const notaMedia = roundTwo(item.scoreSum / item.intentos);
        const tasaAcierto =
          slots > 0 ? roundTwo((item.aciertos / slots) * 100) : 0;
        return {
          ...item,
          notaMedia,
          tasaAcierto,
          value: metric === "nota" ? notaMedia : tasaAcierto,
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [filteredAttempts, metric, studentColorMap]);

  // Category / Tema / Test comparison bars
  const groupedBars = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        label: string;
        sublabel: string;
        intentos: number;
        alumnosSet: Set<string>;
        scoreSum: number;
        aciertos: number;
        fallos: number;
        blancas: number;
      }
    >();

    for (const att of filteredAttempts) {
      const key =
        groupLevel === "bloque"
          ? att.bloqueTitulo
          : groupLevel === "tema"
            ? `${att.bloqueTitulo}::${att.temaTitulo}`
            : att.evaluacionId;
      const label =
        groupLevel === "bloque"
          ? att.bloqueTitulo
          : groupLevel === "tema"
            ? att.temaTitulo
            : att.evaluacionTitulo;
      const sublabel =
        groupLevel === "bloque"
          ? "Categoría"
          : groupLevel === "tema"
            ? att.bloqueTitulo
            : `${att.bloqueTitulo} · ${att.temaTitulo}`;

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          label,
          sublabel,
          intentos: 1,
          alumnosSet: new Set([att.perfilId]),
          scoreSum: att.notaSobre10,
          aciertos: att.aciertos,
          fallos: att.fallos,
          blancas: att.blancas,
        });
      } else {
        existing.intentos += 1;
        existing.alumnosSet.add(att.perfilId);
        existing.scoreSum += att.notaSobre10;
        existing.aciertos += att.aciertos;
        existing.fallos += att.fallos;
        existing.blancas += att.blancas;
      }
    }

    return [...map.values()]
      .map((item) => {
        const slots = item.aciertos + item.fallos + item.blancas;
        const notaMedia = roundTwo(item.scoreSum / item.intentos);
        const tasaAcierto =
          slots > 0 ? roundTwo((item.aciertos / slots) * 100) : 0;
        return {
          key: item.key,
          label: item.label,
          sublabel: item.sublabel,
          intentos: item.intentos,
          alumnos: item.alumnosSet.size,
          notaMedia,
          tasaAcierto,
          aciertos: item.aciertos,
          fallos: item.fallos,
          blancas: item.blancas,
          value: metric === "nota" ? notaMedia : tasaAcierto,
        };
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, 16);
  }, [filteredAttempts, groupLevel, metric]);

  // Stacked distribution rows (Aciertos / Fallos / Blancas %)
  const stackedRows = useMemo(() => {
    const source =
      distGroupBy === "alumno"
        ? studentBars.map((s) => ({
            key: s.key,
            label: s.label,
            intentos: s.intentos,
            aciertos: s.aciertos,
            fallos: s.fallos,
            blancas: s.blancas,
          }))
        : (() => {
            const byTest = new Map<
              string,
              {
                key: string;
                label: string;
                intentos: number;
                aciertos: number;
                fallos: number;
                blancas: number;
              }
            >();
            for (const att of filteredAttempts) {
              const ex = byTest.get(att.evaluacionId);
              if (!ex) {
                byTest.set(att.evaluacionId, {
                  key: att.evaluacionId,
                  label: att.evaluacionTitulo,
                  intentos: 1,
                  aciertos: att.aciertos,
                  fallos: att.fallos,
                  blancas: att.blancas,
                });
              } else {
                ex.intentos += 1;
                ex.aciertos += att.aciertos;
                ex.fallos += att.fallos;
                ex.blancas += att.blancas;
              }
            }
            return [...byTest.values()]
              .sort((a, b) => b.fallos - a.fallos)
              .slice(0, 15);
          })();

    return source.map((row) => {
      const total = Math.max(1, row.aciertos + row.fallos + row.blancas);
      return {
        ...row,
        aciertosPct: roundTwo((row.aciertos / total) * 100),
        fallosPct: roundTwo((row.fallos / total) * 100),
        blancasPct: roundTwo((row.blancas / total) * 100),
      };
    });
  }, [distGroupBy, filteredAttempts, studentBars]);

  const handleOpenAttemptReview = useCallback(
    async (sesionId: string, filter: ReviewFilter) => {
      setLoadingReviewId(sesionId);
      setReviewError(null);
      try {
        const res = await fetch(
          `/api/aula/intentos/${encodeURIComponent(sesionId)}`,
        );
        if (!res.ok) {
          setReviewError("No se pudo cargar la revisión del examen.");
          return;
        }
        const data = (await res.json()) as {
          revision: SerializedCompletedReview;
        };
        setSelectedReviewFilter(filter);
        setSelectedReview(data.revision);
      } catch {
        setReviewError("Error de conexión al abrir el examen.");
      } finally {
        setLoadingReviewId(null);
      }
    },
    [],
  );

  const hasActiveFilters =
    selectedAlumnoId !== "todos" ||
    hiddenStudentIds.size > 0 ||
    selectedBloque !== "todos" ||
    selectedTema !== "todos" ||
    selectedTestId !== "todos" ||
    selectedTipo !== "todos" ||
    period !== "todo";

  function clearFilters() {
    setSelectedAlumnoId("todos");
    setHiddenStudentIds(new Set());
    setSelectedBloque("todos");
    setSelectedTema("todos");
    setSelectedTestId("todos");
    setSelectedTipo("todos");
    setPeriod("todo");
  }

  function toggleStudentSeries(perfilId: string) {
    setHiddenStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(perfilId)) {
        next.delete(perfilId);
      } else {
        next.add(perfilId);
      }
      return next;
    });
  }

  const activeStudentsInDataset = useMemo(() => {
    const map = new Map<string, string>();
    for (const att of attempts) {
      if (!map.has(att.perfilId)) {
        map.set(att.perfilId, att.alumnoNombre);
      }
    }
    return [...map.entries()].map(([perfilId, nombre]) => ({
      perfilId,
      nombre,
      color: studentColorMap.get(perfilId) ?? SERIES_COLORS[0],
    }));
  }, [attempts, studentColorMap]);

  if (selectedReview) {
    return (
      <AttemptReviewPanel
        key={`${selectedReview.sesionId}-${selectedReviewFilter}`}
        review={selectedReview}
        initialFilter={selectedReviewFilter}
        showStudentBanner={true}
        onBackToHistory={() => setSelectedReview(null)}
        backToHistoryLabel="Volver a la gráfica interactiva"
      />
    );
  }

  const maxY = metric === "nota" ? 10 : 100;
  const yTicks = metric === "nota" ? [0, 2.5, 5, 7.5, 10] : [0, 25, 50, 75, 100];

  // SVG dimensions for evolution chart
  const svgW = 860;
  const svgH = 320;
  const padL = 52;
  const padR = 24;
  const padT = 24;
  const padB = 46;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const xPos = (index: number, total: number) => {
    if (total <= 1) return padL + plotW / 2;
    return padL + (index / (total - 1)) * plotW;
  };
  const yPos = (value: number) =>
    padT + plotH - (Math.max(0, Math.min(maxY, value)) / maxY) * plotH;

  const avgReferenceValue =
    metric === "nota"
      ? filteredSummary.notaMedia
      : filteredSummary.tasaAcierto;

  return (
    <div className="space-y-6">
      {/* Panel de filtros dinámicos */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Filtros dinámicos de análisis
            </h2>
            <p className="text-xs text-slate-500">
              Combina alumno, categoría, tema, test concreto, tipo y periodo; la
              gráfica y los indicadores se actualizan al instante.
            </p>
          </div>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Limpiar filtros
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="chart-filter-alumno"
              className="block text-[11px] font-semibold text-slate-600"
            >
              Alumno
            </label>
            <select
              id="chart-filter-alumno"
              value={selectedAlumnoId}
              onChange={(e) => {
                setSelectedAlumnoId(e.target.value);
                setHiddenStudentIds(new Set());
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="todos">Todos los alumnos ({alumnos.length})</option>
              {alumnos.map((st) => (
                <option key={st.perfilId} value={st.perfilId}>
                  {st.nombre} ({st.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="chart-filter-bloque"
              className="block text-[11px] font-semibold text-slate-600"
            >
              Categoría (Bloque)
            </label>
            <select
              id="chart-filter-bloque"
              value={selectedBloque}
              onChange={(e) => {
                setSelectedBloque(e.target.value);
                setSelectedTema("todos");
                setSelectedTestId("todos");
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="todos">Todas las categorías</option>
              {bloqueOptions.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="chart-filter-tema"
              className="block text-[11px] font-semibold text-slate-600"
            >
              Tema / Repaso
            </label>
            <select
              id="chart-filter-tema"
              value={selectedTema}
              onChange={(e) => {
                setSelectedTema(e.target.value);
                setSelectedTestId("todos");
              }}
              disabled={temaOptions.length === 0}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 disabled:bg-slate-50 disabled:text-slate-400"
            >
              <option value="todos">Todos los temas y repasos</option>
              {temaOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="chart-filter-test"
              className="block text-[11px] font-semibold text-slate-600"
            >
              Test concreto
            </label>
            <select
              id="chart-filter-test"
              value={selectedTestId}
              onChange={(e) => setSelectedTestId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="todos">
                Todos los tests ({testOptions.length})
              </option>
              {testOptions.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.tituloVisible}
                  {ev.intentosCompletados > 0
                    ? ` (${ev.intentosCompletados} int.)`
                    : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="chart-filter-tipo"
              className="block text-[11px] font-semibold text-slate-600"
            >
              Tipo de evaluación
            </label>
            <select
              id="chart-filter-tipo"
              value={selectedTipo}
              onChange={(e) => {
                setSelectedTipo(e.target.value);
                setSelectedTestId("todos");
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="todos">Todos los tipos</option>
              <option value="test_apartado">Test de Apartado</option>
              <option value="test_tema">Test de Tema Completo</option>
              <option value="test_repaso">Test de Repaso</option>
              <option value="test_general">Simulacro General</option>
              <option value="caso_practico">Caso Práctico</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="chart-filter-periodo"
              className="block text-[11px] font-semibold text-slate-600"
            >
              Periodo temporal
            </label>
            <select
              id="chart-filter-periodo"
              value={period}
              onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="todo">Todo el historial</option>
              <option value="7d">Últimos 7 días</option>
              <option value="30d">Últimos 30 días</option>
              <option value="90d">Últimos 90 días</option>
            </select>
          </div>
        </div>

        {/* Chips interactivos de alumnos cuando está seleccionado "Todos los alumnos" */}
        {selectedAlumnoId === "todos" && activeStudentsInDataset.length > 1 ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <span className="text-[11px] font-semibold text-slate-500">
              Mostrar alumnos en la gráfica:
            </span>
            {activeStudentsInDataset.map((st) => {
              const visible = !hiddenStudentIds.has(st.perfilId);
              return (
                <button
                  key={st.perfilId}
                  type="button"
                  aria-pressed={visible}
                  onClick={() => toggleStudentSeries(st.perfilId)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    visible
                      ? "border-slate-300 bg-white text-slate-800 shadow-2xs"
                      : "border-slate-200 bg-slate-100 text-slate-400 line-through"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{
                      backgroundColor: visible ? st.color : "#cbd5e1",
                    }}
                  />
                  {st.nombre}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Resumen dinámico del conjunto filtrado */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">
            Intentos en filtro
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {filteredSummary.intentos}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">
            Alumnos incluidos
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {filteredSummary.alumnos}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">Nota media</p>
          <p className="mt-1 text-xl font-bold text-iudex-primary">
            {filteredSummary.notaMedia !== null
              ? `${filteredSummary.notaMedia.toFixed(2)} / 10`
              : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">
            Rango (Mín / Máx)
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {filteredSummary.notaMin !== null &&
            filteredSummary.notaMax !== null
              ? `${filteredSummary.notaMin.toFixed(1)} – ${filteredSummary.notaMax.toFixed(1)}`
              : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">
            Tasa de acierto
          </p>
          <p className="mt-1 text-xl font-bold text-emerald-700">
            {filteredSummary.tasaAcierto !== null
              ? `${filteredSummary.tasaAcierto.toFixed(1)}%`
              : "—"}
          </p>
          <p className="text-[10px] text-slate-500">
            {filteredSummary.aciertos} A · {filteredSummary.fallos} F ·{" "}
            {filteredSummary.blancas} B
          </p>
        </div>
      </section>

      {/* Tarjeta principal de la gráfica interactiva */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "evolucion", label: "Evolución temporal" },
                { id: "alumnos", label: "Por alumno" },
                { id: "agrupacion", label: "Por categoría / tema / test" },
                { id: "distribucion", label: "Aciertos vs Fallos" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={chartMode === m.id}
                onClick={() => {
                  setChartMode(m.id);
                  setHoveredAttempt(null);
                  setHoveredBarKey(null);
                }}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  chartMode === m.id
                    ? "bg-iudex-primary text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {chartMode === "agrupacion" ? (
              <select
                aria-label="Agrupar barras por"
                value={groupLevel}
                onChange={(e) => setGroupLevel(e.target.value as GroupLevel)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="bloque">Agrupar por Categoría</option>
                <option value="tema">Agrupar por Tema / Repaso</option>
                <option value="test">Agrupar por Test</option>
              </select>
            ) : null}

            {chartMode === "distribucion" ? (
              <select
                aria-label="Agrupar distribución por"
                value={distGroupBy}
                onChange={(e) =>
                  setDistGroupBy(e.target.value as "alumno" | "test")
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="alumno">Ver por Alumno</option>
                <option value="test">Ver por Test</option>
              </select>
            ) : (
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  aria-pressed={metric === "nota"}
                  onClick={() => setMetric("nota")}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                    metric === "nota"
                      ? "bg-white text-iudex-primary shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Nota / 10
                </button>
                <button
                  type="button"
                  aria-pressed={metric === "acierto"}
                  onClick={() => setMetric("acierto")}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                    metric === "acierto"
                      ? "bg-white text-iudex-primary shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  % Acierto
                </button>
              </div>
            )}
          </div>
        </div>

        {filteredAttempts.length === 0 ? (
          <div className="py-14 text-center">
            <p className="text-sm font-semibold text-slate-700">
              No hay intentos completados que coincidan con los filtros actuales.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Prueba a ampliar el periodo, cambiar de alumno o limpiar los
              filtros.
            </p>
          </div>
        ) : (
          <div className="mt-5">
            {/* MODO 1: EVOLUCIÓN TEMPORAL */}
            {chartMode === "evolucion" ? (
              <div className="space-y-4">
                <div className="relative overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    role="img"
                    aria-label="Gráfica interactiva de evolución temporal de resultados"
                    className="h-auto w-full min-w-[600px]"
                  >
                    {/* Grid horizontal */}
                    {yTicks.map((tick) => {
                      const y = yPos(tick);
                      const isPassLine = metric === "nota" && tick === 5;
                      return (
                        <g key={tick}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={svgW - padR}
                            y2={y}
                            className={
                              isPassLine
                                ? "stroke-emerald-500 dark:stroke-emerald-400"
                                : "stroke-slate-200 dark:stroke-slate-700"
                            }
                            strokeWidth={isPassLine ? 1.4 : 1}
                            strokeDasharray={isPassLine ? "5 4" : undefined}
                          />
                          <text
                            x={padL - 10}
                            y={y + 4}
                            textAnchor="end"
                            className="fill-slate-500 text-[11px] font-medium dark:fill-slate-400"
                          >
                            {metric === "nota" ? tick.toFixed(1) : `${tick}%`}
                          </text>
                        </g>
                      );
                    })}

                    {/* Línea de media del conjunto filtrado */}
                    {avgReferenceValue !== null ? (
                      <g>
                        <line
                          x1={padL}
                          y1={yPos(avgReferenceValue)}
                          x2={svgW - padR}
                          y2={yPos(avgReferenceValue)}
                          stroke="#C5A059"
                          strokeWidth={1.6}
                          strokeDasharray="6 4"
                        />
                        <text
                          x={svgW - padR}
                          y={yPos(avgReferenceValue) - 6}
                          textAnchor="end"
                          className="fill-amber-700 text-[10px] font-bold dark:fill-amber-400"
                        >
                          Media:{" "}
                          {metric === "nota"
                            ? `${avgReferenceValue.toFixed(2)}`
                            : `${avgReferenceValue.toFixed(1)}%`}
                        </text>
                      </g>
                    ) : null}

                    {/* Eje X */}
                    <line
                      x1={padL}
                      y1={padT + plotH}
                      x2={svgW - padR}
                      y2={padT + plotH}
                      className="stroke-slate-300 dark:stroke-slate-600"
                      strokeWidth={1.2}
                    />
                    {filteredAttempts.map((att, idx) => {
                      const step = Math.max(
                        1,
                        Math.ceil(filteredAttempts.length / 10),
                      );
                      if (
                        idx % step !== 0 &&
                        idx !== filteredAttempts.length - 1
                      ) {
                        return null;
                      }
                      const x = xPos(idx, filteredAttempts.length);
                      return (
                        <text
                          key={`x-${att.sesionId}`}
                          x={x}
                          y={svgH - 16}
                          textAnchor="middle"
                          className="fill-slate-500 text-[10px] dark:fill-slate-400"
                        >
                          {formatShortDate(att.fechaEn)}
                        </text>
                      );
                    })}

                    {/* Series por alumno */}
                    {evolutionSeries.map((series) => {
                      const coords = series.points.map((pt) => ({
                        ...pt,
                        cx: xPos(pt.globalIndex, filteredAttempts.length),
                        cy: yPos(pt.value),
                      }));
                      const polyPoints = coords
                        .map((c) => `${c.cx},${c.cy}`)
                        .join(" ");

                      return (
                        <g key={series.perfilId}>
                          {coords.length > 1 ? (
                            <polyline
                              fill="none"
                              stroke={series.color}
                              strokeWidth={2.5}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={polyPoints}
                            />
                          ) : null}
                          {coords.map((pt) => {
                            const isHovered =
                              hoveredAttempt?.sesionId === pt.attempt.sesionId;
                            return (
                              <g
                                key={pt.attempt.sesionId}
                                tabIndex={0}
                                role="button"
                                aria-label={`${pt.attempt.alumnoNombre}, ${pt.attempt.evaluacionTitulo}, ${pt.attempt.notaSobre10.toFixed(2)} sobre 10`}
                                className="cursor-pointer focus:outline-none"
                                onMouseEnter={() =>
                                  setHoveredAttempt(pt.attempt)
                                }
                                onMouseLeave={() => setHoveredAttempt(null)}
                                onFocus={() => setHoveredAttempt(pt.attempt)}
                                onBlur={() => setHoveredAttempt(null)}
                                onClick={() =>
                                  void handleOpenAttemptReview(
                                    pt.attempt.sesionId,
                                    "todas",
                                  )
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    void handleOpenAttemptReview(
                                      pt.attempt.sesionId,
                                      "todas",
                                    );
                                  }
                                }}
                              >
                                {isHovered ? (
                                  <circle
                                    cx={pt.cx}
                                    cy={pt.cy}
                                    r={11}
                                    fill={series.color}
                                    fillOpacity={0.18}
                                  />
                                ) : null}
                                <circle
                                  cx={pt.cx}
                                  cy={pt.cy}
                                  r={isHovered ? 6.5 : 5}
                                  fill={series.color}
                                  className="stroke-white dark:stroke-slate-900"
                                  strokeWidth={2}
                                />
                              </g>
                            );
                          })}
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Detalle interactivo al pasar el ratón o enfocar un punto */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                  {hoveredAttempt ? (
                    <>
                      <div className="space-y-0.5">
                        <p className="font-bold text-slate-900">
                          {hoveredAttempt.alumnoNombre} ·{" "}
                          <span className="text-iudex-primary">
                            {hoveredAttempt.evaluacionTitulo}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {hoveredAttempt.bloqueTitulo} ·{" "}
                          {hoveredAttempt.temaTitulo} ·{" "}
                          {formatFullDateTime(hoveredAttempt.fechaEn)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="rounded-lg bg-iudex-primary px-2.5 py-1 font-bold text-white">
                          {hoveredAttempt.notaSobre10.toFixed(2)} / 10
                        </span>
                        <span className="font-semibold text-emerald-700">
                          {hoveredAttempt.aciertos} A
                        </span>
                        <span className="font-semibold text-red-700">
                          {hoveredAttempt.fallos} F
                        </span>
                        <span className="text-slate-500">
                          {hoveredAttempt.blancas} B (
                          {hoveredAttempt.porcentajeAciertos.toFixed(1)}%)
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-slate-500">
                      Pasa el ratón por cualquier punto de la gráfica para ver
                      el detalle, o <strong>haz clic en un punto</strong> para
                      abrir el examen corregido.
                    </p>
                  )}
                </div>
              </div>
            ) : null}

            {/* MODO 2: COMPARATIVA POR ALUMNO */}
            {chartMode === "alumnos" ? (
              <div className="space-y-3">
                {studentBars.map((bar) => {
                  const pctWidth = Math.max(
                    3,
                    Math.min(100, (bar.value / maxY) * 100),
                  );
                  const isHovered = hoveredBarKey === bar.key;
                  return (
                    <button
                      key={bar.key}
                      type="button"
                      onMouseEnter={() => setHoveredBarKey(bar.key)}
                      onMouseLeave={() => setHoveredBarKey(null)}
                      onClick={() => {
                        setSelectedAlumnoId(bar.key);
                        setChartMode("evolucion");
                      }}
                      className={`block w-full cursor-pointer rounded-xl border p-3.5 text-left transition ${
                        isHovered
                          ? "border-iudex-primary/40 bg-iudex-primary/5"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-bold text-slate-900">
                            {bar.label}
                          </span>
                          <span className="ml-2 text-[11px] text-slate-500">
                            {bar.intentos}{" "}
                            {bar.intentos === 1 ? "intento" : "intentos"} · Máx{" "}
                            {bar.bestScore.toFixed(2)}/10
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-[11px] text-slate-500">
                            <strong className="text-emerald-700">
                              {bar.aciertos} A
                            </strong>{" "}
                            ·{" "}
                            <strong className="text-red-700">
                              {bar.fallos} F
                            </strong>{" "}
                            · {bar.blancas} B
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-iudex-primary">
                            {metric === "nota"
                              ? `${bar.notaMedia.toFixed(2)} / 10`
                              : `${bar.tasaAcierto.toFixed(1)}%`}
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pctWidth}%`,
                            backgroundColor: bar.color,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
                <p className="text-[11px] text-slate-500">
                  Haz clic en cualquier barra de alumno para filtrar y ver su
                  evolución temporal detallada.
                </p>
              </div>
            ) : null}

            {/* MODO 3: COMPARATIVA POR CATEGORÍA / TEMA / TEST */}
            {chartMode === "agrupacion" ? (
              <div className="space-y-3">
                {groupedBars.map((bar, idx) => {
                  const pctWidth = Math.max(
                    3,
                    Math.min(100, (bar.value / maxY) * 100),
                  );
                  const color = SERIES_COLORS[idx % SERIES_COLORS.length]!;
                  const isHovered = hoveredBarKey === bar.key;

                  return (
                    <button
                      key={bar.key}
                      type="button"
                      onMouseEnter={() => setHoveredBarKey(bar.key)}
                      onMouseLeave={() => setHoveredBarKey(null)}
                      onClick={() => {
                        if (groupLevel === "bloque") {
                          setSelectedBloque(bar.label);
                          setSelectedTema("todos");
                          setSelectedTestId("todos");
                          setGroupLevel("tema");
                        } else if (groupLevel === "tema") {
                          setSelectedTema(bar.label);
                          setSelectedTestId("todos");
                          setGroupLevel("test");
                        } else {
                          setSelectedTestId(bar.key);
                          setChartMode("evolucion");
                        }
                      }}
                      className={`block w-full cursor-pointer rounded-xl border p-3.5 text-left transition ${
                        isHovered
                          ? "border-iudex-primary/40 bg-iudex-primary/5"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900">
                            {truncateLabel(bar.label, 80)}
                          </span>
                          <span className="ml-2 text-[11px] text-slate-500">
                            {bar.sublabel} · {bar.intentos} int. · {bar.alumnos}{" "}
                            {bar.alumnos === 1 ? "alumno" : "alumnos"}
                          </span>
                        </div>
                        <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-bold text-iudex-primary">
                          {metric === "nota"
                            ? `${bar.notaMedia.toFixed(2)} / 10`
                            : `${bar.tasaAcierto.toFixed(1)}%`}
                        </span>
                      </div>
                      <div className="mt-2 h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pctWidth}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
                <p className="text-[11px] text-slate-500">
                  Haz clic en una barra para profundizar automáticamente
                  (Categoría → Tema → Test → Evolución).
                </p>
              </div>
            ) : null}

            {/* MODO 4: DISTRIBUCIÓN ACIERTOS VS FALLOS VS BLANCAS */}
            {chartMode === "distribucion" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-xs bg-emerald-500" />
                    Aciertos
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-xs bg-red-500" />
                    Fallos
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-xs bg-slate-300" />
                    En blanco
                  </span>
                </div>

                <div className="space-y-3">
                  {stackedRows.map((row) => (
                    <div
                      key={row.key}
                      className="rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900">
                          {truncateLabel(row.label, 76)}
                          <span className="ml-2 font-normal text-slate-500">
                            ({row.intentos} int.)
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-600">
                          <strong className="text-emerald-700">
                            {row.aciertos} ({row.aciertosPct.toFixed(1)}%)
                          </strong>{" "}
                          ·{" "}
                          <strong className="text-red-700">
                            {row.fallos} ({row.fallosPct.toFixed(1)}%)
                          </strong>{" "}
                          · {row.blancas} ({row.blancasPct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="mt-2 flex h-4 w-full overflow-hidden rounded-full bg-slate-100">
                        {row.aciertosPct > 0 ? (
                          <div
                            title={`Aciertos: ${row.aciertos} (${row.aciertosPct.toFixed(1)}%)`}
                            style={{ width: `${row.aciertosPct}%` }}
                            className="bg-emerald-500 transition-all duration-300"
                          />
                        ) : null}
                        {row.fallosPct > 0 ? (
                          <div
                            title={`Fallos: ${row.fallos} (${row.fallosPct.toFixed(1)}%)`}
                            style={{ width: `${row.fallosPct}%` }}
                            className="bg-red-500 transition-all duration-300"
                          />
                        ) : null}
                        {row.blancasPct > 0 ? (
                          <div
                            title={`En blanco: ${row.blancas} (${row.blancasPct.toFixed(1)}%)`}
                            style={{ width: `${row.blancasPct}%` }}
                            className="bg-slate-300 transition-all duration-300"
                          />
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {reviewError ? (
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {reviewError}
        </p>
      ) : null}

      {/* Tabla de intentos incluidos en el filtro */}
      {filteredAttempts.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Intentos incluidos en el filtro ({filteredAttempts.length})
            </h3>
            <p className="text-xs text-slate-500">
              Inspecciona cualquier examen corregido o filtra directamente sus
              preguntas falladas.
            </p>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="filtered-attempts-caption"
            className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <table className="min-w-[780px] w-full border-collapse text-left text-xs">
              <caption id="filtered-attempts-caption" className="sr-only">
                Intentos de alumnos filtrados en la gráfica interactiva
              </caption>
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Alumno
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Test
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Fecha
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
                    Revisión
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...filteredAttempts].reverse().map((att) => {
                  const isLoading = loadingReviewId === att.sesionId;
                  return (
                    <tr key={att.sesionId} className="hover:bg-slate-50/70">
                      <th
                        scope="row"
                        className="px-4 py-3 font-semibold text-slate-900"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedAlumnoId(att.perfilId)}
                          className="cursor-pointer text-left hover:text-iudex-primary hover:underline"
                        >
                          {att.alumnoNombre}
                        </button>
                      </th>
                      <td className="px-3 py-3">
                        <Link
                          href={`/profesor/evaluaciones/${att.evaluacionId}?tab=resultados`}
                          className="font-semibold text-slate-800 hover:text-iudex-primary hover:underline"
                        >
                          {att.evaluacionTitulo}
                        </Link>
                        <span className="block text-[11px] text-slate-500">
                          {att.bloqueTitulo} · {att.temaTitulo}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {formatFullDateTime(att.fechaEn)}
                      </td>
                      <td className="px-3 py-3 font-bold text-iudex-primary">
                        {att.notaSobre10.toFixed(2)} / 10
                      </td>
                      <td className="px-3 py-3">
                        <strong className="text-emerald-700">
                          {att.aciertos}
                        </strong>{" "}
                        / <strong className="text-red-700">{att.fallos}</strong>{" "}
                        / <span className="text-slate-500">{att.blancas}</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() =>
                              void handleOpenAttemptReview(
                                att.sesionId,
                                "todas",
                              )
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
                                void handleOpenAttemptReview(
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
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
