"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

export interface SerializedStudentTrackingItem {
  perfilId: string;
  nombre: string;
  email: string;
  activo: boolean;
  politicaAceptada: boolean;
  enLinea: boolean;
  ultimoAccesoEn: string | null;
  inactivoMas7Dias: boolean;
  minutosEstudioTotales: number;
  totalSesionesEstudio: number;
  intentosCompletados: number;
  testsDistintosCompletados: number;
  intentosCongelados: number;
  notaMediaSobre10: number | null;
  mejorNotaSobre10: number | null;
  totalAciertos: number;
  totalFallos: number;
  totalBlancas: number;
  tasaAciertoPorcentaje: number | null;
  ultimoTestEn: string | null;
}

export interface SerializedStudentsTrackingOverview {
  resumen: {
    totalAlumnos: number;
    alumnosActivos: number;
    alumnosOnlineAhora: number;
    alumnosInactivos: number;
    minutosEstudioTotales: number;
    intentosCompletados: number;
    notaMediaGlobal: number | null;
  };
  alumnos: SerializedStudentTrackingItem[];
}

type SortKey =
  | "nombre"
  | "estudio"
  | "intentos"
  | "nota"
  | "acierto"
  | "acceso";

const esCollator = new Intl.Collator("es", {
  numeric: true,
  sensitivity: "base",
});

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatMadridDateClient(iso: string | null): string {
  if (!iso) return "Sin acceso";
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

export function StudentsTrackingClient({
  overview,
}: {
  overview: SerializedStudentsTrackingOverview;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "todos" | "online" | "inactivos" | "con_tests" | "sin_tests"
  >("todos");
  const [sortKey, setSortKey] = useState<SortKey>("nota");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [sortAnnouncement, setSortAnnouncement] = useState("");

  const handleSort = useCallback(
    (key: SortKey, label: string) => {
      let nextDir: "asc" | "desc" = "desc";
      if (sortKey === key) {
        nextDir = sortDir === "asc" ? "desc" : "asc";
      } else if (key === "nombre") {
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

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = overview.alumnos.filter((st) => {
      if (statusFilter === "online" && !st.enLinea) return false;
      if (statusFilter === "inactivos" && !st.inactivoMas7Dias) return false;
      if (statusFilter === "con_tests" && st.intentosCompletados === 0) {
        return false;
      }
      if (statusFilter === "sin_tests" && st.intentosCompletados > 0) {
        return false;
      }
      if (q) {
        const hay = `${st.nombre} ${st.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const factor = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case "nombre":
          return factor * esCollator.compare(a.nombre, b.nombre);
        case "estudio":
          return (
            factor * (a.minutosEstudioTotales - b.minutosEstudioTotales)
          );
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
        case "acceso": {
          const aMs = a.ultimoAccesoEn
            ? new Date(a.ultimoAccesoEn).getTime()
            : 0;
          const bMs = b.ultimoAccesoEn
            ? new Date(b.ultimoAccesoEn).getTime()
            : 0;
          return factor * (aMs - bMs);
        }
      }
    });
  }, [overview.alumnos, search, sortDir, sortKey, statusFilter]);

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Alumnos activos</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {overview.resumen.alumnosActivos}
          </p>
          <p className="text-[11px] text-slate-400">
            de {overview.resumen.totalAlumnos} registrados
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">En línea ahora</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {overview.resumen.alumnosOnlineAhora}
          </p>
          <p className="text-[11px] text-slate-400">Actividad reciente</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Inactivos (&gt;7d)
          </p>
          <p
            className={`mt-1 text-2xl font-bold ${
              overview.resumen.alumnosInactivos > 0
                ? "text-amber-700"
                : "text-slate-900"
            }`}
          >
            {overview.resumen.alumnosInactivos}
          </p>
          <p className="text-[11px] text-slate-400">Requieren seguimiento</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Tiempo estudio</p>
          <p className="mt-1 text-2xl font-bold text-iudex-primary">
            {formatDuration(overview.resumen.minutosEstudioTotales)}
          </p>
          <p className="text-[11px] text-slate-400">Acumulado</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Tests hechos</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {overview.resumen.intentosCompletados}
          </p>
          <p className="text-[11px] text-slate-400">Intentos completados</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Nota media</p>
          <p className="mt-1 text-2xl font-bold text-iudex-primary">
            {overview.resumen.notaMediaGlobal !== null
              ? `${overview.resumen.notaMediaGlobal.toFixed(2)}`
              : "—"}
          </p>
          <p className="text-[11px] text-slate-400">sobre 10</p>
        </div>
      </section>

      {/* Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar alumno por nombre o correo..."
          aria-label="Buscar alumnos"
          className="min-w-[240px] flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-iudex-primary focus:outline-none"
        />

        <select
          aria-label="Filtrar estado de alumnos"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as
                | "todos"
                | "online"
                | "inactivos"
                | "con_tests"
                | "sin_tests",
            )
          }
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="todos">Todos los alumnos</option>
          <option value="online">En línea ahora</option>
          <option value="inactivos">Inactivos (&gt;7 días)</option>
          <option value="con_tests">Con tests realizados</option>
          <option value="sin_tests">Sin tests realizados</option>
        </select>
      </div>

      <span id="tracking-sortable-hint" className="sr-only">
        Columna ordenable
      </span>
      <span role="status" className="sr-only" aria-live="polite">
        {sortAnnouncement}
      </span>

      {filteredStudents.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
          No hay alumnos que coincidan con el filtro seleccionado.
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="tracking-students-caption"
          className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <table className="min-w-[860px] w-full border-collapse text-left text-xs">
            <caption id="tracking-students-caption" className="sr-only">
              Seguimiento individual del alumnado
            </caption>
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th
                  scope="col"
                  aria-sort={
                    sortKey === "nombre"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                  className="p-0"
                >
                  <button
                    type="button"
                    aria-describedby="tracking-sortable-hint"
                    onClick={() => handleSort("nombre", "Alumno")}
                    className="flex w-full cursor-pointer items-center gap-1 px-4 py-3 font-semibold hover:text-iudex-primary"
                  >
                    Alumno
                    <span aria-hidden="true" className="text-[10px]">
                      {sortKey === "nombre"
                        ? sortDir === "asc"
                          ? "▲"
                          : "▼"
                        : "⇅"}
                    </span>
                  </button>
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Estado
                </th>
                <th
                  scope="col"
                  aria-sort={
                    sortKey === "estudio"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                  className="p-0"
                >
                  <button
                    type="button"
                    aria-describedby="tracking-sortable-hint"
                    onClick={() => handleSort("estudio", "Estudio")}
                    className="flex w-full cursor-pointer items-center gap-1 px-3 py-3 font-semibold hover:text-iudex-primary"
                  >
                    Estudio
                    <span aria-hidden="true" className="text-[10px]">
                      {sortKey === "estudio"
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
                    aria-describedby="tracking-sortable-hint"
                    onClick={() => handleSort("intentos", "Tests")}
                    className="flex w-full cursor-pointer items-center gap-1 px-3 py-3 font-semibold hover:text-iudex-primary"
                  >
                    Tests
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
                    aria-describedby="tracking-sortable-hint"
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
                    aria-describedby="tracking-sortable-hint"
                    onClick={() => handleSort("acierto", "Aciertos / Fallos")}
                    className="flex w-full cursor-pointer items-center gap-1 px-3 py-3 font-semibold hover:text-iudex-primary"
                  >
                    Aciertos / Fallos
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
                    sortKey === "acceso"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                  className="p-0"
                >
                  <button
                    type="button"
                    aria-describedby="tracking-sortable-hint"
                    onClick={() => handleSort("acceso", "Último acceso")}
                    className="flex w-full cursor-pointer items-center gap-1 px-3 py-3 font-semibold hover:text-iudex-primary"
                  >
                    Último acceso
                    <span aria-hidden="true" className="text-[10px]">
                      {sortKey === "acceso"
                        ? sortDir === "asc"
                          ? "▲"
                          : "▼"
                        : "⇅"}
                    </span>
                  </button>
                </th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">
                  Ficha
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.map((st) => (
                <tr key={st.perfilId} className="hover:bg-slate-50/70">
                  <th
                    scope="row"
                    className="px-4 py-3 font-semibold text-slate-900"
                  >
                    <Link
                      href={`/profesor/seguimiento/${st.perfilId}`}
                      className="hover:text-iudex-primary hover:underline"
                    >
                      {st.nombre}
                    </Link>
                    <span className="block text-[11px] font-normal text-slate-500">
                      {st.email}
                    </span>
                  </th>
                  <td className="px-3 py-3">
                    {!st.activo ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        Revocado
                      </span>
                    ) : st.enLinea ? (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        ● En línea
                      </span>
                    ) : st.inactivoMas7Dias ? (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        Inactivo (&gt;7d)
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        Activo
                      </span>
                    )}
                    {st.intentosCongelados > 0 ? (
                      <span className="ml-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        {st.intentosCongelados} cong.
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-slate-700">
                    <span className="font-semibold">
                      {formatDuration(st.minutosEstudioTotales)}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      {st.totalSesionesEstudio} sesiones
                    </span>
                  </td>
                  <td className="px-3 py-3 text-slate-700">
                    <span className="font-semibold">
                      {st.intentosCompletados}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      {st.testsDistintosCompletados} distintos
                    </span>
                  </td>
                  <td className="px-3 py-3 font-bold text-iudex-primary">
                    {st.notaMediaSobre10 !== null ? (
                      <>
                        {st.notaMediaSobre10.toFixed(2)} / 10
                        {st.mejorNotaSobre10 !== null ? (
                          <span className="block text-[10px] font-normal text-slate-400">
                            Máx {st.mejorNotaSobre10.toFixed(2)}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {st.tasaAciertoPorcentaje !== null ? (
                      <>
                        <span className="font-semibold text-emerald-700">
                          {st.tasaAciertoPorcentaje.toFixed(1)}%
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          {st.totalAciertos} A · {st.totalFallos} F
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-slate-600">
                    {formatMadridDateClient(st.ultimoAccesoEn)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/profesor/seguimiento/${st.perfilId}`}
                      className="rounded-lg bg-iudex-primary px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-iudex-primary-hover"
                    >
                      Ver seguimiento
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
