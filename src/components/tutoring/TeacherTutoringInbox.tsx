"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface ConversationItem {
  alumnoId: string;
  nombre: string;
  email: string;
  noLeidos: number;
  ultimoMensaje: {
    cuerpo: string;
    creadoEn: string;
    emisorId: string;
  } | null;
}

interface ThreadMessage {
  id: string;
  emisorId: string;
  emisorNombre: string;
  emisorRol: "alumno" | "profesor";
  cuerpo: string;
  creadoEn: string;
}

export interface TeacherTutoringInboxProps {
  initialConversations: ConversationItem[];
  teacherPerfilId: string;
}

/**
 * Slack-style dual-column real-time tutoring inbox for the teacher portal,
 * showing student conversations and unread counters via SSE.
 */
export function TeacherTutoringInbox({
  initialConversations,
  teacherPerfilId,
}: TeacherTutoringInboxProps) {
  const [conversations, setConversations] =
    useState<ConversationItem[]>(initialConversations);
  const [selectedAlumnoId, setSelectedAlumnoId] = useState<string | null>(
    initialConversations[0]?.alumnoId ?? null,
  );
  const [mobileView, setMobileView] = useState<"list" | "thread">("list");
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const selectedRef = useRef<string | null>(selectedAlumnoId);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    selectedRef.current = selectedAlumnoId;
  }, [selectedAlumnoId]);

  const refreshConversations = useCallback(async () => {
    try {
      const response = await fetch("/api/tutoria/conversaciones", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        conversaciones: ConversationItem[];
      };
      setConversations(data.conversaciones);
    } catch {
      // Ignore transient errors.
    }
  }, []);

  const loadThread = useCallback(async (alumnoId: string) => {
    try {
      const response = await fetch(
        `/api/tutoria/mensajes?alumnoId=${encodeURIComponent(alumnoId)}`,
        { cache: "no-store" },
      );
      if (!response.ok) return;
      const data = (await response.json()) as { mensajes: ThreadMessage[] };
      setMessages(data.mensajes);
      await fetch("/api/tutoria/leidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alumnoId }),
      });
    } catch {
      // Ignore transient errors.
    }
  }, []);

  useEffect(() => {
    if (!selectedAlumnoId) return;
    let active = true;
    fetch(
      `/api/tutoria/mensajes?alumnoId=${encodeURIComponent(selectedAlumnoId)}`,
      { cache: "no-store" },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { mensajes: ThreadMessage[] } | null) => {
        if (!active || !data) return;
        setMessages(data.mensajes);
        return fetch("/api/tutoria/leidos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ alumnoId: selectedAlumnoId }),
        }).then(() => refreshConversations());
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [selectedAlumnoId, refreshConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    const source = new EventSource("/api/tutoria/stream");
    source.addEventListener("ready", () => setConnected(true));
    source.addEventListener("message", () => {
      void refreshConversations();
      if (selectedRef.current) {
        void loadThread(selectedRef.current);
      }
    });
    source.onerror = () => setConnected(false);
    return () => source.close();
  }, [loadThread, refreshConversations]);

  async function handleSend(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !selectedAlumnoId || sending) return;

    setSending(true);
    try {
      const response = await fetch("/api/tutoria/mensajes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alumnoId: selectedAlumnoId, cuerpo: trimmed }),
      });
      if (response.ok) {
        setDraft("");
        await Promise.all([loadThread(selectedAlumnoId), refreshConversations()]);
      }
    } finally {
      setSending(false);
    }
  }

  const selectedStudent =
    conversations.find((c) => c.alumnoId === selectedAlumnoId) ?? null;

  return (
    <div className="flex h-[calc(100dvh-15.5rem)] min-h-[430px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid md:h-[calc(100dvh-12rem)] md:min-h-[520px] md:grid-cols-12">
      <aside
        className={`${
          mobileView === "thread" ? "hidden md:flex" : "flex"
        } min-h-0 flex-1 flex-col md:col-span-4 md:border-r md:border-slate-200`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-900">
            Alumnos ({conversations.length})
          </h2>
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
              connected ? "text-emerald-700" : "text-amber-600"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? "bg-emerald-500" : "bg-amber-400"
              }`}
            />
            {connected ? "En vivo" : "Reconectando"}
          </span>
        </div>

        <ul className="flex-1 divide-y divide-slate-100 overflow-y-auto">
          {conversations.map((conv) => {
            const active = conv.alumnoId === selectedAlumnoId;
            return (
              <li key={conv.alumnoId}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAlumnoId(conv.alumnoId);
                    setMobileView("thread");
                  }}
                  className={`flex min-h-14 w-full cursor-pointer items-start justify-between gap-2 px-4 py-3 text-left transition ${
                    active ? "bg-iudex-primary/10" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {conv.nombre}
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {conv.ultimoMensaje?.cuerpo ?? conv.email}
                    </p>
                  </div>

                  {conv.noLeidos > 0 ? (
                    <span className="shrink-0 rounded-full bg-iudex-primary px-2 py-0.5 text-[11px] font-bold text-white">
                      {conv.noLeidos}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <section
        className={`${
          mobileView === "list" ? "hidden md:flex" : "flex"
        } min-h-0 flex-1 flex-col md:col-span-8`}
      >
        {selectedStudent ? (
          <>
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileView("list")}
                  className="inline-flex min-h-9 shrink-0 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 md:hidden"
                >
                  ← Alumnos
                </button>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-slate-900">
                    {selectedStudent.nombre}
                  </h3>
                  <p className="truncate text-xs text-slate-500">
                    {selectedStudent.email}
                  </p>
                </div>
              </div>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3.5 sm:p-5">
              {messages.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  No hay mensajes en este hilo todavía.
                </p>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.emisorId === teacherPerfilId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-xs sm:max-w-[75%] sm:px-4 ${
                          isMine
                            ? "bg-iudex-primary text-white"
                            : "border border-slate-200 bg-white text-slate-800"
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{msg.cuerpo}</p>
                      </div>
                      <span className="mt-1 px-1 text-[10px] text-slate-400">
                        {msg.emisorNombre} ·{" "}
                        {new Date(msg.creadoEn).toLocaleTimeString("es-ES", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="border-t border-slate-200 bg-white p-3 sm:p-4"
            >
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend(e);
                    }
                  }}
                  placeholder={`Responder a ${selectedStudent.nombre}...`}
                  className="flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary sm:px-3.5"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="min-h-11 shrink-0 cursor-pointer self-end rounded-xl bg-iudex-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-iudex-primary-hover disabled:opacity-40 sm:px-5"
                >
                  Enviar
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-slate-500">
            Selecciona un alumno para ver su hilo de tutoría.
          </div>
        )}
      </section>
    </div>
  );
}
