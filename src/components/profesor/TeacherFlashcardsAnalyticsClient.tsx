"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import type { EstadoSesionTarjetas } from "@/lib/flashcards/flashcard-service";

export interface SerializedRoundEvolution {
  numeroRonda: number;
  totalTarjetas: number;
  aciertos: number;
  fallos: number;
  pistasUsadas: number;
  completada: boolean;
}

export interface SerializedTeacherFlashcardSession {
  sesionId: string;
  perfilId: string;
  alumnoNombre: string;
  alumnoEmail: string;
  mazoId: string;
  mazoTitulo: string;
  bloqueId: string | null;
  bloqueTitulo: string;
  bloqueOrden: number;
  temaId: string;
  temaNumero: number | null;
  temaTitulo: string;
  apartadoNumero: number | null;
  apartadoTitulo: string | null;
  estado: EstadoSesionTarjetas;
  totalTarjetasIniciales: number;
  totalRondas: number;
  tarjetasPendientesAlCerrar: number;
  ronda1Aciertos: number;
  ronda1Fallos: number;
  ronda1TasaAcierto: number | null;
  ultimaRondaAciertos: number;
  ultimaRondaFallos: number;
  ultimaRondaTasaAcierto: number | null;
  totalAciertosAcumulados: number;
  totalFallosAcumulados: number;
  totalPistasUsadas: number;
  tasaPistasPorcentaje: number | null;
  evolucionRondas: SerializedRoundEvolution[];
  inicioEn: string;
  finEn: string | null;
}

export interface SerializedTeacherFlashcardDeck {
  id: string;
  slug: string;
  tituloVisible: string;
  bloqueId: string | null;
  bloqueOrden: number;
  bloqueTitulo: string;
  temaId: string;
  temaOrden: number;
  temaNumero: number | null;
  temaTitulo: string;
  estadoVisibilidad: string;
  totalTarjetas: number;
  totalApartados: number;
  apartados: Array<{
    numero: number;
    titulo: string;
    totalTarjetas: number;
  }>;
  sesionesTotales: number;
  sesionesCompletadas100: number;
  sesionesConFallos: number;
  sesionesEnProgreso: number;
  alumnosDistintos: number;
  tasaAciertoRonda1Media: number | null;
  tasaUsoPistasMedia: number | null;
  rondasMedias: number | null;
  ultimaActividadEn: string | null;
}

export interface SerializedTeacherFlashcardsOverview {
  resumenGlobal: {
    totalMazos: number;
    totalTarjetas: number;
    mazosConActividad: number;
    sesionesTotales: number;
    sesionesCompletadas100: number;
    sesionesConFallosSinRepetir: number;
    sesionesEnProgreso: number;
    alumnosConActividad: number;
    tasaAciertoRonda1Porcentaje: number | null;
    tasaAciertoFinalPorcentaje: number | null;
    tasaUsoPistasPorcentaje: number | null;
    rondasMediasPorSesion: number | null;
    totalRespuestas: number;
    totalPistasUsadas: number;
  };
  alumnos: Array<{ perfilId: string; nombre: string; email: string }>;
  mazos: SerializedTeacherFlashcardDeck[];
  sesiones: SerializedTeacherFlashcardSession[];
}

interface SessionDetailResponse {
  sesion: SerializedTeacherFlashcardSession;
  tarjetasDetalle: Array<{
    tarjetaId: string;
    orden: number;
    apartadoNumero: number;
    apartadoTitulo: string;
    subapartadoRuta: string | null;
    pregunta: string;
    respuesta: string;
    pista: string;
    falladaAlgunaVez: boolean;
    usoPistaAlgunaVez: boolean;
    dominadaAlFinal: boolean;
    historialPorRonda: Array<{
      numeroRonda: number;
      acertada: boolean;
      pistaUsada: boolean;
      respondidoEn: string;
    }>;
  }>;
}

type SortKey =
  | "fecha"
  | "alumno"
  | "tema"
  | "rondas"
  | "r1"
  | "pistas"
  | "estado";

const esCollator = new Intl.Collator("es", {
  numeric: true,
  sensitivity: "base",
});

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function statusPill(estado: EstadoSesionTarjetas, pendientes: number) {
  if (estado === "completada_100") {
    return {
      label: "100 % completada",
      cls: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200",
    };
  }
  if (estado === "finalizada_con_fallos") {
    return {
      label: `Abandonada (${pendientes} ${pendientes === 1 ? "fallo" : "fallos"})`,
      cls: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200",
    };
  }
  return {
    label: "En curso",
    cls: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-200",
  };
}

export function TeacherFlashcardsAnalyticsClient({
  overview,
}: {
  overview: SerializedTeacherFlashcardsOverview;
}) {
  const [subTab, setSubTab] = useState<"sesiones" | "temas" | "grafica">(
    "sesiones",
  );
  const [selectedAlumno, setSelectedAlumno] = useState<string>("all");
  const [selectedBloque, setSelectedBloque] = useState<string>("all");
  const [selectedEstado, setSelectedEstado] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("fecha");
  const [sortDir, setSortDir] = useState<"ascending" | "descending">(
    "descending",
  );

  // Drill-down detail state
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [sessionDetail, setSessionDetail] =
    useState<SessionDetailResponse | null>(null);
  const [detailFilter, setDetailFilter] = useState<
    "todas" | "falladas" | "pistas"
  >("todas");

  const bloqueOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of overview.mazos) {
      if (!map.has(m.bloqueTitulo)) map.set(m.bloqueTitulo, m.bloqueOrden);
    }
    return [...map.entries()]
      .sort((a, b) => a[1] - b[1])
      .map(([title]) => title);
  }, [overview.mazos]);

  const handleSort = useCallback(
    (key: SortKey) => {
      if (sortKey === key) {
        setSortDir((prev) =>
          prev === "ascending" ? "descending" : "ascending",
        );
      } else {
        setSortKey(key);
        setSortDir(key === "fecha" || key === "r1" ? "descending" : "ascending");
      }
    },
    [sortKey],
  );

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = overview.sesiones.filter((s) => {
      if (selectedAlumno !== "all" && s.perfilId !== selectedAlumno) return false;
      if (selectedBloque !== "all" && s.bloqueTitulo !== selectedBloque)
        return false;
      if (selectedEstado !== "all" && s.estado !== selectedEstado) return false;
      if (q) {
        const hay =
          `${s.alumnoNombre} ${s.alumnoEmail} ${s.temaTitulo} ${s.mazoTitulo} ${s.apartadoTitulo ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const factor = sortDir === "ascending" ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case "alumno":
          return factor * esCollator.compare(a.alumnoNombre, b.alumnoNombre);
        case "tema":
          return factor * esCollator.compare(a.mazoTitulo, b.mazoTitulo);
        case "rondas":
          return factor * (a.totalRondas - b.totalRondas);
        case "r1":
          return factor * ((a.ronda1TasaAcierto ?? -1) - (b.ronda1TasaAcierto ?? -1));
        case "pistas":
          return factor * (a.totalPistasUsadas - b.totalPistasUsadas);
        case "estado":
          return factor * esCollator.compare(a.estado, b.estado);
        case "fecha":
        default:
          return (
            factor *
            (new Date(a.inicioEn).getTime() - new Date(b.inicioEn).getTime())
          );
      }
    });
  }, [
    overview.sesiones,
    search,
    selectedAlumno,
    selectedBloque,
    selectedEstado,
    sortDir,
    sortKey,
  ]);

  const filteredDecksByBloque = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = overview.mazos.filter((m) => {
      if (selectedBloque !== "all" && m.bloqueTitulo !== selectedBloque)
        return false;
      if (q) {
        const hay = `${m.bloqueTitulo} ${m.temaTitulo} ${m.tituloVisible}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const groups = new Map<
      string,
      { bloqueTitulo: string; orden: number; mazos: SerializedTeacherFlashcardDeck[] }
    >();
    for (const m of filtered) {
      const cur = groups.get(m.bloqueTitulo);
      if (cur) cur.mazos.push(m);
      else {
        groups.set(m.bloqueTitulo, {
          bloqueTitulo: m.bloqueTitulo,
          orden: m.bloqueOrden,
          mazos: [m],
        });
      }
    }
    return [...groups.values()].sort((a, b) => a.orden - b.orden);
  }, [overview.mazos, search, selectedBloque]);

  const openSessionDetail = useCallback(async (sesionId: string) => {
    setDetailLoadingId(sesionId);
    setDetailFilter("todas");
    try {
      const res = await fetch(`/api/profesor/tarjetas/sesiones/${sesionId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as SessionDetailResponse;
      setSessionDetail(data);
    } finally {
      setDetailLoadingId(null);
    }
  }, []);

  const chartPoints = useMemo(() => {
    return [...filteredSessions].reverse().slice(-20);
  }, [filteredSessions]);

  const g = overview.resumenGlobal;

  return (
    <div className="space-y-6">
      {/* Global KPIs */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">
            Sesiones
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {g.sesionesTotales}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {g.alumnosConActividad} alumnos activos
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs dark:border-emerald-800/50 dark:bg-emerald-950/30">
          <p className="text-[11px] font-semibold text-emerald-700 uppercase dark:text-emerald-300">
            Completadas 100 %
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-900 dark:text-emerald-100">
            {g.sesionesCompletadas100}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-300">
            {g.sesionesTotales > 0
              ? `${Math.round((g.sesionesCompletadas100 / g.sesionesTotales) * 100)} % del total`
              : "Sin datos"}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-2xs dark:border-rose-800/50 dark:bg-rose-950/30">
          <p className="text-[11px] font-semibold text-rose-700 uppercase dark:text-rose-300">
            Fallos sin repetir
          </p>
          <p className="mt-1 text-2xl font-bold text-rose-900 dark:text-rose-100">
            {g.sesionesConFallosSinRepetir}
          </p>
          <p className="mt-0.5 text-[11px] text-rose-700 dark:text-rose-300">
            {g.sesionesEnProgreso} en curso
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">
            Precisión R1
          </p>
          <p className="mt-1 text-2xl font-bold text-iudex-primary">
            {g.tasaAciertoRonda1Porcentaje !== null
              ? `${g.tasaAciertoRonda1Porcentaje.toFixed(1)} %`
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Final:{" "}
            {g.tasaAciertoFinalPorcentaje !== null
              ? `${g.tasaAciertoFinalPorcentaje.toFixed(1)} %`
              : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs dark:border-amber-800/50 dark:bg-amber-950/30">
          <p className="text-[11px] font-semibold text-amber-800 uppercase dark:text-amber-300">
            Uso de pistas
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-900 dark:text-amber-100">
            {g.tasaUsoPistasPorcentaje !== null
              ? `${g.tasaUsoPistasPorcentaje.toFixed(1)} %`
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-amber-800 dark:text-amber-300">
            {g.totalPistasUsadas} de {g.totalRespuestas} resp.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">
            Rondas medias
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {g.rondasMediasPorSesion !== null
              ? g.rondasMediasPorSesion.toFixed(1)
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {g.totalTarjetas.toLocaleString("es-ES")} tarjetas en{" "}
            {g.totalMazos} temas
          </p>
        </div>
      </section>

      {/* Sub-tabs + Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
        <div
          role="tablist"
          aria-label="Vistas de seguimiento de tarjetas dinámicas"
          className="grid w-full grid-cols-3 rounded-xl border border-slate-200 bg-slate-50 p-1 sm:inline-flex sm:w-auto"
        >
          {[
            { id: "sesiones", label: "Sesiones" },
            { id: "temas", label: "Por tema" },
            { id: "grafica", label: "Evolución" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={subTab === t.id}
              onClick={() =>
                setSubTab(t.id as "sesiones" | "temas" | "grafica")
              }
              className={`min-h-9 cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:min-h-0 sm:px-3.5 ${
                subTab === t.id
                  ? "bg-iudex-primary text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <label className="sr-only" htmlFor="fc-filter-alumno">
            Filtrar por alumno
          </label>
          <select
            id="fc-filter-alumno"
            value={selectedAlumno}
            onChange={(e) => setSelectedAlumno(e.target.value)}
            className="min-h-9 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 sm:min-h-0 sm:w-auto"
          >
            <option value="all">Todos los alumnos</option>
            {overview.alumnos.map((a) => (
              <option key={a.perfilId} value={a.perfilId}>
                {a.nombre}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="fc-filter-bloque">
            Filtrar por bloque
          </label>
          <select
            id="fc-filter-bloque"
            value={selectedBloque}
            onChange={(e) => setSelectedBloque(e.target.value)}
            className="min-h-9 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 sm:min-h-0 sm:w-auto"
          >
            <option value="all">Todos los bloques</option>
            {bloqueOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          {subTab !== "temas" ? (
            <>
              <label className="sr-only" htmlFor="fc-filter-estado">
                Filtrar por estado
              </label>
              <select
                id="fc-filter-estado"
                value={selectedEstado}
                onChange={(e) => setSelectedEstado(e.target.value)}
                className="min-h-9 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 sm:min-h-0 sm:w-auto"
              >
                <option value="all">Todos los estados</option>
                <option value="completada_100">Completada 100 %</option>
                <option value="finalizada_con_fallos">
                  Abandonada con fallos
                </option>
                <option value="en_progreso">En curso</option>
              </select>
            </>
          ) : null}

          <label className="sr-only" htmlFor="fc-search">
            Buscar
          </label>
          <input
            id="fc-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar alumno o tema…"
            className="min-h-9 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 sm:min-h-0 sm:w-48"
          />
        </div>
      </div>

      {/* TAB 1: DYNAMIC SORTABLE SESSIONS TABLE */}
      {subTab === "sesiones" ? (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
          {filteredSessions.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No hay sesiones de tarjetas dinámicas registradas para los filtros
              seleccionados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">
                  Tabla dinámica de sesiones de tarjetas dinámicas por alumno
                </caption>
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase">
                  <tr>
                    {(
                      [
                        { key: "alumno", label: "Alumno" },
                        { key: "tema", label: "Tema / Selección" },
                        { key: "rondas", label: "Evolución por rondas" },
                        { key: "r1", label: "Precisión R1" },
                        { key: "pistas", label: "Pistas" },
                        { key: "estado", label: "Finalización" },
                        { key: "fecha", label: "Fecha" },
                      ] as Array<{ key: SortKey; label: string }>
                    ).map((col) => (
                      <th
                        key={col.key}
                        scope="col"
                        aria-sort={sortKey === col.key ? sortDir : undefined}
                        className="p-0"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          aria-label={`Ordenar por ${col.label}`}
                          className="flex min-h-9 w-full cursor-pointer items-center gap-1.5 px-3 py-2.5 text-left font-semibold text-slate-600 transition hover:text-iudex-primary"
                        >
                          <span>{col.label}</span>
                          {sortKey === col.key ? (
                            <span aria-hidden="true" className="text-iudex-primary">
                              {sortDir === "ascending" ? "↑" : "↓"}
                            </span>
                          ) : null}
                        </button>
                      </th>
                    ))}
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Detalle
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSessions.map((s) => {
                    const pill = statusPill(
                      s.estado,
                      s.tarjetasPendientesAlCerrar,
                    );
                    return (
                      <tr key={s.sesionId} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3">
                          <p className="font-semibold text-slate-900">
                            {s.alumnoNombre}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {s.alumnoEmail}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <Link
                            href={`/profesor/tarjetas/${s.mazoId}`}
                            className="font-semibold text-slate-900 hover:text-iudex-primary hover:underline"
                          >
                            {s.temaTitulo}
                          </Link>
                          <p className="text-[11px] text-slate-500">
                            {s.apartadoNumero !== null
                              ? `Apartado ${s.apartadoNumero}`
                              : "Tema completo"}{" "}
                            · {s.totalTarjetasIniciales} tarjetas
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="mr-1 font-bold text-slate-700">
                              {s.totalRondas}R:
                            </span>
                            {s.evolucionRondas.map((r) => (
                              <span
                                key={r.numeroRonda}
                                className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-700"
                              >
                                R{r.numeroRonda} {r.aciertos}/{r.totalTarjetas}
                                {r.fallos > 0 ? ` (${r.fallos}F)` : " ✓"}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-bold text-slate-900">
                          {s.ronda1TasaAcierto !== null
                            ? `${s.ronda1TasaAcierto.toFixed(1)} %`
                            : "—"}
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-semibold text-amber-800 dark:text-amber-300">
                            {s.totalPistasUsadas}
                          </span>
                          {s.tasaPistasPorcentaje !== null ? (
                            <span className="ml-1 text-[11px] text-slate-400">
                              ({s.tasaPistasPorcentaje.toFixed(0)} %)
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${pill.cls}`}
                          >
                            {pill.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-slate-500">
                          {formatDateTime(s.inicioEn)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void openSessionDetail(s.sesionId)}
                            disabled={detailLoadingId === s.sesionId}
                            className="cursor-pointer rounded-lg border border-iudex-primary/30 bg-iudex-primary/5 px-2.5 py-1 text-[11px] font-semibold text-iudex-primary transition hover:bg-iudex-primary/15"
                          >
                            {detailLoadingId === s.sesionId
                              ? "Cargando…"
                              : "Ver preguntas"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* TAB 2: DECK / TOPIC TREE SUMMARY */}
      {subTab === "temas" ? (
        <div className="space-y-6">
          {filteredDecksByBloque.map((group) => (
            <section
              key={group.bloqueTitulo}
              className="rounded-2xl border border-slate-200 bg-white shadow-2xs"
            >
              <header className="border-b border-slate-200 bg-slate-50 px-5 py-3">
                <h3 className="text-sm font-bold text-slate-900">
                  {group.bloqueTitulo}
                </h3>
              </header>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">
                    Mazos de tarjetas dinámicas de {group.bloqueTitulo}
                  </caption>
                  <thead className="border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th scope="col" className="px-4 py-2.5">
                        Tema
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Banco
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Sesiones
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        100 % / Fallos
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Precisión R1
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Uso pistas
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Rondas medias
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-right">
                        Analítica
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.mazos.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {m.tituloVisible.replace(
                            /^Tarjetas dinámicas\s*-\s*/i,
                            "",
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {m.totalTarjetas} tarj. · {m.totalApartados} ap.
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {m.sesionesTotales}{" "}
                          <span className="font-normal text-slate-400">
                            ({m.alumnosDistintos} al.)
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-emerald-700">
                            {m.sesionesCompletadas100}
                          </span>{" "}
                          /{" "}
                          <span className="font-semibold text-rose-700">
                            {m.sesionesConFallos}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-iudex-primary">
                          {m.tasaAciertoRonda1Media !== null
                            ? `${m.tasaAciertoRonda1Media.toFixed(1)} %`
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-amber-800 dark:text-amber-300">
                          {m.tasaUsoPistasMedia !== null
                            ? `${m.tasaUsoPistasMedia.toFixed(1)} %`
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {m.rondasMedias !== null
                            ? m.rondasMedias.toFixed(1)
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/profesor/tarjetas/${m.id}`}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Resultados
                            </Link>
                            <Link
                              href={`/profesor/tarjetas/${m.id}?tab=hacer`}
                              className="rounded-lg bg-iudex-primary px-2.5 py-1 text-xs font-semibold text-white hover:bg-iudex-primary-hover"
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

              {/* Per-apartado direct links inside each topic (matching Tests layout) */}
              <div className="border-t border-slate-100 bg-slate-50/40 px-4 py-3">
                <div className="space-y-2">
                  {group.mazos.map((m) => (
                    <details
                      key={`${m.id}-aps`}
                      className="rounded-xl border border-slate-200 bg-white"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-iudex-primary">
                        <span>
                          Apartados de{" "}
                          {m.tituloVisible.replace(
                            /^Tarjetas dinámicas\s*-\s*/i,
                            "",
                          )}{" "}
                          ({m.apartados.length})
                        </span>
                        <span className="text-slate-400">▾</span>
                      </summary>
                      <ul className="divide-y divide-slate-100 border-t border-slate-100">
                        {m.apartados.map((ap) => (
                          <li
                            key={ap.numero}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
                          >
                            <span className="font-medium text-slate-800">
                              Apartado {ap.numero}. {ap.titulo}{" "}
                              <span className="text-slate-400">
                                ({ap.totalTarjetas} tarj.)
                              </span>
                            </span>
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/profesor/tarjetas/${m.id}?apartado=${ap.numero}`}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Resultados
                              </Link>
                              <Link
                                href={`/profesor/tarjetas/${m.id}?apartado=${ap.numero}&tab=hacer`}
                                className="rounded-lg bg-iudex-primary px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-iudex-primary-hover"
                              >
                                Hacer
                              </Link>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>
      ) : null}

      {/* TAB 3: INTERACTIVE SVG EVOLUTION CHART */}
      {subTab === "grafica" ? (
        <figure className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <figcaption className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Evolución de precisión (Ronda 1 vs Ronda final) y uso de pistas
              </h3>
              <p className="text-xs text-slate-500">
                Últimas {chartPoints.length} sesiones según los filtros activos.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-iudex-primary" />
                Ronda 1 (%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                Ronda final (%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Pistas (%)
              </span>
            </div>
          </figcaption>

          {chartPoints.length === 0 ? (
            <p className="mt-8 text-center text-sm text-slate-500">
              No hay suficientes sesiones para dibujar la gráfica.
            </p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <svg
                role="img"
                aria-label="Gráfica de evolución de precisión en Ronda 1, Ronda final y porcentaje de pistas"
                viewBox="0 0 760 260"
                className="h-64 w-full min-w-[600px]"
              >
                {[0, 25, 50, 75, 100].map((pct) => {
                  const y = 220 - (pct / 100) * 190;
                  return (
                    <g key={pct}>
                      <line
                        x1="44"
                        y1={y}
                        x2="740"
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity="0.12"
                        strokeDasharray="3 3"
                      />
                      <text
                        x="36"
                        y={y + 4}
                        textAnchor="end"
                        fontSize="10"
                        fill="currentColor"
                        opacity="0.6"
                      >
                        {pct}%
                      </text>
                    </g>
                  );
                })}

                {chartPoints.map((pt, idx) => {
                  const slotW = 680 / Math.max(chartPoints.length, 1);
                  const x = 52 + idx * slotW + slotW / 2;
                  const r1 = pt.ronda1TasaAcierto ?? 0;
                  const rf = pt.ultimaRondaTasaAcierto ?? 0;
                  const hp = pt.tasaPistasPorcentaje ?? 0;
                  const barW = Math.min(14, Math.max(6, slotW * 0.24));
                  const hR1 = (r1 / 100) * 190;
                  const hRf = (rf / 100) * 190;
                  const hHp = (hp / 100) * 190;

                  return (
                    <g key={pt.sesionId}>
                      <rect
                        x={x - barW * 1.5}
                        y={220 - hR1}
                        width={barW}
                        height={hR1}
                        rx="2"
                        fill="#6b1d3e"
                      >
                        <title>
                          {pt.alumnoNombre} · {pt.temaTitulo} — R1: {r1}%
                        </title>
                      </rect>
                      <rect
                        x={x - barW * 0.45}
                        y={220 - hRf}
                        width={barW}
                        height={hRf}
                        rx="2"
                        fill="#059669"
                      >
                        <title>
                          {pt.alumnoNombre} · {pt.temaTitulo} — Final: {rf}% (
                          {pt.totalRondas} rondas)
                        </title>
                      </rect>
                      <rect
                        x={x + barW * 0.6}
                        y={220 - hHp}
                        width={barW}
                        height={hHp}
                        rx="2"
                        fill="#d97706"
                      >
                        <title>
                          {pt.alumnoNombre} · {pt.temaTitulo} — Pistas: {hp}% (
                          {pt.totalPistasUsadas})
                        </title>
                      </rect>
                      <text
                        x={x}
                        y="240"
                        textAnchor="middle"
                        fontSize="9"
                        fill="currentColor"
                        opacity="0.7"
                      >
                        T{pt.temaNumero ?? "?"}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </figure>
      ) : null}

      {/* SESSION DETAIL DRILL-DOWN PANEL */}
      {sessionDetail ? (
        <section
          aria-label="Detalle de sesión de tarjetas dinámicas"
          className="rounded-2xl border-2 border-iudex-primary/30 bg-white p-6 shadow-md"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Auditoría detallada de sesión
              </p>
              <h3 className="mt-0.5 text-lg font-bold text-slate-900">
                {sessionDetail.sesion.alumnoNombre} ·{" "}
                {sessionDetail.sesion.temaTitulo}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {sessionDetail.sesion.apartadoNumero !== null
                  ? `Apartado ${sessionDetail.sesion.apartadoNumero}. ${sessionDetail.sesion.apartadoTitulo ?? ""}`
                  : "Tema completo"}{" "}
                · Iniciada el {formatDateTime(sessionDetail.sesion.inicioEn)}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`inline-flex rounded-full border px-3 py-1 text-xs font-bold ${
                  statusPill(
                    sessionDetail.sesion.estado,
                    sessionDetail.sesion.tarjetasPendientesAlCerrar,
                  ).cls
                }`}
              >
                {
                  statusPill(
                    sessionDetail.sesion.estado,
                    sessionDetail.sesion.tarjetasPendientesAlCerrar,
                  ).label
                }
              </span>
              <button
                type="button"
                onClick={() => setSessionDetail(null)}
                className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cerrar detalle
              </button>
            </div>
          </div>

          {/* Round-by-round strip */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            {sessionDetail.sesion.evolucionRondas.map((r) => (
              <div
                key={r.numeroRonda}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
              >
                <p className="font-bold text-slate-900">
                  Ronda {r.numeroRonda} ({r.totalTarjetas} tarjetas)
                </p>
                <p className="mt-1 text-slate-600">
                  <span className="font-semibold text-emerald-700">
                    ✓ {r.aciertos}
                  </span>{" "}
                  ·{" "}
                  <span className="font-semibold text-rose-700">
                    ✗ {r.fallos}
                  </span>{" "}
                  ·{" "}
                  <span className="font-semibold text-amber-700">
                    Pistas: {r.pistasUsadas}
                  </span>
                </p>
              </div>
            ))}
          </div>

          {/* Question filter pills */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {[
              {
                id: "todas",
                label: `Todas (${sessionDetail.tarjetasDetalle.length})`,
              },
              {
                id: "falladas",
                label: `Con fallos (${sessionDetail.tarjetasDetalle.filter((t) => t.falladaAlgunaVez).length})`,
              },
              {
                id: "pistas",
                label: `Con pista usada (${sessionDetail.tarjetasDetalle.filter((t) => t.usoPistaAlgunaVez).length})`,
              },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() =>
                  setDetailFilter(f.id as "todas" | "falladas" | "pistas")
                }
                className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                  detailFilter === f.id
                    ? "border-iudex-primary bg-iudex-primary text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Per-question audit list */}
          <div className="mt-4 max-h-[480px] overflow-y-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                Desglose pregunta por pregunta de la sesión
              </caption>
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase">
                <tr>
                  <th scope="col" className="px-3 py-2.5">
                    #
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Pregunta y respuesta
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Resultado por ronda y pistas
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessionDetail.tarjetasDetalle
                  .filter((t) => {
                    if (detailFilter === "falladas") return t.falladaAlgunaVez;
                    if (detailFilter === "pistas") return t.usoPistaAlgunaVez;
                    return true;
                  })
                  .map((t) => (
                    <tr key={t.tarjetaId}>
                      <td className="px-3 py-3 align-top font-mono text-slate-400">
                        #{t.orden}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <p className="font-semibold text-slate-900">
                          {t.pregunta}
                        </p>
                        <p className="mt-1 whitespace-pre-line text-slate-600">
                          {t.respuesta}
                        </p>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          {t.historialPorRonda.length === 0 ? (
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                              Sin responder
                            </span>
                          ) : (
                            t.historialPorRonda.map((h) => (
                              <span
                                key={h.numeroRonda}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                  h.acertada
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200"
                                    : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
                                }`}
                              >
                                R{h.numeroRonda}:{" "}
                                {h.acertada ? "✓ Acertada" : "✗ Fallada"}
                                {h.pistaUsada ? " · Pista" : ""}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
