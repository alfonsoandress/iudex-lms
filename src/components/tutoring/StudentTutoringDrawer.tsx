"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface MessageItem {
  id: string;
  emisorId: string;
  emisorNombre: string;
  emisorRol: "alumno" | "profesor";
  cuerpo: string;
  leidoEn: string | null;
  creadoEn: string;
}

export interface StudentTutoringDrawerProps {
  currentPerfilId: string;
}

/**
 * Tutoring trigger integrated directly inside the student's right sidebar,
 * opening a real-time 1-on-1 SSE chat panel with the teacher.
 */
export function StudentTutoringDrawer({
  currentPerfilId,
}: StudentTutoringDrawerProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const openRef = useRef(open);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const markAsRead = useCallback(async () => {
    try {
      await fetch("/api/tutoria/leidos", { method: "POST" });
      setUnreadCount(0);
    } catch {
      // Ignore transient network errors.
    }
  }, []);

  const loadMessages = useCallback(async () => {
    try {
      const response = await fetch("/api/tutoria/mensajes", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as { mensajes: MessageItem[] };
      setMessages(data.mensajes);
      const unread = data.mensajes.filter(
        (m) => m.emisorId !== currentPerfilId && m.leidoEn === null,
      ).length;
      if (openRef.current && unread > 0) {
        void markAsRead();
      } else {
        setUnreadCount(unread);
      }
    } catch {
      // Ignore transient network errors.
    }
  }, [currentPerfilId, markAsRead]);

  useEffect(() => {
    let active = true;
    fetch("/api/tutoria/mensajes", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { mensajes: MessageItem[] } | null) => {
        if (!active || !data) return;
        setMessages(data.mensajes);
        const unread = data.mensajes.filter(
          (m) => m.emisorId !== currentPerfilId && m.leidoEn === null,
        ).length;
        setUnreadCount(unread);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [currentPerfilId]);

  useEffect(() => {
    const source = new EventSource("/api/tutoria/stream");

    source.addEventListener("ready", () => {
      setConnected(true);
    });

    source.addEventListener("message", () => {
      void loadMessages();
    });

    source.onerror = () => {
      setConnected(false);
    };

    return () => {
      source.close();
    };
  }, [loadMessages]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages.length]);

  async function handleSend(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setSending(true);
    try {
      const response = await fetch("/api/tutoria/mensajes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cuerpo: trimmed }),
      });
      if (response.ok) {
        setDraft("");
        await loadMessages();
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="pt-1">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next && unreadCount > 0) {
            void markAsRead();
          }
        }}
        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
          open
            ? "bg-iudex-primary text-white"
            : "border border-slate-700 bg-slate-800/70 text-slate-100 hover:bg-slate-800"
        }`}
      >
        <span className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-amber-300"}`}
            title={connected ? "Conectado en tiempo real" : "Reconectando..."}
          />
          <span>Tutoría con Profesor</span>
        </span>
        {unreadCount > 0 ? (
          <span className="rounded-full bg-iudex-accent px-2 py-0.5 text-xs font-bold text-slate-950">
            {unreadCount}
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">
            {open ? "Abierta" : "Abrir"}
          </span>
        )}
      </button>

      {open ? (
        <aside
          aria-label="Panel de tutoría con el profesor"
          className="fixed top-0 right-80 z-50 flex h-screen w-96 flex-col border-l border-slate-200 bg-white text-slate-900 shadow-2xl print:hidden"
        >
          <header className="flex items-center justify-between border-b border-slate-200 bg-iudex-primary px-5 py-4 text-white">
            <div>
              <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Tutoría Privada 1-a-1
              </p>
              <h2 className="text-base font-bold">Profesor IUDEX</h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar panel de tutoría"
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white"
            >
              Cerrar
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {messages.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Escribe aquí cualquier duda sobre temarios, tests o casos
                prácticos. Tu profesor recibirá el mensaje al instante.
              </p>
            ) : (
              messages.map((msg) => {
                const isMine = msg.emisorId === currentPerfilId;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                        isMine
                          ? "bg-iudex-primary text-white"
                          : "border border-slate-200 bg-white text-slate-800"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.cuerpo}</p>
                    </div>
                    <span className="mt-1 px-1 text-[10px] text-slate-400">
                      {isMine ? "Tú" : msg.emisorNombre} ·{" "}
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
            className="border-t border-slate-200 bg-white p-3"
          >
            <div className="flex gap-2">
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
                placeholder="Escribe tu duda al profesor..."
                className="flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-iudex-primary"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="self-end rounded-xl bg-iudex-primary px-4 py-2 text-xs font-semibold text-white hover:bg-iudex-primary-hover disabled:opacity-40"
              >
                Enviar
              </button>
            </div>
          </form>
        </aside>
      ) : null}
    </div>
  );
}
