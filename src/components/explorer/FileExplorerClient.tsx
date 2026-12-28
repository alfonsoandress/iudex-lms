"use client";

import Link from "next/link";
import { useState } from "react";
import type { ExplorerBloqueNode } from "@/lib/admin/explorer-service";

export interface FileExplorerClientProps {
  initialTree: ExplorerBloqueNode[];
  mode: "teacher" | "student";
}

function fileIconAndBadge(
  tipo:
    | "pdf"
    | "video_hls"
    | "esquema"
    | "presentacion"
    | "preguntas_respuestas"
    | "formulario"
    | "tarjetas",
) {
  if (tipo === "tarjetas") {
    return {
      icon: "⧉",
      label: "Tarjetas dinámicas",
      cls: "bg-iudex-primary/10 text-iudex-primary border-iudex-primary/30",
    };
  }
  if (tipo === "formulario") {
    return {
      icon: "☑",
      label: "Formulario",
      cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (tipo === "video_hls") {
    return {
      icon: "▶",
      label: "Vídeo",
      cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
    };
  }
  if (tipo === "presentacion") {
    return {
      icon: "▤",
      label: "Presentación",
      cls: "bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200",
    };
  }
  if (tipo === "preguntas_respuestas") {
    return {
      icon: "⇄",
      label: "Preguntas y Respuestas",
      cls: "bg-teal-50 text-teal-800 border-teal-200",
    };
  }
  if (tipo === "esquema") {
    return {
      icon: "◈",
      label: "Esquema",
      cls: "bg-amber-50 text-amber-800 border-amber-200",
    };
  }
  return {
    icon: "📄",
    label: "PDF",
    cls: "bg-rose-50 text-iudex-primary border-rose-200",
  };
}

/**
 * Shared-folder style File Explorer (Bloque -> Tema -> Carpeta -> Archivo).
 * Teachers see every uploaded resource expanded by default with instant show/hide
 * toggles; students see only resources currently revealed by the teacher.
 */
export function FileExplorerClient({
  initialTree,
  mode,
}: FileExplorerClientProps) {
  const [tree, setTree] = useState<ExplorerBloqueNode[]>(initialTree);
  const [query, setQuery] = useState("");
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const isTeacher = mode === "teacher";
  const normalizedQuery = query.trim().toLowerCase();

  async function toggleVisibility(materialIds: string[], visible: boolean) {
    if (!isTeacher || materialIds.length === 0) return;

    setBusyIds((prev) => new Set([...prev, ...materialIds]));
    try {
      const res = await fetch("/api/profesor/explorador/visibilidad", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ materialIds, visible }),
      });

      if (res.ok) {
        const targetSet = new Set(materialIds);
        setTree((prev) =>
          prev.map((bloque) => ({
            ...bloque,
            temas: bloque.temas.map((tema) => ({
              ...tema,
              subtemas: tema.subtemas.map((sub) => ({
                ...sub,
                archivos: sub.archivos.map((file) =>
                  targetSet.has(file.id)
                    ? {
                        ...file,
                        visible,
                        estadoVisibilidad: visible ? "publicado" : "bloqueado",
                      }
                    : file,
                ),
              })),
            })),
          })),
        );
      }
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        for (const id of materialIds) next.delete(id);
        return next;
      });
    }
  }

  const filteredTree = tree
    .map((bloque) => ({
      ...bloque,
      temas: bloque.temas
        .map((tema) => ({
          ...tema,
          subtemas: tema.subtemas
            .map((sub) => ({
              ...sub,
              archivos: sub.archivos.filter((file) => {
                if (!isTeacher && !file.visible) return false;
                if (!normalizedQuery) return true;
                return (
                  file.tituloVisible.toLowerCase().includes(normalizedQuery) ||
                  file.nombreDescarga.toLowerCase().includes(normalizedQuery) ||
                  sub.tituloVisible.toLowerCase().includes(normalizedQuery) ||
                  tema.tituloVisible.toLowerCase().includes(normalizedQuery) ||
                  bloque.tituloVisible.toLowerCase().includes(normalizedQuery)
                );
              }),
            }))
            .filter((sub) => isTeacher || sub.archivos.length > 0),
        }))
        .filter((tema) => isTeacher || tema.subtemas.length > 0),
    }))
    .filter((bloque) => isTeacher || bloque.temas.length > 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar carpeta, tema, PDF o vídeo..."
          className="w-full max-w-md rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
        />
        {isTeacher ? (
          <p className="text-xs text-slate-500">
            Todo el árbol está desplegado: activa o desactiva cada archivo o
            carpeta para controlar qué ven los alumnos.
          </p>
        ) : (
          <p className="text-xs text-slate-500">
            Mostrando únicamente los contenidos habilitados por tu profesor.
          </p>
        )}
      </div>

      {filteredTree.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          {isTeacher
            ? "No hay archivos coincidentes con la búsqueda."
            : "Todavía no hay archivos publicados en tu explorador."}
        </section>
      ) : (
        <div className="space-y-4">
          {filteredTree.map((bloque) => {
            const bloqueFileIds = bloque.temas.flatMap((t) =>
              t.subtemas.flatMap((s) => s.archivos.map((a) => a.id)),
            );
            return (
              <details
                key={bloque.id}
                open
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="text-base">📁</span>
                    <span className="text-sm font-bold text-iudex-primary">
                      {bloque.tituloVisible}
                    </span>
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {bloqueFileIds.length} archivos
                    </span>
                  </div>

                  {isTeacher && bloqueFileIds.length > 0 ? (
                    <div
                      className="flex items-center gap-2"
                      onClick={(e) => e.preventDefault()}
                    >
                      <button
                        type="button"
                        onClick={() => void toggleVisibility(bloqueFileIds, true)}
                        className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        Mostrar bloque
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void toggleVisibility(bloqueFileIds, false)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Ocultar bloque
                      </button>
                    </div>
                  ) : null}
                </summary>

                <div className="divide-y divide-slate-100 p-4">
                  {bloque.temas.map((tema) => {
                    const temaFileIds = tema.subtemas.flatMap((s) =>
                      s.archivos.map((a) => a.id),
                    );
                    return (
                      <details
                        key={tema.id}
                        open
                        className="py-2 first:pt-0 last:pb-0"
                      >
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-3 py-2 hover:bg-slate-50">
                          <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <span>📂</span>
                            {tema.tituloVisible}
                          </span>

                          {isTeacher && temaFileIds.length > 0 ? (
                            <div
                              className="flex items-center gap-1.5"
                              onClick={(e) => e.preventDefault()}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  void toggleVisibility(temaFileIds, true)
                                }
                                className="rounded-md px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
                              >
                                Mostrar tema
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void toggleVisibility(temaFileIds, false)
                                }
                                className="rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100"
                              >
                                Ocultar tema
                              </button>
                            </div>
                          ) : null}
                        </summary>

                        <div className="mt-2 space-y-3 pl-6">
                          {tema.subtemas.map((sub) => (
                            <details key={sub.id} open className="space-y-1.5">
                              <summary className="cursor-pointer list-none text-xs font-semibold tracking-wide text-slate-500 uppercase">
                                ▸ {sub.tituloVisible} ({sub.archivos.length})
                              </summary>

                              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
                                {sub.archivos.length === 0 ? (
                                  <li className="px-4 py-2.5 text-xs text-slate-400">
                                    Carpeta vacía
                                  </li>
                                ) : (
                                  sub.archivos.map((file) => {
                                    const badge = fileIconAndBadge(file.tipo);
                                    const isBusy = busyIds.has(file.id);

                                    return (
                                      <li
                                        key={file.id}
                                        className="flex items-center justify-between gap-4 px-4 py-2.5 hover:bg-white"
                                      >
                                        <div className="flex min-w-0 items-center gap-3">
                                          <span
                                            className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                                          >
                                            {badge.icon} {badge.label}
                                          </span>

                                          {isTeacher ? (
                                            <div className="min-w-0">
                                              <p className="truncate text-sm font-medium text-slate-900">
                                                {file.tituloVisible}
                                              </p>
                                              <p className="truncate text-[11px] text-slate-500">
                                                {file.nombreDescarga}
                                              </p>
                                            </div>
                                          ) : (
                                            <Link
                                              href={`/aula/material/${file.id}`}
                                              className="min-w-0 truncate text-sm font-medium text-slate-900 hover:text-iudex-primary hover:underline"
                                            >
                                              {file.tituloVisible}
                                            </Link>
                                          )}
                                        </div>

                                        <div className="flex shrink-0 items-center gap-3">
                                          {isTeacher ? (
                                            <>
                                              <span
                                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                  file.visible
                                                    ? "bg-emerald-100 text-emerald-800"
                                                    : "bg-slate-200 text-slate-600"
                                                }`}
                                              >
                                                {file.visible
                                                  ? "Visible alumnos"
                                                  : "Oculto"}
                                              </span>
                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() =>
                                                  void toggleVisibility(
                                                    [file.id],
                                                    !file.visible,
                                                  )
                                                }
                                                className={`rounded-lg px-3 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                                                  file.visible
                                                    ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                                                    : "bg-iudex-primary text-white hover:bg-iudex-primary-hover"
                                                }`}
                                              >
                                                {isBusy
                                                  ? "..."
                                                  : file.visible
                                                    ? "Ocultar"
                                                    : "Mostrar"}
                                              </button>
                                            </>
                                          ) : (
                                            <Link
                                              href={`/aula/material/${file.id}`}
                                              className="rounded-lg bg-iudex-primary px-3 py-1 text-xs font-semibold text-white hover:bg-iudex-primary-hover"
                                            >
                                              Abrir
                                            </Link>
                                          )}
                                        </div>
                                      </li>
                                    );
                                  })
                                )}
                              </ul>
                            </details>
                          ))}
                        </div>
                      </details>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
