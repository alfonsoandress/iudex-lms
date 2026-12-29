"use client";

import Link from "next/link";
import { useId, useMemo, useRef, useState } from "react";
import { RichTextAnnouncementEditor } from "./RichTextAnnouncementEditor";
import { SanitizedHtmlContent } from "./SanitizedHtmlContent";

export interface SerializedAnnouncementAttachment {
  id: string;
  nombreOriginal: string;
  mimeType: string;
  tamanoBytes: number;
  url: string;
  creadoEn: string;
}

export interface SerializedAnnouncementItem {
  id: string;
  titulo: string;
  contenidoHtml: string;
  autorId: string;
  autorNombre: string;
  creadoEn: string;
  actualizadoEn: string;
  editado: boolean;
  adjuntos: SerializedAnnouncementAttachment[];
}

export interface AnnouncementsBoardClientProps {
  canManage: boolean;
  initialAnnouncements: SerializedAnnouncementItem[];
  mode?: "embedded" | "full";
  fullHistoryHref?: string;
}

const EMBEDDED_PREVIEW_LIMIT = 5;

function formatMadridDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

function fileBadgeLabel(mimeType: string, fileName: string): string {
  const lower = fileName.toLowerCase();
  if (mimeType === "application/pdf" || lower.endsWith(".pdf")) return "PDF";
  if (lower.endsWith(".docx") || lower.endsWith(".doc") || lower.endsWith(".odt"))
    return "DOC";
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".csv"))
    return "HOJA";
  if (lower.endsWith(".pptx") || lower.endsWith(".ppt")) return "PRES";
  if (lower.endsWith(".zip")) return "ZIP";
  if (mimeType.startsWith("image/")) return "IMG";
  return "ARCHIVO";
}

function MegaphoneIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m3 11 18-5v12L3 13v-2Z" />
      <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
    </svg>
  );
}

function PaperclipIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  );
}

function DownloadIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

/**
 * Moodle-style Announcements Board placed above the File Explorer (embedded mode)
 * and on the dedicated full course history page (full mode).
 * Teachers can compose/edit with the WYSIWYG editor, upload inline images and
 * downloadable attachments, and delete announcements with native <dialog> confirmation.
 */
export function AnnouncementsBoardClient({
  canManage,
  initialAnnouncements,
  mode = "embedded",
  fullHistoryHref,
}: AnnouncementsBoardClientProps) {
  const [announcements, setAnnouncements] =
    useState<SerializedAnnouncementItem[]>(initialAnnouncements);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorResetKey, setEditorResetKey] = useState(0);

  const [titulo, setTitulo] = useState("");
  const [contenidoHtml, setContenidoHtml] = useState("");
  const [attachments, setAttachments] = useState<
    SerializedAnnouncementAttachment[]
  >([]);

  const [submitting, setSubmitting] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAllEmbedded, setShowAllEmbedded] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  function toggleAnnouncement(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const [pendingDelete, setPendingDelete] =
    useState<SerializedAnnouncementItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);
  const titleInputId = useId();
  const deleteDialogTitleId = useId();

  async function refreshAnnouncements() {
    const res = await fetch("/api/avisos", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as {
        avisos: SerializedAnnouncementItem[];
      };
      setAnnouncements(data.avisos);
    }
  }

  function openNewComposer() {
    setEditingId(null);
    setTitulo("");
    setContenidoHtml("");
    setAttachments([]);
    setFormError(null);
    setFeedback(null);
    setEditorResetKey((k) => k + 1);
    setComposerOpen(true);
  }

  function openEditComposer(item: SerializedAnnouncementItem) {
    setEditingId(item.id);
    setTitulo(item.titulo);
    setContenidoHtml(item.contenidoHtml);
    setAttachments(item.adjuntos);
    setFormError(null);
    setFeedback(null);
    setEditorResetKey((k) => k + 1);
    setComposerOpen(true);
  }

  function closeComposer() {
    setComposerOpen(false);
    setEditingId(null);
    setFormError(null);
  }

  async function uploadFile(
    file: File,
    tipoUso: "imagen_inline" | "adjunto",
  ): Promise<SerializedAnnouncementAttachment | null> {
    setFormError(null);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("tipoUso", tipoUso);

    const res = await fetch("/api/avisos/archivos", {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      let msg = "No se pudo subir el archivo. Comprueba el formato y tamaño.";
      try {
        const errData = (await res.json()) as { message?: string };
        if (errData.message) msg = errData.message;
      } catch {
        // Fallback message
      }
      setFormError(msg);
      return null;
    }

    const data = (await res.json()) as {
      archivo: SerializedAnnouncementAttachment;
    };
    return data.archivo;
  }

  async function handleUploadInlineImage(file: File) {
    const uploaded = await uploadFile(file, "imagen_inline");
    if (!uploaded) return null;
    return { url: uploaded.url, nombreOriginal: uploaded.nombreOriginal };
  }

  async function handleAttachmentsPicked(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    setUploadingAttachment(true);
    try {
      for (const file of files) {
        const uploaded = await uploadFile(file, "adjunto");
        if (uploaded) {
          setAttachments((prev) => [...prev, uploaded]);
        }
      }
    } finally {
      setUploadingAttachment(false);
    }
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFeedback(null);

    if (titulo.trim().length < 2) {
      setFormError("Escribe un título de al menos 2 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        titulo: titulo.trim(),
        contenidoHtml,
        adjuntoIds: attachments.map((a) => a.id),
      };

      const url = editingId
        ? `/api/avisos/${encodeURIComponent(editingId)}`
        : "/api/avisos";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let msg = "No se pudo guardar el aviso. Revisa el título y el contenido.";
        try {
          const errData = (await res.json()) as { message?: string };
          if (errData.message) msg = errData.message;
        } catch {
          // Fallback message
        }
        setFormError(msg);
        return;
      }

      await refreshAnnouncements();
      setFeedback(
        editingId
          ? "Aviso actualizado correctamente."
          : "Aviso publicado en el tablón.",
      );
      setComposerOpen(false);
      setEditingId(null);
      setTitulo("");
      setContenidoHtml("");
      setAttachments([]);
    } finally {
      setSubmitting(false);
    }
  }

  function requestDelete(item: SerializedAnnouncementItem) {
    setPendingDelete(item);
    deleteDialogRef.current?.showModal();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setFormError(null);
    try {
      const res = await fetch(
        `/api/avisos/${encodeURIComponent(pendingDelete.id)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setAnnouncements((prev) =>
          prev.filter((a) => a.id !== pendingDelete.id),
        );
        if (editingId === pendingDelete.id) {
          closeComposer();
        }
        setFeedback("Aviso eliminado del tablón.");
      }
    } finally {
      setDeleting(false);
      setPendingDelete(null);
      deleteDialogRef.current?.close();
    }
  }

  const filteredAnnouncements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return announcements;
    return announcements.filter((a) => {
      const plainBody = a.contenidoHtml.replace(/<[^>]+>/g, " ").toLowerCase();
      const attNames = a.adjuntos
        .map((f) => f.nombreOriginal.toLowerCase())
        .join(" ");
      return (
        a.titulo.toLowerCase().includes(q) ||
        plainBody.includes(q) ||
        attNames.includes(q)
      );
    });
  }, [announcements, searchQuery]);

  const visibleAnnouncements =
    mode === "embedded" && !showAllEmbedded
      ? filteredAnnouncements.slice(0, EMBEDDED_PREVIEW_LIMIT)
      : filteredAnnouncements;

  const hasHiddenEmbedded =
    mode === "embedded" &&
    !showAllEmbedded &&
    filteredAnnouncements.length > EMBEDDED_PREVIEW_LIMIT;

  return (
    <div className="space-y-4">
      {/* Header card bar */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-iudex-primary/10 text-iudex-primary">
              <MegaphoneIcon className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Tablón de Anuncios
                </h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                  {announcements.length}{" "}
                  {announcements.length === 1 ? "aviso" : "avisos"}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {canManage
                  ? "Publica avisos con formato enriquecido, imágenes y archivos descargables para todo el alumnado."
                  : "Avisos oficiales, novedades del temario y comunicados publicados por el preparador."}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {mode === "full" ? (
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar aviso o adjunto..."
                className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-iudex-primary sm:min-h-0 sm:w-56"
              />
            ) : fullHistoryHref && announcements.length > 0 ? (
              <Link
                href={fullHistoryHref}
                className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-iudex-primary sm:min-h-0"
              >
                Ver historial completo →
              </Link>
            ) : null}

            {canManage ? (
              composerOpen ? (
                <button
                  type="button"
                  onClick={closeComposer}
                  className="min-h-10 cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:min-h-0"
                >
                  Cerrar editor
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openNewComposer}
                  className="min-h-10 cursor-pointer rounded-lg bg-iudex-primary px-4 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-iudex-primary-hover sm:min-h-0"
                >
                  + Nuevo aviso
                </button>
              )
            ) : null}
          </div>
        </div>

        {/* Teacher WYSIWYG Composer (Create / Edit) */}
        {canManage && composerOpen ? (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 border-b border-slate-200 bg-slate-50/60 p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold tracking-wider text-iudex-primary uppercase">
                {editingId ? "Editando aviso publicado" : "Redactar nuevo aviso"}
              </p>
              {editingId ? (
                <button
                  type="button"
                  onClick={openNewComposer}
                  className="cursor-pointer text-xs font-medium text-slate-500 hover:text-iudex-primary hover:underline"
                >
                  Crear uno nuevo en su lugar
                </button>
              ) : null}
            </div>

            <div>
              <label
                htmlFor={titleInputId}
                className="block text-xs font-semibold text-slate-700"
              >
                Título del aviso
              </label>
              <input
                id={titleInputId}
                type="text"
                required
                maxLength={200}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej. Actualización del Tema 12 y fecha de próximo simulacro"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-iudex-primary focus:ring-2 focus:ring-iudex-primary/15"
              />
            </div>

            <div>
              <span className="mb-1 block text-xs font-semibold text-slate-700">
                Contenido del mensaje
              </span>
              <RichTextAnnouncementEditor
                key={`${editingId ?? "new"}-${editorResetKey}`}
                initialHtml={contenidoHtml}
                onChangeHtml={setContenidoHtml}
                onUploadInlineImage={handleUploadInlineImage}
                disabled={submitting}
              />
            </div>

            {/* Downloadable Attachments */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Archivos adjuntos descargables
                  </p>
                  <p className="text-[11px] text-slate-500">
                    PDF, Word, Excel, PowerPoint, TXT, CSV, ZIP o imágenes (máx.
                    15 MB por archivo).
                  </p>
                </div>

                <button
                  type="button"
                  disabled={uploadingAttachment || submitting}
                  onClick={() => attachmentInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-iudex-primary hover:text-iudex-primary disabled:opacity-50"
                >
                  <PaperclipIcon className="h-3.5 w-3.5" />
                  {uploadingAttachment
                    ? "Subiendo adjunto..."
                    : "Adjuntar archivo"}
                </button>
                <input
                  ref={attachmentInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.txt,.csv,.zip,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => void handleAttachmentsPicked(e)}
                />
              </div>

              {attachments.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {attachments.map((att) => (
                    <li
                      key={att.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 rounded bg-iudex-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-iudex-primary">
                          {fileBadgeLabel(att.mimeType, att.nombreOriginal)}
                        </span>
                        <span className="truncate font-medium text-slate-800">
                          {att.nombreOriginal}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-500">
                          ({formatBytes(att.tamanoBytes)})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAttachment(att.id)}
                        aria-label={`Quitar adjunto ${att.nombreOriginal}`}
                        className="shrink-0 cursor-pointer rounded px-2 py-0.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        Quitar
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {formError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {formError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={closeComposer}
                className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || uploadingAttachment}
                className="cursor-pointer rounded-xl bg-iudex-primary px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-iudex-primary-hover disabled:opacity-50"
              >
                {submitting
                  ? editingId
                    ? "Guardando..."
                    : "Publicando..."
                  : editingId
                    ? "Guardar cambios"
                    : "Publicar"}
              </button>
            </div>
          </form>
        ) : null}

        {feedback ? (
          <div
            role="status"
            className="border-b border-emerald-200 bg-emerald-50 px-5 py-2.5 text-xs font-medium text-emerald-800"
          >
            {feedback}
          </div>
        ) : null}

        {/* Chronological Announcements Feed */}
        {visibleAnnouncements.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-600">
              {searchQuery.trim()
                ? `No se encontraron avisos que coincidan con «${searchQuery}».`
                : "Todavía no hay avisos publicados en el tablón."}
            </p>
            {canManage && !composerOpen && !searchQuery.trim() ? (
              <button
                type="button"
                onClick={openNewComposer}
                className="mt-3 cursor-pointer rounded-lg bg-iudex-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-iudex-primary-hover"
              >
                Publicar el primer aviso
              </button>
            ) : null}
          </div>
        ) : (
          <ol className="divide-y divide-slate-200">
            {visibleAnnouncements.map((aviso) => {
              const isExpanded = expandedIds.has(aviso.id);
              const bodyId = `aviso-body-${aviso.id}`;
              return (
                <li key={aviso.id}>
                  <article>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={bodyId}
                      onClick={() => toggleAnnouncement(aviso.id)}
                      className={`group flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition sm:gap-4 sm:px-5 ${
                        isExpanded
                          ? "bg-iudex-primary/[0.04]"
                          : "hover:bg-slate-50/80"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full transition-colors ${
                            isExpanded
                              ? "bg-iudex-primary"
                              : "bg-iudex-accent group-hover:bg-iudex-primary"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-iudex-primary sm:truncate sm:text-[15px]">
                            {aviso.titulo}
                          </h3>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span className="font-semibold text-iudex-primary">
                              {aviso.autorNombre}
                            </span>
                            <span aria-hidden="true">·</span>
                            <time dateTime={aviso.creadoEn}>
                              Publicado el {formatMadridDateTime(aviso.creadoEn)}
                            </time>
                            {aviso.editado ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                  Editado{" "}
                                  {formatMadridDateTime(aviso.actualizadoEn)}
                                </span>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        {aviso.adjuntos.length > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                            <PaperclipIcon className="h-3 w-3 text-iudex-primary" />
                            {aviso.adjuntos.length}
                          </span>
                        ) : null}
                        <span className="hidden text-xs font-semibold text-iudex-primary sm:inline">
                          {isExpanded ? "Ocultar" : "Leer aviso"}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-transform group-hover:border-iudex-primary/40 group-hover:text-iudex-primary ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                        >
                          ▾
                        </span>
                      </div>
                    </button>

                    {isExpanded ? (
                      <div
                        id={bodyId}
                        className="space-y-4 border-t border-slate-100 bg-slate-50/40 px-4 py-4 sm:px-8 sm:py-5"
                      >
                        {/* Full Rich HTML Content */}
                        <SanitizedHtmlContent
                          html={aviso.contenidoHtml}
                          className="text-sm text-slate-800"
                        />

                        {/* Downloadable Attachments */}
                        {aviso.adjuntos.length > 0 ? (
                          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
                              <PaperclipIcon className="h-3.5 w-3.5 text-iudex-primary" />
                              Archivos adjuntos ({aviso.adjuntos.length})
                            </p>
                            <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                              {aviso.adjuntos.map((adj) => (
                                <li key={adj.id} className="min-w-0">
                                  <a
                                    href={`${adj.url}?download=1`}
                                    download={adj.nombreOriginal}
                                    className="inline-flex min-h-10 w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-iudex-primary hover:bg-white hover:text-iudex-primary sm:min-h-0 sm:w-auto"
                                  >
                                    <span className="shrink-0 rounded bg-iudex-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-iudex-primary">
                                      {fileBadgeLabel(
                                        adj.mimeType,
                                        adj.nombreOriginal,
                                      )}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate sm:max-w-[240px]">
                                      {adj.nombreOriginal}
                                    </span>
                                    <span className="shrink-0 text-[11px] font-normal text-slate-500">
                                      ({formatBytes(adj.tamanoBytes)})
                                    </span>
                                    <DownloadIcon className="h-3.5 w-3.5 shrink-0 text-iudex-primary" />
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {/* Teacher Edit / Delete controls */}
                        {canManage ? (
                          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/70 pt-3">
                            <button
                              type="button"
                              onClick={() => openEditComposer(aviso)}
                              className="min-h-10 cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-iudex-primary hover:text-iudex-primary sm:min-h-0"
                            >
                              Editar aviso
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDelete(aviso)}
                              className="min-h-10 cursor-pointer rounded-lg border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 sm:min-h-0"
                            >
                              Eliminar aviso
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                </li>
              );
            })}
          </ol>
        )}

        {/* Footer bar for expanding embedded preview or viewing full history */}
        {hasHiddenEmbedded ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-xs">
            <span className="text-slate-500">
              Mostrando los {EMBEDDED_PREVIEW_LIMIT} avisos más recientes de{" "}
              {filteredAnnouncements.length}.
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowAllEmbedded(true)}
                className="cursor-pointer font-semibold text-iudex-primary hover:underline"
              >
                Mostrar todos aquí
              </button>
              {fullHistoryHref ? (
                <Link
                  href={fullHistoryHref}
                  className="font-semibold text-slate-700 hover:text-iudex-primary hover:underline"
                >
                  Abrir historial completo →
                </Link>
              ) : null}
            </div>
          </div>
        ) : mode === "embedded" &&
          showAllEmbedded &&
          filteredAnnouncements.length > EMBEDDED_PREVIEW_LIMIT ? (
          <div className="flex justify-end border-t border-slate-100 bg-slate-50/60 px-5 py-2.5 text-xs">
            <button
              type="button"
              onClick={() => setShowAllEmbedded(false)}
              className="cursor-pointer font-semibold text-slate-600 hover:text-iudex-primary hover:underline"
            >
              Ver menos avisos
            </button>
          </div>
        ) : null}
      </div>

      {/* Native <dialog> modal confirmation for destructive delete (Modern Web Guidance) */}
      {canManage ? (
        <dialog
          ref={deleteDialogRef}
          aria-labelledby={deleteDialogTitleId}
          className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl sm:p-6"
        >
          <h1
            id={deleteDialogTitleId}
            className="text-base font-bold text-slate-900"
          >
            ¿Eliminar este aviso?
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Se eliminará permanentemente{" "}
            <strong className="text-slate-900">
              {pendingDelete?.titulo ?? "este aviso"}
            </strong>{" "}
            junto con sus imágenes y archivos adjuntos. Esta acción no se puede
            deshacer.
          </p>
          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              autoFocus
              disabled={deleting}
              onClick={() => {
                setPendingDelete(null);
                deleteDialogRef.current?.close();
              }}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void confirmDelete()}
              className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? "Eliminando..." : "Eliminar aviso"}
            </button>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}
