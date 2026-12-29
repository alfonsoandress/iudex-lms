"use client";

import { useState } from "react";
import type { PdfRequestEstado } from "@/lib/pdf/copy-request-service";

export interface InitialPdfRequestState {
  id: string;
  estado: PdfRequestEstado;
  nombreDescarga: string;
  motivoRechazo: string | null;
  expiraEnIso: string | null;
}

export interface PdfCopyRequestPanelProps {
  materialId: string;
  initialRequest: InitialPdfRequestState | null;
}

const STATUS_BADGE: Record<
  PdfRequestEstado,
  { label: string; className: string }
> = {
  pendiente: {
    label: "Pendiente de aprobación docente",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  aprobada: {
    label: "Aprobada · En cola de estampado",
    className: "bg-sky-50 text-sky-800 border-sky-200",
  },
  generando: {
    label: "Generando copia personalizada...",
    className: "bg-sky-50 text-sky-800 border-sky-200",
  },
  lista: {
    label: "Lista para descarga única",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  descargada: {
    label: "Copia ya descargada (canje único agotado)",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  },
  rechazada: {
    label: "Solicitud rechazada",
    className: "bg-red-50 text-red-700 border-red-200",
  },
  expirada: {
    label: "Enlace de descarga expirado",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

/**
 * Student panel for requesting a nominal watermarked PDF copy and redeeming
 * approved one-time download deliveries.
 */
export function PdfCopyRequestPanel({
  materialId,
  initialRequest,
}: PdfCopyRequestPanelProps) {
  const [request, setRequest] = useState<InitialPdfRequestState | null>(
    initialRequest,
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canCreateNew =
    !request ||
    request.estado === "descargada" ||
    request.estado === "rechazada" ||
    request.estado === "expirada";

  async function handleRequestCopy() {
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/aula/solicitudes-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ materialId }),
      });

      if (!response.ok) {
        setFeedback(
          "No se pudo registrar la solicitud. Verifica que el material esté publicado.",
        );
        return;
      }

      const data = (await response.json()) as {
        solicitud: {
          id: string;
          estado: PdfRequestEstado;
          nombreDescarga: string;
          motivoRechazo: string | null;
          expiraEn: string | null;
        };
      };

      setRequest({
        id: data.solicitud.id,
        estado: data.solicitud.estado,
        nombreDescarga: data.solicitud.nombreDescarga,
        motivoRechazo: data.solicitud.motivoRechazo,
        expiraEnIso: data.solicitud.expiraEn,
      });
      setFeedback(
        "Solicitud registrada. El profesor la revisará para emitir tu copia nominal.",
      );
    } catch {
      setFeedback("Error de conexión al enviar la solicitud.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRedeemDownload() {
    if (!request) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/aula/solicitudes-pdf/${encodeURIComponent(request.id)}/descarga`,
        { method: "POST" },
      );

      if (!response.ok) {
        setFeedback(
          "El enlace de descarga única ya fue canjeado, expiró o no está listo.",
        );
        return;
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = request.nombreDescarga;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);

      setRequest({ ...request, estado: "descargada" });
      setFeedback("Copia personalizada descargada. El enlace único ha quedado consumido.");
    } catch {
      setFeedback("Error de conexión durante la descarga.");
    } finally {
      setBusy(false);
    }
  }

  const badge = request ? STATUS_BADGE[request.estado] : null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-sm font-semibold text-iudex-primary">
            Copia PDF Personalizada para Estudio Offline
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Requiere aprobación manual del profesor. Se emite con tu nombre y
            DNI en un enlace de descarga de un solo uso.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto sm:gap-3">
          {badge ? (
            <span
              className={`rounded-full border px-3 py-1 text-xs font-medium ${badge.className}`}
            >
              {badge.label}
            </span>
          ) : null}

          {request?.estado === "lista" ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleRedeemDownload}
              className="min-h-10 w-full cursor-pointer rounded-lg bg-iudex-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-iudex-primary-hover disabled:opacity-50 sm:min-h-0 sm:w-auto"
            >
              {busy ? "Descargando..." : "Descargar copia (1 solo uso)"}
            </button>
          ) : canCreateNew ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleRequestCopy}
              className="min-h-10 w-full cursor-pointer rounded-lg border border-iudex-primary px-4 py-2 text-xs font-semibold text-iudex-primary transition hover:bg-iudex-primary hover:text-white disabled:opacity-50 sm:min-h-0 sm:w-auto"
            >
              {busy ? "Enviando..." : "Solicitar copia PDF"}
            </button>
          ) : null}
        </div>
      </div>

      {request?.estado === "rechazada" && request.motivoRechazo ? (
        <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          Motivo del profesor: {request.motivoRechazo}
        </p>
      ) : null}

      {feedback ? (
        <p className="mt-3 text-xs font-medium text-slate-700">{feedback}</p>
      ) : null}
    </section>
  );
}
