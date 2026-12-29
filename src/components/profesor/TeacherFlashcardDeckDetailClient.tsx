"use client";

import { useCallback, useMemo, useState } from "react";
import {
  FlashcardStudyClient,
  type FlashcardStudyClientProps,
  type SerializedDeckHistoryItem,
  type SerializedSessionState,
} from "@/components/flashcards/FlashcardStudyClient";
import type { SerializedTeacherFlashcardSession } from "@/components/profesor/TeacherFlashcardsAnalyticsClient";

export type TeacherFlashcardTab = "sesiones" | "hacer" | "preguntas";

export interface SerializedTeacherCardAnalytics {
  tarjetaId: string;
  orden: number;
  apartadoNumero: number;
  apartadoTitulo: string;
  subapartadoRuta: string | null;
  pregunta: string;
  respuesta: string;
  pista: string;
  aciertos: number;
  fallos: number;
  pistasUsadas: number;
  totalRespuestas: number;
  tasaAciertoPorcentaje: number | null;
  tasaFalloPorcentaje: number | null;
  tasaPistasPorcentaje: number | null;
  alumnosQueFallaron: Array<{
    perfilId: string;
    nombre: string;
    email: string;
    vecesFallada: number;
    usoPista: boolean;
  }>;
  alumnosConPista: Array<{
    perfilId: string;
    nombre: string;
    email: string;
    vecesPista: number;
  }>;
}

export interface TeacherFlashcardDeckDetailClientProps {
  initialTab?: TeacherFlashcardTab;
  fixedApartadoNumero: number | null;
  fixedApartadoTitulo: string | null;
  fixedTotalTarjetas: number;
  mazo: {
    id: string;
    tituloVisible: string;
    bloqueTitulo: string;
    temaTitulo: string;
    estadoVisibilidad: string;
    totalTarjetas: number;
    apartados: Array<{ numero: number; titulo: string; totalTarjetas: number }>;
  };
  resumen: {
    sesionesTotales: number;
    sesionesCompletadas100: number;
    sesionesConFallosSinRepetir: number;
    sesionesEnProgreso: number;
    alumnosDistintos: number;
    tasaAciertoRonda1Media: number | null;
    tasaUsoPistasMedia: number | null;
    rondasMedias: number | null;
  };
  sesiones: SerializedTeacherFlashcardSession[];
  tarjetasAnalisis: SerializedTeacherCardAnalytics[];
  teacherDeck: FlashcardStudyClientProps["deck"];
  teacherActiveSessionId: string | null;
  teacherHistory: SerializedDeckHistoryItem[];
  teacherInitialSession: SerializedSessionState | null;
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function TeacherFlashcardDeckDetailClient({
  initialTab = "sesiones",
  fixedApartadoNumero,
  fixedApartadoTitulo,
  fixedTotalTarjetas,
  mazo,
  resumen,
  sesiones,
  tarjetasAnalisis,
  teacherDeck,
  teacherActiveSessionId,
  teacherHistory,
  teacherInitialSession,
}: TeacherFlashcardDeckDetailClientProps) {
  const [tab, setTab] = useState<TeacherFlashcardTab>(initialTab);
  const [apartadoFilter, setApartadoFilter] = useState<number | "all">(
    fixedApartadoNumero ?? "all",
  );
  const [cardSort, setCardSort] = useState<"orden" | "fallos" | "pistas">(
    "fallos",
  );
  const [expandedSession, setExpandedSession] = useState<{
    sesionId: string;
    tarjetasDetalle: Array<{
      tarjetaId: string;
      orden: number;
      pregunta: string;
      respuesta: string;
      falladaAlgunaVez: boolean;
      usoPistaAlgunaVez: boolean;
      historialPorRonda: Array<{
        numeroRonda: number;
        acertada: boolean;
        pistaUsada: boolean;
      }>;
    }>;
  } | null>(null);
  const [loadingSessionId, setLoadingSessionId] = useState<string | null>(null);

  const loadSessionDetail = useCallback(async (sesionId: string) => {
    setLoadingSessionId(sesionId);
    try {
      const res = await fetch(`/api/profesor/tarjetas/sesiones/${sesionId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setExpandedSession({
        sesionId,
        tarjetasDetalle: data.tarjetasDetalle,
      });
    } finally {
      setLoadingSessionId(null);
    }
  }, []);

  const visibleCards = useMemo(() => {
    const list =
      apartadoFilter === "all"
        ? tarjetasAnalisis
        : tarjetasAnalisis.filter((c) => c.apartadoNumero === apartadoFilter);

    return [...list].sort((a, b) => {
      if (cardSort === "fallos") {
        if (b.fallos !== a.fallos) return b.fallos - a.fallos;
        return a.orden - b.orden;
      }
      if (cardSort === "pistas") {
        if (b.pistasUsadas !== a.pistasUsadas)
          return b.pistasUsadas - a.pistasUsadas;
        return a.orden - b.orden;
      }
      return a.orden - b.orden;
    });
  }, [apartadoFilter, cardSort, tarjetasAnalisis]);

  const tabs: Array<{
    id: TeacherFlashcardTab;
    label: string;
    badge?: string;
  }> = [
    {
      id: "sesiones",
      label: "Ver resultados",
      badge: `${sesiones.length}`,
    },
    {
      id: "hacer",
      label: "Hacer tarjetas",
    },
    {
      id: "preguntas",
      label: "Banco y fallos por pregunta",
      badge: `${visibleCards.length}`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Tabs (unified with TeacherEvaluationWorkspaceClient) */}
      <div
        role="tablist"
        aria-label="Modos de vista docente de tarjetas dinámicas"
        className="flex items-center gap-2 overflow-x-auto border-b border-slate-200"
      >
        {tabs.map((item) => {
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={selected}
              onClick={() => setTab(item.id)}
              className={`relative shrink-0 cursor-pointer px-4 py-3 text-sm font-semibold transition-colors ${
                selected
                  ? "text-iudex-primary after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-iudex-primary"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {item.label}
              {item.badge ? (
                <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {tab === "hacer" ? (
        <FlashcardStudyClient
          deck={teacherDeck}
          fixedApartadoNumero={fixedApartadoNumero}
          fixedApartadoTitulo={fixedApartadoTitulo}
          fixedTotalTarjetas={fixedTotalTarjetas}
          initialActiveSessionId={teacherActiveSessionId}
          initialHistory={teacherHistory}
          initialSession={teacherInitialSession}
          backToAllHref="/profesor/tarjetas"
          backToAllLabel="Volver a Tarjetas dinámicas"
          teacherPracticeNotice
        />
      ) : null}

      {tab === "sesiones" ? (
        <section className="space-y-6">
          {/* KPI cards */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">
                Tarjetas
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {mazo.totalTarjetas}
              </p>
              <p className="text-[11px] text-slate-500">
                {mazo.apartados.length} apartados
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">
                Sesiones
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {resumen.sesionesTotales}
              </p>
              <p className="text-[11px] text-slate-500">
                {resumen.alumnosDistintos} alumnos
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
              <p className="text-[11px] font-semibold text-emerald-700 uppercase">
                100 % / Fallos
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-900">
                {resumen.sesionesCompletadas100}{" "}
                <span className="text-base text-rose-700">
                  / {resumen.sesionesConFallosSinRepetir}
                </span>
              </p>
              <p className="text-[11px] text-slate-500">
                {resumen.sesionesEnProgreso} en curso
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">
                Precisión R1
              </p>
              <p className="mt-1 text-2xl font-bold text-iudex-primary">
                {resumen.tasaAciertoRonda1Media !== null
                  ? `${resumen.tasaAciertoRonda1Media.toFixed(1)} %`
                  : "—"}
              </p>
              <p className="text-[11px] text-slate-500">
                Rondas medias:{" "}
                {resumen.rondasMedias !== null
                  ? resumen.rondasMedias.toFixed(1)
                  : "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
              <p className="text-[11px] font-semibold text-amber-800 uppercase">
                Uso de pistas
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-900">
                {resumen.tasaUsoPistasMedia !== null
                  ? `${resumen.tasaUsoPistasMedia.toFixed(1)} %`
                  : "—"}
              </p>
              <p className="text-[11px] text-amber-800">Promedio en el tema</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
            {sesiones.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Ningún alumno ha estudiado aún este mazo de tarjetas dinámicas.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <caption className="sr-only">
                  Sesiones de alumnos en {mazo.tituloVisible}
                </caption>
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-2.5">
                      Alumno
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Alcance
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Rondas (aciertos / total)
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Pistas
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Estado
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Fecha
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right">
                      Detalle
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sesiones.map((s) => (
                    <tr key={s.sesionId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {s.alumnoNombre}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {s.apartadoNumero !== null
                          ? `Apartado ${s.apartadoNumero}`
                          : "Tema completo"}{" "}
                        ({s.totalTarjetasIniciales})
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {s.evolucionRondas.map((r) => (
                            <span
                              key={r.numeroRonda}
                              className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px]"
                            >
                              R{r.numeroRonda}: {r.aciertos}/{r.totalTarjetas}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-amber-800">
                        {s.totalPistasUsadas}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {s.estado === "completada_100"
                          ? "100 % completada"
                          : s.estado === "finalizada_con_fallos"
                            ? `Abandonada (${s.tarjetasPendientesAlCerrar} fallos)`
                            : "En curso"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                        {formatDateTime(s.inicioEn)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void loadSessionDetail(s.sesionId)}
                          disabled={loadingSessionId === s.sesionId}
                          className="cursor-pointer font-semibold text-iudex-primary hover:underline"
                        >
                          {loadingSessionId === s.sesionId
                            ? "Cargando…"
                            : "Ver preguntas"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {expandedSession ? (
            <div className="rounded-2xl border-2 border-iudex-primary/30 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Desglose de preguntas de la sesión seleccionada
                </h3>
                <button
                  type="button"
                  onClick={() => setExpandedSession(null)}
                  className="cursor-pointer text-xs font-semibold text-slate-500 hover:text-slate-900"
                >
                  Cerrar
                </button>
              </div>
              <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
                {expandedSession.tarjetasDetalle.map((item) => (
                  <div
                    key={item.tarjetaId}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="max-w-2xl">
                      <p className="font-semibold text-slate-900">
                        #{item.orden}. {item.pregunta}
                      </p>
                      <p className="mt-0.5 text-slate-600">{item.respuesta}</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {item.historialPorRonda.map((h) => (
                        <span
                          key={h.numeroRonda}
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            h.acertada
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          R{h.numeroRonda}: {h.acertada ? "✓" : "✗"}
                          {h.pistaUsada ? " + Pista" : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "preguntas" ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <select
              aria-label="Filtrar por apartado"
              value={apartadoFilter}
              onChange={(e) =>
                setApartadoFilter(
                  e.target.value === "all" ? "all" : Number(e.target.value),
                )
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
            >
              <option value="all">Todos los apartados</option>
              {mazo.apartados.map((a) => (
                <option key={a.numero} value={a.numero}>
                  Apartado {a.numero}. {a.titulo} ({a.totalTarjetas})
                </option>
              ))}
            </select>

            <select
              aria-label="Ordenar preguntas"
              value={cardSort}
              onChange={(e) =>
                setCardSort(e.target.value as "orden" | "fallos" | "pistas")
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
            >
              <option value="fallos">Ordenar por más falladas</option>
              <option value="pistas">Ordenar por más pistas pedidas</option>
              <option value="orden">Orden del temario</option>
            </select>
          </div>

          <div className="space-y-3">
          {visibleCards.map((c) => (
            <article
              key={c.tarjetaId}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-iudex-primary">
                    #{c.orden} · Apartado {c.apartadoNumero}
                    {c.subapartadoRuta ? ` · ${c.subapartadoRuta}` : ""}
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    {c.pregunta}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs text-slate-600">
                    {c.respuesta}
                  </p>
                  <p className="mt-1.5 text-[11px] text-amber-800">
                    <strong>Pista:</strong> {c.pista}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2 text-xs font-semibold">
                  <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800">
                    ✓ {c.aciertos}
                  </span>
                  <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-800">
                    ✗ {c.fallos}
                  </span>
                  <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-800">
                    Pistas: {c.pistasUsadas}
                  </span>
                </div>
              </div>

              {c.alumnosQueFallaron.length > 0 ||
              c.alumnosConPista.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-3 border-t border-slate-100 pt-2.5 text-[11px]">
                  {c.alumnosQueFallaron.length > 0 ? (
                    <div className="text-rose-800">
                      <strong>Fallaron:</strong>{" "}
                      {c.alumnosQueFallaron
                        .map(
                          (a) =>
                            `${a.nombre} (${a.vecesFallada}×${a.usoPista ? ", con pista" : ""})`,
                        )
                        .join(", ")}
                    </div>
                  ) : null}
                  {c.alumnosConPista.length > 0 ? (
                    <div className="text-amber-800">
                      <strong>Pidieron pista:</strong>{" "}
                      {c.alumnosConPista
                        .map((a) => `${a.nombre} (${a.vecesPista}×)`)
                        .join(", ")}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </article>
          ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
