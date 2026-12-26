"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type {
  ExplorerBloqueNode,
  ExplorerFileNode,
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
  fileIds: string[];
  visibleCount: number;
  totalCount: number;
  level: "bloque" | "tema" | "subtema";
}

interface FlatFileMatch {
  file: ExplorerFileNode;
  breadcrumb: string;
}

function fileVisual(tipo: "pdf" | "video_hls" | "esquema") {
  if (tipo === "video_hls") {
    return {
      glyph: "▶",
      label: "Vídeo",
      badgeCls: "bg-indigo-50 text-indigo-700 border-indigo-200",
      tileCls: "bg-indigo-50 text-indigo-700",
    };
  }
  if (tipo === "esquema") {
    return {
      glyph: "◈",
      label: "Esquema",
      badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
      tileCls: "bg-amber-50 text-amber-700",
    };
  }
  return {
    glyph: "PDF",
    label: "PDF",
    badgeCls: "bg-rose-50 text-iudex-primary border-rose-200",
    tileCls: "bg-rose-50 text-iudex-primary",
  };
}

/**
 * macOS Finder / Windows Explorer style folder navigator (not an indented tree).
 * Users click into folders with a breadcrumb bar, search bar, and grid/list switch.
 * Teachers see all folders/files with instant show/hide controls; students see only visible files.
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

      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }

  const isTeacher = mode === "teacher";
  const materialHrefPrefix = isTeacher
    ? "/profesor/material"
    : "/aula/material";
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
        const target = new Set(materialIds);
        setTree((prev) =>
          prev.map((bloque) => ({
            ...bloque,
            temas: bloque.temas.map((tema) => ({
              ...tema,
              subtemas: tema.subtemas.map((sub) => ({
                ...sub,
                archivos: sub.archivos.map((file) =>
                  target.has(file.id)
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

  const activeBloque =
    tree.find((b) => b.id === selectedBloqueId) ?? null;
  const activeTema =
    activeBloque?.temas.find((t) => t.id === selectedTemaId) ?? null;
  const activeSubtema =
    activeTema?.subtemas.find((s) => s.id === selectedSubtemaId) ?? null;

  const searchMatches = useMemo<FlatFileMatch[]>(() => {
    if (!normalizedQuery) return [];
    const results: FlatFileMatch[] = [];
    for (const b of tree) {
      for (const t of b.temas) {
        for (const s of t.subtemas) {
          for (const f of s.archivos) {
            if (!isTeacher && !f.visible) continue;
            const hay =
              `${b.tituloVisible} ${t.tituloVisible} ${s.tituloVisible} ${f.tituloVisible} ${f.nombreDescarga}`.toLowerCase();
            if (hay.includes(normalizedQuery)) {
              results.push({
                file: f,
                breadcrumb: `${b.tituloVisible} / ${t.tituloVisible} / ${s.tituloVisible}`,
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
            fileIds: allFiles.map((f) => f.id),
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
            fileIds: allFiles.map((f) => f.id),
            visibleCount,
            totalCount: allFiles.length,
            level: "tema" as const,
          };
        })
        .filter((f) => isTeacher || f.visibleCount > 0);
    }

    if (!activeSubtema) {
      return activeTema.subtemas
        .map((s) => {
          const visibleCount = s.archivos.filter((f) => f.visible).length;
          return {
            id: s.id,
            name: s.tituloVisible,
            fileIds: s.archivos.map((f) => f.id),
            visibleCount,
            totalCount: s.archivos.length,
            level: "subtema" as const,
          };
        })
        .filter((f) => isTeacher || f.visibleCount > 0);
    }

    return [];
  }, [activeBloque, activeTema, activeSubtema, tree, isTeacher, normalizedQuery]);

  const currentFiles: ExplorerFileNode[] = useMemo(() => {
    if (normalizedQuery || !activeSubtema) return [];
    return activeSubtema.archivos.filter((f) => isTeacher || f.visible);
  }, [activeSubtema, isTeacher, normalizedQuery]);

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
    if (selectedSubtemaId) {
      updatePathState(selectedBloqueId, selectedTemaId, null);
    } else if (selectedTemaId) {
      updatePathState(selectedBloqueId, null, null);
    } else if (selectedBloqueId) {
      updatePathState(null, null, null);
    }
  }

  const atRoot = !selectedBloqueId && !selectedTemaId && !selectedSubtemaId;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Finder/Explorer toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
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
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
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
              className={`rounded-md px-2 py-1 hover:bg-slate-200/70 ${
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
                  className={`rounded-md px-2 py-1 hover:bg-slate-200/70 ${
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
                    updatePathState(activeBloque?.id ?? null, activeTema.id, null)
                  }
                  className={`rounded-md px-2 py-1 hover:bg-slate-200/70 ${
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

        <div className="flex items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar PDF, vídeo o tema..."
            className="w-56 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-iudex-primary"
          />

          <div
            role="group"
            aria-label="Modo de visualización"
            className="flex overflow-hidden rounded-lg border border-slate-300 bg-white text-xs"
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`px-2.5 py-1.5 font-medium ${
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
              className={`px-2.5 py-1.5 font-medium ${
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
      <div className="p-5">
        {normalizedQuery ? (
          searchMatches.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              No se encontraron archivos para «{query}».
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {searchMatches.map(({ file, breadcrumb }) => {
                const vis = fileVisual(file.tipo);
                const busy = busyIds.has(file.id);
                return (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold ${vis.badgeCls}`}
                      >
                        {vis.glyph}
                      </span>
                      <div className="min-w-0">
                        <Link
                          href={`${materialHrefPrefix}/${file.id}`}
                          className="block truncate text-sm font-semibold text-slate-900 hover:text-iudex-primary hover:underline"
                        >
                          {file.tituloVisible}
                        </Link>
                        <p className="truncate text-[11px] text-slate-500">
                          {breadcrumb}
                        </p>
                      </div>
                    </div>

                    {isTeacher ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void toggleVisibility([file.id], !file.visible)
                        }
                        className={`shrink-0 rounded-lg px-3 py-1 text-xs font-semibold ${
                          file.visible
                            ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                            : "bg-iudex-primary text-white hover:bg-iudex-primary-hover"
                        }`}
                      >
                        {file.visible ? "Ocultar" : "Mostrar"}
                      </button>
                    ) : (
                      <Link
                        href={`${materialHrefPrefix}/${file.id}`}
                        className="shrink-0 rounded-lg bg-iudex-primary px-3 py-1 text-xs font-semibold text-white hover:bg-iudex-primary-hover"
                      >
                        Abrir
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
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-iudex-primary hover:bg-white hover:shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => openFolder(folder)}
                      className="flex flex-col items-start text-left"
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-2xl">
                          📁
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
                    </button>

                    {isTeacher && folder.fileIds.length > 0 ? (
                      <div className="mt-4 flex items-center justify-between border-t border-slate-200/80 pt-3">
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
                            void toggleVisibility(folder.fileIds, !allVisible)
                          }
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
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
                    className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50"
                  >
                    <button
                      type="button"
                      onClick={() => openFolder(folder)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="text-xl">📁</span>
                      <span className="truncate text-sm font-semibold text-slate-900 hover:text-iudex-primary">
                        {folder.name}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-xs text-slate-500">
                        {isTeacher
                          ? `${folder.visibleCount}/${folder.totalCount} visibles`
                          : `${folder.visibleCount} archivos`}
                      </span>
                      {isTeacher && folder.fileIds.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            void toggleVisibility(folder.fileIds, !allVisible)
                          }
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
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
                const vis = fileVisual(file.tipo);
                const busy = busyIds.has(file.id);
                return (
                  <div
                    key={file.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                      isTeacher && !file.visible
                        ? "border-slate-200 bg-slate-50/70 opacity-85"
                        : "border-slate-200 bg-white hover:border-iudex-primary hover:shadow-sm"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${vis.tileCls}`}
                      >
                        {vis.glyph}
                      </span>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`${materialHrefPrefix}/${file.id}`}
                          className="line-clamp-2 text-sm font-semibold text-slate-900 hover:text-iudex-primary hover:underline"
                        >
                          {file.tituloVisible}
                        </Link>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {vis.label}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      {isTeacher ? (
                        <>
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
                            <Link
                              href={`${materialHrefPrefix}/${file.id}`}
                              className="text-xs font-medium text-slate-600 hover:text-iudex-primary hover:underline"
                            >
                              Ver
                            </Link>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void toggleVisibility([file.id], !file.visible)
                              }
                              className={`rounded-lg px-3 py-1 text-xs font-semibold transition disabled:opacity-50 ${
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
                        </>
                      ) : (
                        <Link
                          href={`${materialHrefPrefix}/${file.id}`}
                          className="ml-auto rounded-lg bg-iudex-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-iudex-primary-hover"
                        >
                          Abrir {vis.label}
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {currentFiles.map((file) => {
                const vis = fileVisual(file.tipo);
                const busy = busyIds.has(file.id);
                return (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold ${vis.badgeCls}`}
                      >
                        {vis.glyph}
                      </span>
                      <Link
                        href={`${materialHrefPrefix}/${file.id}`}
                        className="truncate text-sm font-medium text-slate-900 hover:text-iudex-primary hover:underline"
                      >
                        {file.tituloVisible}
                      </Link>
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
                            {file.visible ? "Visible" : "Oculto"}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void toggleVisibility([file.id], !file.visible)
                            }
                            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            {file.visible ? "Ocultar" : "Mostrar"}
                          </button>
                        </>
                      ) : (
                        <Link
                          href={`${materialHrefPrefix}/${file.id}`}
                          className="rounded-lg bg-iudex-primary px-3 py-1 text-xs font-semibold text-white hover:bg-iudex-primary-hover"
                        >
                          Abrir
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
