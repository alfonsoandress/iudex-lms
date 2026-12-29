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

export interface StudentTutoringFullPageProps {
  currentPerfilId: string;
}

/**
 * Full-page real-time tutoring workspace for students who want a spacious
 * chat view with the teacher (complementing the compact floating widget).
 */
export function StudentTutoringFullPage({
  currentPerfilId,
}: StudentTutoringFullPageProps) {
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const markAsRead = useCallback(async () => {
    try {
      await fetch("/api/tutoria/leidos", { method: "POST" });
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
      const hasUnread = data.mensajes.some(
        (m) => m.emisorId !== currentPerfilId && m.leidoEn === null,
      );
      if (hasUnread) {
        void markAsRead();
      }
    } finally {
      setLoading(false);
    }
  }, [currentPerfilId, markAsRead]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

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
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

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
    <section
      aria-label="Chat de tutoría a pantalla completa"
      className="flex h-[calc(100dvh-13.5rem)] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:h-[calc(100dvh-15rem)] sm:min-h-[500px]"
    >
      <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-iudex-primary px-4 py-3.5 text-white sm:gap-3 sm:px-6 sm:py-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
            Tutoría Privada
          </p>
          <h2 className="text-base font-bold">Profesor IUDEX</h2>
        </div>

        <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              connected ? "bg-emerald-400" : "bg-amber-300"
            }`}
          />
          {connected ? "Conectado en tiempo real" : "Reconectando..."}
        </span>
      </header>

      <div className="flex-1 space-y-3.5 overflow-y-auto bg-slate-50 p-3.5 sm:space-y-4 sm:p-6">
        {loading ? (
          <p className="py-12 text-center text-sm text-slate-400">
            Cargando conversación...
          </p>
        ) : messages.length === 0 ? (
          <div className="mx-auto max-w-md py-12 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Aún no hay mensajes en tu tutoría
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Plantea aquí cualquier duda sobre temarios, artículos o casos
              prácticos. Tu profesor recibirá el mensaje al instante.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.emisorId === currentPerfilId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-xs sm:max-w-[75%] sm:px-4 sm:py-3 ${
                    isMine
                      ? "bg-iudex-primary text-white"
                      : "border border-slate-200 bg-white text-slate-800"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.cuerpo}</p>
                </div>
                <span className="mt-1 px-1 text-[11px] text-slate-400">
                  {isMine ? "Tú" : msg.emisorNombre} ·{" "}
                  {new Date(msg.creadoEn).toLocaleString("es-ES", {
                    day: "2-digit",
                    month: "short",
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
        <div className="flex items-end gap-2 sm:gap-3">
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
            placeholder="Escribe tu consulta al profesor..."
            className="flex-1 resize-none rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-iudex-primary sm:px-4 sm:py-3"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="min-h-11 shrink-0 cursor-pointer rounded-xl bg-iudex-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-iudex-primary-hover disabled:opacity-40 sm:px-6 sm:py-3"
          >
            {sending ? "Enviando..." : "Enviar"}
          </button>
        </div>
      </form>
    </section>
  );
}
