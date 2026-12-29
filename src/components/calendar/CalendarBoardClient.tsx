"use client";

import { useMemo, useState } from "react";
import { CALENDAR_COURSES } from "@/lib/calendar/events-service";

export interface SerializedCalendarEvent {
  id: string;
  titulo: string;
  descripcion: string | null;
  curso: string;
  fechaInicioIso: string;
  fechaFinIso: string | null;
  enlace: string | null;
  creadoPorNombre: string;
}

export interface CalendarBoardClientProps {
  initialEvents: SerializedCalendarEvent[];
  canEdit: boolean;
}

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTimeRange(startIso: string, endIso: string | null): string {
  const opts: Intl.DateTimeFormatOptions = {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
  };
  const start = new Date(startIso).toLocaleTimeString("es-ES", opts);
  if (!endIso) return start;
  const end = new Date(endIso).toLocaleTimeString("es-ES", opts);
  return `${start} – ${end}`;
}

/**
 * Monthly study calendar and agenda board.
 * Teachers can create and remove scheduled study plans, courses, schedules, and
 * video-conference links; students get a clean read-only calendar view.
 */
export function CalendarBoardClient({
  initialEvents,
  canEdit,
}: CalendarBoardClientProps) {
  const [events, setEvents] = useState<SerializedCalendarEvent[]>(initialEvents);
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDayKey, setSelectedDayKey] = useState<string>(() =>
    toDateKey(new Date()),
  );

  // Teacher event form state
  const [titulo, setTitulo] = useState("");
  const [curso, setCurso] = useState<string>(CALENDAR_COURSES[0]);
  const [fecha, setFecha] = useState(() => toDateKey(new Date()));
  const [horaInicio, setHoraInicio] = useState("18:00");
  const [horaFin, setHoraFin] = useState("19:30");
  const [enlace, setEnlace] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, SerializedCalendarEvent[]>();
    for (const ev of events) {
      const key = toDateKey(new Date(ev.fechaInicioIso));
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Monday = 0 ... Sunday = 6
    const leadingBlanks = (firstDayOfMonth.getDay() + 6) % 7;

    const cells: Array<{ dateKey: string; dayNumber: number } | null> = [];
    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        dateKey: toDateKey(new Date(year, month, day)),
        dayNumber: day,
      });
    }
    return cells;
  }, [viewMonth]);

  async function refreshEvents() {
    const res = await fetch("/api/calendario/eventos", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as {
      eventos: Array<{
        id: string;
        titulo: string;
        descripcion: string | null;
        curso: string;
        fechaInicio: string;
        fechaFin: string | null;
        enlace: string | null;
        creadoPorNombre: string;
      }>;
    };
    setEvents(
      data.eventos.map((e) => ({
        id: e.id,
        titulo: e.titulo,
        descripcion: e.descripcion,
        curso: e.curso,
        fechaInicioIso: e.fechaInicio,
        fechaFinIso: e.fechaFin,
        enlace: e.enlace,
        creadoPorNombre: e.creadoPorNombre,
      })),
    );
  }

  async function handleCreateEvent(event: React.FormEvent) {
    event.preventDefault();
    if (!canEdit || !titulo.trim() || !fecha) return;

    setBusy(true);
    setFeedback(null);
    try {
      const startIso = new Date(`${fecha}T${horaInicio || "09:00"}:00`).toISOString();
      const endIso = horaFin
        ? new Date(`${fecha}T${horaFin}:00`).toISOString()
        : null;

      const res = await fetch("/api/calendario/eventos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: titulo.trim(),
          curso,
          fechaInicio: startIso,
          fechaFin: endIso,
          enlace: enlace.trim() || null,
          descripcion: descripcion.trim() || null,
        }),
      });

      if (!res.ok) {
        setFeedback(
          "No se pudo guardar el evento. Revisa el título, fecha o formato del enlace (https://...).",
        );
        return;
      }

      setTitulo("");
      setEnlace("");
      setDescripcion("");
      setSelectedDayKey(fecha);
      setFeedback("Evento añadido al calendario correctamente.");
      await refreshEvents();
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteEvent(eventId: string) {
    if (!canEdit) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/calendario/eventos/${encodeURIComponent(eventId)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setEvents((prev) => prev.filter((e) => e.id !== eventId));
      }
    } finally {
      setBusy(false);
    }
  }

  const selectedDayEvents = eventsByDay.get(selectedDayKey) ?? [];
  const monthLabel = viewMonth.toLocaleDateString("es-ES", {
    month: "long",
    year: "numeric",
  });
  const todayKey = toDateKey(new Date());

  return (
    <div className="space-y-6">
      {canEdit ? (
        <form
          onSubmit={handleCreateEvent}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
        >
          <h2 className="text-sm font-bold text-iudex-primary">
            Añadir evento o planificación de estudio
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            <input
              type="text"
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ej. Estudiar Tema 1 / Clase directa LEC"
              className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary sm:col-span-2"
            />
            <select
              aria-label="Curso o bloque"
              value={curso}
              onChange={(e) => setCurso(e.target.value)}
              className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
            >
              {CALENDAR_COURSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <input
              type="date"
              required
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
            />
            <div className="flex items-center gap-2">
              <input
                type="time"
                aria-label="Hora de inicio"
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
                className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary sm:px-3"
              />
              <span className="shrink-0 text-xs text-slate-400">a</span>
              <input
                type="time"
                aria-label="Hora de fin"
                value={horaFin}
                onChange={(e) => setHoraFin(e.target.value)}
                className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary sm:px-3"
              />
            </div>
            <input
              type="url"
              value={enlace}
              onChange={(e) => setEnlace(e.target.value)}
              placeholder="Enlace videoconferencia (https://meet.google.com/...)"
              className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary sm:col-span-2 md:col-span-1"
            />

            <textarea
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Indicaciones para los alumnos (temas a repasar, páginas, notas de la clase...)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary sm:col-span-2"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 w-full cursor-pointer self-end rounded-xl bg-iudex-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-iudex-primary-hover disabled:opacity-50 sm:col-span-2 md:col-span-1 md:w-auto"
            >
              {busy ? "Guardando..." : "Publicar evento"}
            </button>
          </div>
          {feedback ? (
            <p className="mt-3 text-xs font-medium text-emerald-700">
              {feedback}
            </p>
          ) : null}
        </form>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold capitalize text-slate-900">
              {monthLabel}
            </h2>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                aria-label="Mes anterior"
                onClick={() =>
                  setViewMonth(
                    (prev) =>
                      new Date(prev.getFullYear(), prev.getMonth() - 1, 1),
                  )
                }
                className="min-h-9 cursor-pointer rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:px-3"
              >
                ←<span className="hidden sm:inline"> Anterior</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                  setSelectedDayKey(toDateKey(now));
                }}
                className="min-h-9 cursor-pointer rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0"
              >
                Hoy
              </button>
              <button
                type="button"
                aria-label="Mes siguiente"
                onClick={() =>
                  setViewMonth(
                    (prev) =>
                      new Date(prev.getFullYear(), prev.getMonth() + 1, 1),
                  )
                }
                className="min-h-9 cursor-pointer rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:px-3"
              >
                <span className="hidden sm:inline">Siguiente </span>→
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 uppercase">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1.5">
                {day}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return (
                  <div
                    key={`blank-${idx}`}
                    className="h-12 rounded-xl bg-slate-50/60 sm:h-20"
                  />
                );
              }
              const dayEvents = eventsByDay.get(cell.dateKey) ?? [];
              const isSelected = cell.dateKey === selectedDayKey;
              const isToday = cell.dateKey === todayKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => {
                    setSelectedDayKey(cell.dateKey);
                    if (canEdit) setFecha(cell.dateKey);
                  }}
                  className={`flex h-12 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border p-1 text-center transition sm:h-20 sm:items-start sm:justify-between sm:gap-0 sm:p-2 sm:text-left ${
                    isSelected
                      ? "border-iudex-primary bg-iudex-primary/5 ring-1 ring-iudex-primary"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                      isToday
                        ? "bg-iudex-primary text-white"
                        : "text-slate-700"
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  {dayEvents.length > 0 ? (
                    <>
                      {/* Mobile compact dots */}
                      <span
                        aria-label={`${dayEvents.length} eventos`}
                        className="flex items-center justify-center gap-0.5 sm:hidden"
                      >
                        {dayEvents.slice(0, 3).map((ev) => (
                          <span
                            key={ev.id}
                            className="h-1.5 w-1.5 rounded-full bg-iudex-primary"
                          />
                        ))}
                      </span>

                      {/* Tablet/desktop event titles */}
                      <div className="hidden w-full space-y-0.5 overflow-hidden sm:block">
                        {dayEvents.slice(0, 2).map((ev) => (
                          <p
                            key={ev.id}
                            className="truncate rounded bg-iudex-accent/20 px-1.5 py-0.5 text-[10px] font-semibold text-iudex-primary"
                          >
                            {ev.titulo}
                          </p>
                        ))}
                        {dayEvents.length > 2 ? (
                          <p className="text-[10px] text-slate-400">
                            +{dayEvents.length - 2} más
                          </p>
                        ) : null}
                      </div>
                    </>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-4">
          <h2 className="text-sm font-bold text-iudex-primary">
            Agenda del {selectedDayKey}
          </h2>
          {selectedDayEvents.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              No hay eventos programados para este día.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {selectedDayEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-iudex-primary/10 px-2 py-0.5 text-[10px] font-semibold text-iudex-primary">
                      {ev.curso}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {formatTimeRange(ev.fechaInicioIso, ev.fechaFinIso)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-bold text-slate-900">
                    {ev.titulo}
                  </p>
                  {ev.descripcion ? (
                    <p className="mt-1 whitespace-pre-line text-slate-600">
                      {ev.descripcion}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    {ev.enlace ? (
                      <a
                        href={ev.enlace}
                        target={ev.enlace.startsWith("http") ? "_blank" : undefined}
                        rel={
                          ev.enlace.startsWith("http")
                            ? "noopener noreferrer"
                            : undefined
                        }
                        className="rounded-lg bg-iudex-primary px-3 py-1 text-[11px] font-semibold text-white hover:bg-iudex-primary-hover"
                      >
                        Abrir enlace / clase
                      </a>
                    ) : (
                      <span />
                    )}
                    {canEdit ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteEvent(ev.id)}
                        className="cursor-pointer text-[11px] font-medium text-red-700 hover:underline disabled:opacity-50"
                      >
                        Eliminar
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
