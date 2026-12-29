"use client";

import { useState } from "react";
import type { VisibilityState } from "@/lib/admin/calendar-service";

export interface CalendarRowDto {
  id: string;
  kind: "material" | "evaluacion";
  tipo: string;
  tituloVisible: string;
  estadoVisibilidad: VisibilityState;
  fechaPublicacionIso: string | null;
}

const STATES: VisibilityState[] = [
  "borrador",
  "programado",
  "publicado",
  "bloqueado",
];

export function CalendarManagerClient({
  initialItems,
}: {
  initialItems: CalendarRowDto[];
}) {
  const [items, setItems] = useState<CalendarRowDto[]>(initialItems);
  const [savingId, setSavingId] = useState<string | null>(null);

  async function saveItem(
    item: CalendarRowDto,
    nextState: VisibilityState,
    nextDateIso: string | null,
  ) {
    setSavingId(item.id);
    try {
      const res = await fetch("/api/profesor/calendario", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: item.kind,
          id: item.id,
          estadoVisibilidad: nextState,
          fechaPublicacion: nextDateIso,
        }),
      });
      if (res.ok) {
        setItems((prev) =>
          prev.map((row) =>
            row.id === item.id && row.kind === item.kind
              ? {
                  ...row,
                  estadoVisibilidad: nextState,
                  fechaPublicacionIso: nextDateIso,
                }
              : row,
          ),
        );
      }
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section
      tabIndex={0}
      role="region"
      aria-label="Gestión de calendario de publicación"
      className="iudex-table-container rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <table className="iudex-responsive-table w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
          <tr>
            <th className="px-4 py-3">Recurso</th>
            <th className="px-4 py-3">Tipo</th>
            <th className="px-4 py-3">Estado</th>
            <th className="px-4 py-3">Publicación (UTC / Madrid)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item) => (
            <tr key={`${item.kind}-${item.id}`}>
              <th scope="row" className="px-4 py-3 font-medium text-slate-900">
                {item.tituloVisible}
              </th>
              <td data-label="Tipo" className="px-4 py-3 text-xs text-slate-500 uppercase">
                {item.tipo}
              </td>
              <td data-label="Estado" className="px-4 py-3">
                <select
                  aria-label={`Estado de ${item.tituloVisible}`}
                  disabled={savingId === item.id}
                  value={item.estadoVisibilidad}
                  onChange={(e) =>
                    void saveItem(
                      item,
                      e.target.value as VisibilityState,
                      item.fechaPublicacionIso,
                    )
                  }
                  className="min-h-9 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-800 sm:min-h-0"
                >
                  {STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </td>
              <td data-label="Publicación" className="px-4 py-3 text-xs text-slate-600">
                {item.fechaPublicacionIso
                  ? new Date(item.fechaPublicacionIso).toLocaleString("es-ES", {
                      timeZone: "Europe/Madrid",
                    })
                  : "Inmediata al publicar"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
