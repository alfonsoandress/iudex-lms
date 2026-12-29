"use client";

import { useState } from "react";
import type { PdfRequestEstado } from "@/lib/pdf/copy-request-service";

export interface PdfQueueItemDto {
  id: string;
  estado: PdfRequestEstado;
  solicitadoEnIso: string;
  alumnoNombre: string;
  alumnoEmail: string;
  alumnoDni: string | null;
  materialTitulo: string;
  nombreDescarga: string;
}

export function PdfQueueClient({
  initialRequests,
}: {
  initialRequests: PdfQueueItemDto[];
}) {
  const [requests, setRequests] = useState<PdfQueueItemDto[]>(initialRequests);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function runAction(
    solicitudId: string,
    accion: "aprobar" | "rechazar",
  ) {
    setBusyId(solicitudId);
    setFeedback(null);
    try {
      const res = await fetch("/api/profesor/solicitudes-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          accion === "aprobar"
            ? { accion, solicitudId }
            : {
                accion,
                solicitudId,
                motivo: "Rechazada por el profesor desde la Torre de Control.",
              },
        ),
      });

      if (!res.ok) {
        setFeedback(
          "No se pudo procesar la solicitud (verifica que el PDF fuente exista en /data/media).",
        );
        return;
      }

      const data = (await res.json()) as { estado: PdfRequestEstado };
      setRequests((prev) =>
        prev.map((r) =>
          r.id === solicitudId ? { ...r, estado: data.estado } : r,
        ),
      );
      setFeedback(
        accion === "aprobar"
          ? "Copia PDF estampada con pdf-lib y lista para descarga única."
          : "Solicitud rechazada.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {feedback ? (
        <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-medium text-iudex-primary shadow-xs">
          {feedback}
        </p>
      ) : null}

      <section
        tabIndex={0}
        role="region"
        aria-label="Solicitudes de copia PDF personalizada"
        className="iudex-table-container rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <table className="iudex-responsive-table w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Alumno</th>
              <th className="px-4 py-3">Material PDF</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {requests.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-8 text-center text-xs text-slate-500"
                >
                  No hay solicitudes de copia PDF registradas.
                </td>
              </tr>
            ) : (
              requests.map((req) => (
                <tr key={req.id}>
                  <th scope="row" className="px-4 py-3 font-normal">
                    <p className="font-semibold text-slate-900">
                      {req.alumnoNombre}
                    </p>
                    <p className="text-xs text-slate-500">
                      {req.alumnoEmail}
                      {req.alumnoDni ? ` · ${req.alumnoDni}` : ""}
                    </p>
                  </th>
                  <td data-label="Material PDF" className="px-4 py-3">
                    <p className="font-medium text-slate-900">
                      {req.materialTitulo}
                    </p>
                    <p className="text-xs text-slate-500">
                      {req.nombreDescarga}
                    </p>
                  </td>
                  <td data-label="Estado" className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-700">
                      {req.estado}
                    </span>
                  </td>
                  <td data-actions="true" className="px-4 py-3 text-right">
                    {req.estado === "pendiente" ? (
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => void runAction(req.id, "aprobar")}
                          className="min-h-9 cursor-pointer rounded-lg bg-iudex-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-iudex-primary-hover disabled:opacity-50 sm:min-h-0 sm:py-1"
                        >
                          {busyId === req.id
                            ? "Estampando..."
                            : "Aprobar y estampar"}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => void runAction(req.id, "rechazar")}
                          className="min-h-9 cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:min-h-0 sm:py-1"
                        >
                          Rechazar
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Procesada</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
