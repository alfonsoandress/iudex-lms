"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type {
  ExplorerBloqueNode,
  ExplorerFileNode,
  ExplorerTemaNode,
} from "@/lib/admin/explorer-service";

export interface FinderFileExplorerProps {
  initialTree: ExplorerBloqueNode[];
  mode: "teacher" | "student";
  initialBloqueId?: string | null;
  initialTemaId?: string | null;
  initialSubtemaId?: string | null;
}

interface FolderEntry {
  id: string;
  name: string;
  materialIds: string[];
  evaluacionIds: string[];
  mazoIds: string[];
  visibleCount: number;
  totalCount: number;
  level: "bloque" | "tema" | "subtema";
}

interface FlatFileMatch {
  file: ExplorerFileNode;
  breadcrumb: string;
}

const SYNTHETIC_WRAPPER_NAMES = new Set(["documentos", "archivos"]);

function isFlattenedTema(tema: ExplorerTemaNode): boolean {
  return (
    tema.subtemas.length === 1 &&
    SYNTHETIC_WRAPPER_NAMES.has(
      tema.subtemas[0]!.tituloVisible.trim().toLowerCase(),
    )
  );
}

function FolderSvgIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M3 6.75A2.25 2.25 0 0 1 5.25 4.5h4.34a2.25 2.25 0 0 1 1.76.85l1.05 1.3a2.25 2.25 0 0 0 1.76.85h4.59A2.25 2.25 0 0 1 21 9.75v7.5A2.25 2.25 0 0 1 18.75 19.5H5.25A2.25 2.25 0 0 1 3 17.25v-10.5Z" />
    </svg>
  );
}

function PdfSvgIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M14 2.75H6.75A2.25 2.25 0 0 0 4.5 5v14a2.25 2.25 0 0 0 2.25 2.25h10.5A2.25 2.25 0 0 0 19.5 19V8.25L14 2.75Z" />
      <path d="M14 2.75V8.25h5.5" />
      <path d="M8.5 13h7" />
      <path d="M8.5 16.5h4.5" />
    </svg>
  );
}

function VideoSvgIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m10 9.5 5 2.5-5 2.5v-5Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function SchemaSvgIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3.5" y="4" width="6.5" height="5" rx="1" />
      <rect x="14" y="4" width="6.5" height="5" rx="1" />
      <rect x="8.75" y="15" width="6.5" height="5" rx="1" />
      <path d="M6.75 9v2.5h10.5V9M12 11.5V15" />
    </svg>
  );
}

function PresentationSvgIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="2.75" y="4" width="18.5" height="12.5" rx="2" />
      <path d="M12 16.5V20" />
      <path d="M8.5 20h7" />
      <path d="M7 9.5h4.5" />
      <path d="M7 12.5h3" />
      <rect x="13.5" y="8" width="4.5" height="5" rx="0.75" />
    </svg>
  );
}

function QaCardsSvgIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M12 4v16" />
      <path d="M6.5 9h2.5" />
      <path d="M6.5 13h2.5" />
      <path d="M15 9h2.5" />
      <path d="M15 13h2.5" />
    </svg>
  );
}

function FormSvgIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="4" y="3.5" width="16" height="17" rx="2.25" />
      <path d="M8.5 8.5h7" />
      <path d="m8 13 1.4 1.4L12 11.8" />
      <path d="M14 13h2.5" />
      <path d="m8 17 1.4 1.4L12 15.8" />
      <path d="M14 17h2.5" />
    </svg>
  );
}

function FlashcardsSvgIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="7" width="15" height="12" rx="2" />
      <path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1" />
      <path d="M7.5 12h6" />
      <path d="M7.5 15h3.5" />
    </svg>
  );
}

function FileTypeIcon({
  tipo,
  size = "md",
}: {
  tipo: ExplorerFileNode["tipo"];
  size?: "sm" | "md";
}) {
  const iconCls = size === "sm" ? "h-4 w-4" : "h-6 w-6";
  if (tipo === "tarjetas") return <FlashcardsSvgIcon className={iconCls} />;
  if (tipo === "formulario") return <FormSvgIcon className={iconCls} />;
  if (tipo === "video_hls") return <VideoSvgIcon className={iconCls} />;
  if (tipo === "presentacion") return <PresentationSvgIcon className={iconCls} />;
  if (tipo === "preguntas_respuestas") return <QaCardsSvgIcon className={iconCls} />;
  if (tipo === "esquema") return <SchemaSvgIcon className={iconCls} />;
  return <PdfSvgIcon className={iconCls} />;
}

function fileVisual(file: ExplorerFileNode) {
  if (file.tipo === "tarjetas") {
    return {
      label: "Tarjetas dinámicas",
      actionLabel: "Estudiar tarjetas",
      badgeCls:
        "bg-iudex-primary/10 text-iudex-primary border-iudex-primary/30 dark:bg-iudex-primary/25 dark:text-rose-200 dark:border-rose-700/60",
      tileCls:
        "bg-iudex-primary/10 text-iudex-primary border border-iudex-primary/25 dark:bg-iudex-primary/20 dark:text-rose-200 dark:border-rose-700/60",
    };
  }
  if (file.tipo === "formulario") {
    return {
      label: file.esCasoPractico ? "Caso Práctico" : "Test interactivo",
      actionLabel: file.esCasoPractico ? "Realizar caso" : "Realizar test",
      badgeCls: "bg-emerald-50 text-emerald-800 border-emerald-200",
      tileCls: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    };
  }
  if (file.tipo === "video_hls") {
    return {
      label: "Vídeo",
      actionLabel: "Abrir Vídeo",
      badgeCls: "bg-indigo-50 text-indigo-700 border-indigo-200",
      tileCls: "bg-indigo-50 text-indigo-700 border border-indigo-100",
    };
  }
  if (file.tipo === "presentacion") {
    return {
      label: "Presentación",
      actionLabel: "Abrir Presentación",
      badgeCls: "bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-950/50 dark:text-fuchsia-200 dark:border-fuchsia-800/60",
      tileCls: "bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200 dark:bg-fuchsia-950/40 dark:text-fuchsia-200 dark:border-fuchsia-800/60",
    };
  }
  if (file.tipo === "preguntas_respuestas") {
    return {
      label: "Preguntas y Respuestas",
      actionLabel: "Abrir Preguntas y Respuestas",
      badgeCls: "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-200 dark:border-teal-800/60",
      tileCls: "bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/40 dark:text-teal-200 dark:border-teal-800/60",
    };
  }
  if (file.tipo === "esquema") {
    return {
      label: "Esquema",
      actionLabel: "Abrir Esquema",
      badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
      tileCls: "bg-amber-50 text-amber-700 border border-amber-100",
    };
  }
  return {
    label: "PDF",
    actionLabel: "Abrir PDF",
    badgeCls: "bg-rose-50 text-iudex-primary border-rose-200",
    tileCls: "bg-rose-50 text-iudex-primary border border-rose-100",
  };
}

/**
 * macOS Finder / Windows Explorer style folder navigator.
 * Flattens synthetic single-folder wrappers (e.g. "Documentos") automatically,
 * uses clean vector icons, pointer cursors, and preserves folder URL state.
 */
export function FinderFileExplorer({
  initialTree,
  mode,
  initialBloqueId = null,
  initialTemaId = null,
  initialSubtemaId = null,
}: FinderFileExplorerProps) {
  const [tree, setTree] = useState<ExplorerBloqueNode[]>(initialTree);
  const [selectedBloqueId, setSelectedBloqueId] = useState<string | null>(
    initialBloqueId,
  );
  const [selectedTemaId, setSelectedTemaId] = useState<string | null>(
    initialTemaId,
  );
  const [selectedSubtemaId, setSelectedSubtemaId] = useState<string | null>(
    initialSubtemaId,
  );
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [query, setQuery] = useState("");
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const isTeacher = mode === "teacher";
  const normalizedQuery = query.trim().toLowerCase();

  function getItemHref(file: ExplorerFileNode): string {
    if (file.tipo === "tarjetas") {
      const mazoId = file.mazoId ?? file.id;
      const qs =
        typeof file.apartadoNumero === "number"
          ? `?apartado=${file.apartadoNumero}`
          : "";
      return isTeacher
        ? `/profesor/tarjetas/${mazoId}${qs}`
        : `/aula/tarjetas/${mazoId}${qs}`;
    }
    if (file.tipo === "formulario") {
      return isTeacher
        ? `/profesor/evaluaciones/${file.id}`
        : `/aula/evaluaciones/${file.id}`;
    }
    return isTeacher
      ? `/profesor/material/${file.id}`
      : `/aula/material/${file.id}`;
  }

  function getTeacherPracticeHref(file: ExplorerFileNode): string | null {
    if (!isTeacher) return null;
    if (file.tipo === "tarjetas") {
      const mazoId = file.mazoId ?? file.id;
      const params = new URLSearchParams({ tab: "hacer" });
      if (typeof file.apartadoNumero === "number") {
        params.set("apartado", String(file.apartadoNumero));
      }
      return `/profesor/tarjetas/${mazoId}?${params.toString()}`;
    }
    if (file.tipo === "formulario") {
      return `/profesor/evaluaciones/${file.id}?tab=hacer`;
    }
    return null;
  }

  function updatePathState(
    bloqueId: string | null,
    temaId: string | null,
    subtemaId: string | null,
  ) {
    setSelectedBloqueId(bloqueId);
    setSelectedTemaId(temaId);
    setSelectedSubtemaId(subtemaId);

    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (bloqueId) url.searchParams.set("bloque", bloqueId);
      else url.searchParams.delete("bloque");

      if (temaId) url.searchParams.set("tema", temaId);
      else url.searchParams.delete("tema");

      if (subtemaId) url.searchParams.set("subtema", subtemaId);
      else url.searchParams.delete("subtema");

      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }

  async function toggleVisibility(
    materialIds: string[],
    evaluacionIds: string[],
    visible: boolean,
    mazoIds: string[] = [],
  ) {
    const allIds = [...materialIds, ...evaluacionIds, ...mazoIds];
    if (!isTeacher || allIds.length === 0) return;

    setBusyIds((prev) => new Set([...prev, ...allIds]));
    try {
      const res = await fetch("/api/profesor/explorador/visibilidad", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ materialIds, evaluacionIds, mazoIds, visible }),
      });

      if (res.ok) {
        const target = new Set(allIds);
        setTree((prev) =>
          prev.map((bloque) => ({
            ...bloque,
            temas: bloque.temas.map((tema) => ({
              ...tema,
              subtemas: tema.subtemas.map((sub) => ({
                ...sub,
                archivos: sub.archivos.map((file) =>
                  target.has(file.mazoId ?? file.id)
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
        for (const id of allIds) next.delete(id);
        return next;
      });
    }
  }

  function toggleSingleItem(file: ExplorerFileNode, visible: boolean) {
    if (file.tipo === "tarjetas") {
      void toggleVisibility([], [], visible, [file.mazoId ?? file.id]);
    } else if (file.tipo === "formulario") {
      void toggleVisibility([], [file.id], visible);
    } else {
      void toggleVisibility([file.id], [], visible);
    }
  }

  const activeBloque = tree.find((b) => b.id === selectedBloqueId) ?? null;
  const activeTema =
    activeBloque?.temas.find((t) => t.id === selectedTemaId) ?? null;
  const activeTemaFlattened = activeTema ? isFlattenedTema(activeTema) : false;
  const activeSubtema = activeTemaFlattened
    ? null
    : (activeTema?.subtemas.find((s) => s.id === selectedSubtemaId) ?? null);

  const searchMatches = useMemo<FlatFileMatch[]>(() => {
    if (!normalizedQuery) return [];
    const results: FlatFileMatch[] = [];
    for (const b of tree) {
      for (const t of b.temas) {
        const flattened = isFlattenedTema(t);
        for (const s of t.subtemas) {
          for (const f of s.archivos) {
            if (!isTeacher && !f.visible) continue;
            const hay =
              `${b.tituloVisible} ${t.tituloVisible} ${s.tituloVisible} ${f.tituloVisible} ${f.nombreDescarga}`.toLowerCase();
            if (hay.includes(normalizedQuery)) {
              results.push({
                file: f,
                breadcrumb: flattened
                  ? `${b.tituloVisible} / ${t.tituloVisible}`
                  : `${b.tituloVisible} / ${t.tituloVisible} / ${s.tituloVisible}`,
              });
            }
          }
        }
      }
    }
    return results.slice(0, 80);
  }, [tree, normalizedQuery, isTeacher]);

  const currentFolders: FolderEntry[] = useMemo(() => {
    if (normalizedQuery) return [];

    if (!activeBloque) {
      return tree
        .map((b) => {
          const allFiles = b.temas.flatMap((t) =>
            t.subtemas.flatMap((s) => s.archivos),
          );
          const visibleCount = allFiles.filter((f) => f.visible).length;
          return {
            id: b.id,
            name: b.tituloVisible,
            materialIds: allFiles
              .filter((f) => f.tipo !== "formulario" && f.tipo !== "tarjetas")
              .map((f) => f.id),
            evaluacionIds: allFiles
              .filter((f) => f.tipo === "formulario")
              .map((f) => f.id),
            mazoIds: Array.from(
              new Set(
                allFiles
                  .filter((f) => f.tipo === "tarjetas")
                  .map((f) => f.mazoId ?? f.id),
              ),
            ),
            visibleCount,
            totalCount: allFiles.length,
            level: "bloque" as const,
          };
        })
        .filter((f) => isTeacher || f.visibleCount > 0);
    }

    if (!activeTema) {
      return activeBloque.temas
        .map((t) => {
          const allFiles = t.subtemas.flatMap((s) => s.archivos);
          const visibleCount = allFiles.filter((f) => f.visible).length;
          return {
            id: t.id,
            name: t.tituloVisible,
            materialIds: allFiles
              .filter((f) => f.tipo !== "formulario" && f.tipo !== "tarjetas")
              .map((f) => f.id),
            evaluacionIds: allFiles
              .filter((f) => f.tipo === "formulario")
              .map((f) => f.id),
            mazoIds: Array.from(
              new Set(
                allFiles
                  .filter((f) => f.tipo === "tarjetas")
                  .map((f) => f.mazoId ?? f.id),
              ),
            ),
            visibleCount,
            totalCount: allFiles.length,
            level: "tema" as const,
          };
        })
        .filter((f) => isTeacher || f.visibleCount > 0);
    }

    if (!activeTemaFlattened && !activeSubtema) {
      return activeTema.subtemas
        .map((s) => {
          const visibleCount = s.archivos.filter((f) => f.visible).length;
          return {
            id: s.id,
            name: s.tituloVisible,
            materialIds: s.archivos
              .filter((f) => f.tipo !== "formulario" && f.tipo !== "tarjetas")
              .map((f) => f.id),
            evaluacionIds: s.archivos
              .filter((f) => f.tipo === "formulario")
              .map((f) => f.id),
            mazoIds: Array.from(
              new Set(
                s.archivos
                  .filter((f) => f.tipo === "tarjetas")
                  .map((f) => f.mazoId ?? f.id),
              ),
            ),
            visibleCount,
            totalCount: s.archivos.length,
            level: "subtema" as const,
          };
        })
        .filter((f) => isTeacher || f.visibleCount > 0);
    }

    return [];
  }, [
    activeBloque,
    activeTema,
    activeTemaFlattened,
    activeSubtema,
    tree,
    isTeacher,
    normalizedQuery,
  ]);

  const currentFiles: ExplorerFileNode[] = useMemo(() => {
    if (normalizedQuery) return [];
    if (activeTemaFlattened && activeTema) {
      const files = activeTema.subtemas[0]?.archivos ?? [];
      return files.filter((f) => isTeacher || f.visible);
    }
    if (!activeSubtema) return [];
    return activeSubtema.archivos.filter((f) => isTeacher || f.visible);
  }, [
    activeTema,
    activeTemaFlattened,
    activeSubtema,
    isTeacher,
    normalizedQuery,
  ]);

  function openFolder(folder: FolderEntry) {
    if (folder.level === "bloque") {
      updatePathState(folder.id, null, null);
    } else if (folder.level === "tema") {
      updatePathState(selectedBloqueId, folder.id, null);
    } else {
      updatePathState(selectedBloqueId, selectedTemaId, folder.id);
    }
  }

  function goBack() {
    if (activeSubtema) {
      updatePathState(selectedBloqueId, selectedTemaId, null);
    } else if (activeTema) {
      updatePathState(selectedBloqueId, null, null);
    } else if (activeBloque) {
      updatePathState(null, null, null);
    }
  }

  const atRoot = !activeBloque && !activeTema && !activeSubtema;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Finder/Explorer toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={atRoot && !normalizedQuery}
            onClick={() => {
              if (normalizedQuery) {
                setQuery("");
              } else {
                goBack();
              }
            }}
            className="min-h-9 cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 sm:px-2.5"
          >
            ← Atrás
          </button>

          <nav
            aria-label="Ruta actual"
            className="flex flex-wrap items-center gap-1 text-xs font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => {
                updatePathState(null, null, null);
                setQuery("");
              }}
              className={`cursor-pointer rounded-md px-2 py-1 hover:bg-slate-200/70 ${
                atRoot ? "font-bold text-iudex-primary" : ""
              }`}
            >
              Inicio
            </button>

            {activeBloque ? (
              <>
                <span className="text-slate-400">/</span>
                <button
                  type="button"
                  onClick={() => updatePathState(activeBloque.id, null, null)}
                  className={`cursor-pointer rounded-md px-2 py-1 hover:bg-slate-200/70 ${
                    !activeTema ? "font-bold text-iudex-primary" : ""
                  }`}
                >
                  {activeBloque.tituloVisible}
                </button>
              </>
            ) : null}

            {activeTema ? (
              <>
                <span className="text-slate-400">/</span>
                <button
                  type="button"
                  onClick={() =>
                    updatePathState(
                      activeBloque?.id ?? null,
                      activeTema.id,
                      null,
                    )
                  }
                  className={`cursor-pointer rounded-md px-2 py-1 hover:bg-slate-200/70 ${
                    !activeSubtema ? "font-bold text-iudex-primary" : ""
                  }`}
                >
                  {activeTema.tituloVisible}
                </button>
              </>
            ) : null}

            {activeSubtema ? (
              <>
                <span className="text-slate-400">/</span>
                <span className="rounded-md bg-iudex-primary/10 px-2 py-1 font-bold text-iudex-primary">
                  {activeSubtema.tituloVisible}
                </span>
              </>
            ) : null}
          </nav>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar PDF, vídeo, test o tema..."
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-iudex-primary sm:min-h-0 sm:w-60 sm:flex-initial"
          />

          <div
            role="group"
            aria-label="Modo de visualización"
            className="flex shrink-0 overflow-hidden rounded-lg border border-slate-300 bg-white text-xs"
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`min-h-10 cursor-pointer px-3 py-1.5 font-medium sm:min-h-0 sm:px-2.5 ${
                viewMode === "grid"
                  ? "bg-iudex-primary text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Iconos
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`min-h-10 cursor-pointer px-3 py-1.5 font-medium sm:min-h-0 sm:px-2.5 ${
                viewMode === "list"
                  ? "bg-iudex-primary text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Lista
            </button>
          </div>
        </div>
      </div>

      {/* Main directory canvas */}
      <div className="p-3.5 sm:p-5">
        {normalizedQuery ? (
          searchMatches.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              No se encontraron archivos para «{query}».
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {searchMatches.map(({ file, breadcrumb }) => {
                const vis = fileVisual(file);
                const busy = busyIds.has(file.mazoId ?? file.id);
                const href = getItemHref(file);
                const practiceHref = getTeacherPracticeHref(file);
                return (
                  <li
                    key={file.id}
                    className="flex flex-col gap-2.5 px-3.5 py-3 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4"
                  >
                    <div className="flex min-w-0 items-start gap-3 sm:items-center">
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${vis.badgeCls}`}
                      >
                        <FileTypeIcon tipo={file.tipo} size="sm" />
                        {vis.label}
                      </span>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={href}
                          className="line-clamp-2 block text-sm font-semibold text-slate-900 hover:text-iudex-primary hover:underline sm:truncate"
                        >
                          {file.tituloVisible}
                        </Link>
                        <p className="truncate text-[11px] text-slate-500">
                          {breadcrumb}
                          {file.tipo === "formulario" &&
                          typeof file.totalPreguntas === "number"
                            ? ` · ${file.totalPreguntas} preguntas`
                            : file.tipo === "tarjetas" &&
                                typeof file.totalPreguntas === "number"
                              ? ` · ${file.totalPreguntas} tarjetas`
                              : ""}
                        </p>
                      </div>
                    </div>

                    {isTeacher ? (
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                        {practiceHref ? (
                          <Link
                            href={practiceHref}
                            className="inline-flex min-h-9 items-center rounded-lg bg-iudex-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-iudex-primary-hover sm:min-h-0 sm:py-1"
                          >
                            Hacer
                          </Link>
                        ) : null}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => toggleSingleItem(file, !file.visible)}
                          className={`min-h-9 shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:py-1 ${
                            file.visible
                              ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                              : "bg-iudex-primary text-white hover:bg-iudex-primary-hover"
                          }`}
                        >
                          {file.visible ? "Ocultar" : "Mostrar"}
                        </button>
                      </div>
                    ) : (
                      <Link
                        href={href}
                        className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg bg-iudex-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-iudex-primary-hover sm:min-h-0 sm:py-1"
                      >
                        {vis.actionLabel}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )
        ) : currentFolders.length > 0 ? (
          viewMode === "grid" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {currentFolders.map((folder) => {
                const allVisible =
                  folder.totalCount > 0 &&
                  folder.visibleCount === folder.totalCount;
                return (
                  <div
                    key={folder.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openFolder(folder)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openFolder(folder);
                      }
                    }}
                    className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-iudex-primary hover:bg-white hover:shadow-sm"
                  >
                    <div className="flex w-full flex-col items-start">
                      <div className="flex w-full items-center justify-between">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-iudex-primary shadow-2xs transition group-hover:border-iudex-primary/40 group-hover:bg-iudex-primary/5">
                          <FolderSvgIcon className="h-6 w-6" />
                        </span>
                        <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {isTeacher
                            ? `${folder.visibleCount}/${folder.totalCount} visibles`
                            : `${folder.visibleCount} archivos`}
                        </span>
                      </div>

                      <p className="mt-3 line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-iudex-primary">
                        {folder.name}
                      </p>
                    </div>

                    {isTeacher && folder.totalCount > 0 ? (
                      <div
                        className="mt-4 flex items-center justify-between border-t border-slate-200/80 pt-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-[11px] text-slate-500">
                          {allVisible
                            ? "Visible completa"
                            : folder.visibleCount > 0
                              ? "Parcialmente visible"
                              : "Oculta a alumnos"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleVisibility(
                              folder.materialIds,
                              folder.evaluacionIds,
                              !allVisible,
                              folder.mazoIds,
                            )
                          }
                          className={`min-h-9 cursor-pointer rounded-lg px-3 py-1.5 text-[11px] font-semibold transition sm:min-h-0 sm:px-2.5 sm:py-1 ${
                            allVisible
                              ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                              : "bg-iudex-primary text-white hover:bg-iudex-primary-hover"
                          }`}
                        >
                          {allVisible ? "Ocultar todo" : "Mostrar todo"}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {currentFolders.map((folder) => {
                const allVisible =
                  folder.totalCount > 0 &&
                  folder.visibleCount === folder.totalCount;
                return (
                  <li
                    key={folder.id}
                    className="flex flex-col gap-2.5 px-3.5 py-3 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4"
                  >
                    <button
                      type="button"
                      onClick={() => openFolder(folder)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-iudex-primary sm:h-8 sm:w-8">
                        <FolderSvgIcon className="h-4 w-4" />
                      </span>
                      <span className="line-clamp-2 text-sm font-semibold text-slate-900 hover:text-iudex-primary sm:truncate">
                        {folder.name}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                      <span className="text-xs text-slate-500">
                        {isTeacher
                          ? `${folder.visibleCount}/${folder.totalCount} visibles`
                          : `${folder.visibleCount} archivos`}
                      </span>
                      {isTeacher && folder.totalCount > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            void toggleVisibility(
                              folder.materialIds,
                              folder.evaluacionIds,
                              !allVisible,
                              folder.mazoIds,
                            )
                          }
                          className="min-h-9 cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:min-h-0 sm:px-2.5 sm:py-1"
                        >
                          {allVisible ? "Ocultar todo" : "Mostrar todo"}
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        ) : currentFiles.length > 0 ? (
          viewMode === "grid" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {currentFiles.map((file) => {
                const vis = fileVisual(file);
                const busy = busyIds.has(file.mazoId ?? file.id);
                const href = getItemHref(file);
                const practiceHref = getTeacherPracticeHref(file);
                const metaLabel =
                  file.tipo === "formulario" &&
                  typeof file.totalPreguntas === "number"
                    ? `${vis.label} · ${file.totalPreguntas} preguntas`
                    : file.tipo === "tarjetas" &&
                        typeof file.totalPreguntas === "number"
                      ? `${vis.label} · ${file.totalPreguntas} tarjetas`
                      : vis.label;

                if (!isTeacher) {
                  return (
                    <Link
                      key={file.id}
                      href={href}
                      className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-iudex-primary hover:shadow-sm"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${vis.tileCls}`}
                        >
                          <FileTypeIcon tipo={file.tipo} size="md" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-iudex-primary group-hover:underline">
                            {file.tituloVisible}
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-slate-500">
                            {metaLabel}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-end border-t border-slate-100 pt-3">
                        <span className="rounded-lg bg-iudex-primary px-3.5 py-1.5 text-xs font-semibold text-white transition group-hover:bg-iudex-primary-hover">
                          {vis.actionLabel}
                        </span>
                      </div>
                    </Link>
                  );
                }

                return (
                  <div
                    key={file.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                      !file.visible
                        ? "border-slate-200 bg-slate-50/70 opacity-85"
                        : "border-slate-200 bg-white hover:border-iudex-primary hover:shadow-sm"
                    }`}
                  >
                    <Link
                      href={href}
                      className="group flex flex-1 cursor-pointer items-start gap-3"
                    >
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${vis.tileCls}`}
                      >
                        <FileTypeIcon tipo={file.tipo} size="md" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-iudex-primary group-hover:underline">
                          {file.tituloVisible}
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-slate-500">
                          {metaLabel}
                        </p>
                      </div>
                    </Link>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          file.visible
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {file.visible ? "Visible" : "Oculto"}
                      </span>
                      <div className="flex items-center gap-2">
                        {practiceHref ? (
                          <Link
                            href={practiceHref}
                            className="inline-flex min-h-9 cursor-pointer items-center rounded-lg bg-iudex-primary/10 px-3 py-1.5 text-xs font-semibold text-iudex-primary hover:bg-iudex-primary hover:text-white sm:min-h-0 sm:px-2.5 sm:py-1"
                          >
                            Hacer
                          </Link>
                        ) : null}
                        <Link
                          href={href}
                          className="inline-flex min-h-9 cursor-pointer items-center px-1 text-xs font-medium text-slate-600 hover:text-iudex-primary hover:underline sm:min-h-0"
                        >
                          Ver
                        </Link>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => toggleSingleItem(file, !file.visible)}
                          className={`min-h-9 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:py-1 ${
                            file.visible
                              ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                              : "bg-iudex-primary text-white hover:bg-iudex-primary-hover"
                          }`}
                        >
                          {busy
                            ? "..."
                            : file.visible
                              ? "Ocultar"
                              : "Mostrar"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {currentFiles.map((file) => {
                const vis = fileVisual(file);
                const busy = busyIds.has(file.mazoId ?? file.id);
                const href = getItemHref(file);
                const practiceHref = getTeacherPracticeHref(file);
                return (
                  <li
                    key={file.id}
                    className="flex flex-col gap-2.5 px-3.5 py-3 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4"
                  >
                    <Link
                      href={href}
                      className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-3"
                    >
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${vis.badgeCls}`}
                      >
                        <FileTypeIcon tipo={file.tipo} size="sm" />
                        {vis.label}
                      </span>
                      <span className="line-clamp-2 text-sm font-medium text-slate-900 hover:text-iudex-primary hover:underline sm:truncate">
                        {file.tituloVisible}
                      </span>
                      {file.tipo === "formulario" &&
                      typeof file.totalPreguntas === "number" ? (
                        <span className="shrink-0 text-xs text-slate-400">
                          ({file.totalPreguntas} preg.)
                        </span>
                      ) : file.tipo === "tarjetas" &&
                        typeof file.totalPreguntas === "number" ? (
                        <span className="shrink-0 text-xs text-slate-400">
                          ({file.totalPreguntas} tarj.)
                        </span>
                      ) : null}
                    </Link>

                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 sm:gap-3">
                      {isTeacher ? (
                        <>
                          {practiceHref ? (
                            <Link
                              href={practiceHref}
                              className="inline-flex min-h-9 items-center rounded-lg bg-iudex-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-iudex-primary-hover sm:min-h-0 sm:py-1"
                            >
                              Hacer
                            </Link>
                          ) : null}
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              file.visible
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {file.visible ? "Visible" : "Oculto"}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => toggleSingleItem(file, !file.visible)}
                            className="min-h-9 cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:py-1"
                          >
                            {file.visible ? "Ocultar" : "Mostrar"}
                          </button>
                        </>
                      ) : (
                        <Link
                          href={href}
                          className="inline-flex min-h-9 w-full items-center justify-center rounded-lg bg-iudex-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-iudex-primary-hover sm:min-h-0 sm:w-auto sm:py-1"
                        >
                          {vis.actionLabel}
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <p className="py-12 text-center text-sm text-slate-500">
            {isTeacher
              ? "Esta carpeta está vacía."
              : "Todavía no hay archivos publicados en esta carpeta."}
          </p>
        )}
      </div>
    </section>
  );
}
