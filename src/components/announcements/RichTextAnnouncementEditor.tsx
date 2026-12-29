"use client";

import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useId, useRef, useState } from "react";

export interface RichTextAnnouncementEditorProps {
  initialHtml: string;
  onChangeHtml: (html: string) => void;
  onUploadInlineImage: (file: File) => Promise<{
    url: string;
    nombreOriginal: string;
  } | null>;
  disabled?: boolean;
}

type BlockLevel = "paragraph" | "h1" | "h2" | "h3";

/**
 * TipTap/ProseMirror WYSIWYG editor for teacher announcements with top toolbar:
 * text styles (bold, italic, underline, strike), headings (P, H1-H3), bulleted
 * & numbered lists, modal hyperlink insertion, and direct inline image upload.
 */
export function RichTextAnnouncementEditor({
  initialHtml,
  onChangeHtml,
  onUploadInlineImage,
  disabled = false,
}: RichTextAnnouncementEditorProps) {
  const [uploadingImage, setUploadingImage] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkText, setLinkText] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [, setSelectionTick] = useState(0);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const linkDialogRef = useRef<HTMLDialogElement | null>(null);
  const linkDialogTitleId = useId();

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
          HTMLAttributes: {
            rel: "noopener noreferrer",
            target: "_blank",
          },
        },
        underline: {},
      }),
      Image.configure({
        allowBase64: false,
        inline: false,
      }),
      Placeholder.configure({
        placeholder:
          "Escribe aquí el cuerpo del aviso: puedes usar encabezados, negritas, listas, enlaces o subir imágenes...",
      }),
    ],
    content: initialHtml || "",
    editable: !disabled,
    editorProps: {
      attributes: {
        class:
          "announcement-prose min-h-[200px] px-4 py-3.5 text-sm text-slate-900 outline-none",
        "aria-label": "Contenido del aviso",
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChangeHtml(ed.getHTML());
    },
    onSelectionUpdate: () => {
      setSelectionTick((t) => t + 1);
    },
    onTransaction: () => {
      setSelectionTick((t) => t + 1);
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [disabled, editor]);

  const currentBlockLevel: BlockLevel = editor?.isActive("heading", { level: 1 })
    ? "h1"
    : editor?.isActive("heading", { level: 2 })
      ? "h2"
      : editor?.isActive("heading", { level: 3 })
        ? "h3"
        : "paragraph";

  function handleBlockChange(level: BlockLevel) {
    if (!editor) return;
    if (level === "paragraph") {
      editor.chain().focus().setParagraph().run();
    } else if (level === "h1") {
      editor.chain().focus().setHeading({ level: 1 }).run();
    } else if (level === "h2") {
      editor.chain().focus().setHeading({ level: 2 }).run();
    } else if (level === "h3") {
      editor.chain().focus().setHeading({ level: 3 }).run();
    }
  }

  function openLinkDialog() {
    if (!editor) return;
    const prevHref = (editor.getAttributes("link").href as string | undefined) ?? "";
    const { from, to } = editor.state.selection;
    const selectedText = editor.state.doc.textBetween(from, to, " ");
    setLinkUrl(prevHref);
    setLinkText(selectedText);
    setLinkError(null);
    linkDialogRef.current?.showModal();
  }

  function applyLink() {
    if (!editor) return;

    const raw = linkUrl.trim();
    if (!raw) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      linkDialogRef.current?.close();
      return;
    }

    const normalized =
      raw.startsWith("http://") ||
      raw.startsWith("https://") ||
      raw.startsWith("mailto:")
        ? raw
        : `https://${raw}`;

    try {
      const parsed = new URL(normalized);
      if (
        parsed.protocol !== "https:" &&
        parsed.protocol !== "http:" &&
        parsed.protocol !== "mailto:"
      ) {
        setLinkError("Usa un enlace http://, https:// o mailto: válido.");
        return;
      }
    } catch {
      setLinkError("Introduce una dirección URL válida.");
      return;
    }

    const { from, to } = editor.state.selection;
    const hasSelection = to > from;
    const customText = linkText.trim();

    if (!hasSelection && customText) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: customText,
          marks: [{ type: "link", attrs: { href: normalized } }],
        })
        .run();
    } else if (!hasSelection) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: normalized,
          marks: [{ type: "link", attrs: { href: normalized } }],
        })
        .run();
    } else {
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink({ href: normalized })
        .run();
    }

    linkDialogRef.current?.close();
  }

  async function handleImagePicked(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !editor) return;

    setUploadingImage(true);
    try {
      const uploaded = await onUploadInlineImage(file);
      if (uploaded) {
        editor
          .chain()
          .focus()
          .setImage({ src: uploaded.url, alt: uploaded.nombreOriginal })
          .run();
      }
    } finally {
      setUploadingImage(false);
    }
  }

  function toolbarBtnClass(active: boolean) {
    return `inline-flex h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg border px-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 sm:h-8 sm:min-w-8 ${
      active
        ? "border-iudex-primary bg-iudex-primary text-white shadow-2xs"
        : "border-transparent bg-transparent text-slate-700 hover:border-slate-200 hover:bg-white hover:text-slate-950"
    }`;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-iudex-primary focus-within:ring-2 focus-within:ring-iudex-primary/15">
      {/* Top WYSIWYG Toolbar */}
      <div
        role="toolbar"
        aria-label="Herramientas de formato del aviso"
        className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-2.5 py-2 sm:gap-1"
      >
        {/* Text hierarchy selector */}
        <select
          aria-label="Jerarquía y tamaño de texto"
          disabled={disabled || !editor}
          value={currentBlockLevel}
          onChange={(e) => handleBlockChange(e.target.value as BlockLevel)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-iudex-primary disabled:opacity-50 sm:h-8"
        >
          <option value="paragraph">Párrafo normal</option>
          <option value="h1">Encabezado 1</option>
          <option value="h2">Encabezado 2</option>
          <option value="h3">Encabezado 3</option>
        </select>

        <span aria-hidden="true" className="mx-1 h-5 w-px bg-slate-200" />

        {/* Basic styles: Bold, Italic, Underline, Strike */}
        <button
          type="button"
          title="Negrita (Ctrl/Cmd+B)"
          aria-label="Negrita"
          aria-pressed={Boolean(editor?.isActive("bold"))}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBold().run()}
          className={toolbarBtnClass(Boolean(editor?.isActive("bold")))}
        >
          <strong className="font-extrabold">B</strong>
        </button>

        <button
          type="button"
          title="Cursiva (Ctrl/Cmd+I)"
          aria-label="Cursiva"
          aria-pressed={Boolean(editor?.isActive("italic"))}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          className={toolbarBtnClass(Boolean(editor?.isActive("italic")))}
        >
          <em className="font-serif italic">I</em>
        </button>

        <button
          type="button"
          title="Subrayado (Ctrl/Cmd+U)"
          aria-label="Subrayado"
          aria-pressed={Boolean(editor?.isActive("underline"))}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
          className={toolbarBtnClass(Boolean(editor?.isActive("underline")))}
        >
          <span className="underline">U</span>
        </button>

        <button
          type="button"
          title="Tachado"
          aria-label="Tachado"
          aria-pressed={Boolean(editor?.isActive("strike"))}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleStrike().run()}
          className={toolbarBtnClass(Boolean(editor?.isActive("strike")))}
        >
          <span className="line-through">S</span>
        </button>

        <span aria-hidden="true" className="mx-1 h-5 w-px bg-slate-200" />

        {/* Lists: Bulleted & Numbered */}
        <button
          type="button"
          title="Lista con viñetas"
          aria-label="Lista con viñetas"
          aria-pressed={Boolean(editor?.isActive("bulletList"))}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          className={toolbarBtnClass(Boolean(editor?.isActive("bulletList")))}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
          >
            <line x1="9" y1="6" x2="20" y2="6" />
            <line x1="9" y1="12" x2="20" y2="12" />
            <line x1="9" y1="18" x2="20" y2="18" />
            <circle cx="4.5" cy="6" r="1" fill="currentColor" />
            <circle cx="4.5" cy="12" r="1" fill="currentColor" />
            <circle cx="4.5" cy="18" r="1" fill="currentColor" />
          </svg>
        </button>

        <button
          type="button"
          title="Lista numerada"
          aria-label="Lista numerada"
          aria-pressed={Boolean(editor?.isActive("orderedList"))}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          className={toolbarBtnClass(Boolean(editor?.isActive("orderedList")))}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
          >
            <line x1="10" y1="6" x2="20" y2="6" />
            <line x1="10" y1="12" x2="20" y2="12" />
            <line x1="10" y1="18" x2="20" y2="18" />
            <path d="M4 6h1v4" />
            <path d="M4 10h2" />
            <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
          </svg>
        </button>

        <span aria-hidden="true" className="mx-1 h-5 w-px bg-slate-200" />

        {/* Hyperlink */}
        <button
          type="button"
          title="Insertar o editar enlace"
          aria-label="Insertar enlace"
          aria-pressed={Boolean(editor?.isActive("link"))}
          disabled={disabled || !editor}
          onClick={openLinkDialog}
          className={`${toolbarBtnClass(Boolean(editor?.isActive("link")))} gap-1`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-3.5 w-3.5"
          >
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
          <span>Enlace</span>
        </button>

        {editor?.isActive("link") ? (
          <button
            type="button"
            title="Quitar enlace"
            aria-label="Quitar enlace"
            disabled={disabled}
            onClick={() => editor.chain().focus().unsetLink().run()}
            className="inline-flex h-8 cursor-pointer items-center rounded-lg px-2 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            Quitar
          </button>
        ) : null}

        {/* Inline image upload */}
        <button
          type="button"
          title="Subir e insertar imagen en el cuerpo del mensaje"
          aria-label="Insertar imagen"
          disabled={disabled || !editor || uploadingImage}
          onClick={() => imageInputRef.current?.click()}
          className={`${toolbarBtnClass(false)} gap-1`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-3.5 w-3.5"
          >
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <circle cx="8.5" cy="9.5" r="1.5" />
            <path d="m21 15-5-5L5 20" />
          </svg>
          <span>{uploadingImage ? "Subiendo..." : "Imagen"}</span>
        </button>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => void handleImagePicked(e)}
        />

        <span aria-hidden="true" className="mx-1 h-5 w-px bg-slate-200" />

        {/* Undo / Redo */}
        <button
          type="button"
          title="Deshacer (Ctrl/Cmd+Z)"
          aria-label="Deshacer"
          disabled={disabled || !editor || !editor.can().undo()}
          onClick={() => editor?.chain().focus().undo().run()}
          className={toolbarBtnClass(false)}
        >
          ↶
        </button>
        <button
          type="button"
          title="Rehacer"
          aria-label="Rehacer"
          disabled={disabled || !editor || !editor.can().redo()}
          onClick={() => editor?.chain().focus().redo().run()}
          className={toolbarBtnClass(false)}
        >
          ↷
        </button>
      </div>

      {/* Editable canvas */}
      <EditorContent editor={editor} />

      {/* Native <dialog> modal for inserting/editing hyperlinks (no nested <form>) */}
      <dialog
        ref={linkDialogRef}
        aria-labelledby={linkDialogTitleId}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl sm:p-6"
      >
        <h1 id={linkDialogTitleId} className="text-base font-bold text-slate-900">
          Insertar enlace
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Añade una dirección web (https://...) o un correo (mailto:...).
        </p>

        <div
          className="mt-4 space-y-3"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              applyLink();
            }
          }}
        >
          <div>
            <label
              htmlFor={`${linkDialogTitleId}-url`}
              className="block text-xs font-semibold text-slate-700"
            >
              URL del enlace
            </label>
            <input
              id={`${linkDialogTitleId}-url`}
              type="text"
              autoFocus
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                setLinkError(null);
              }}
              placeholder="https://www.boe.es/..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
            />
          </div>

          <div>
            <label
              htmlFor={`${linkDialogTitleId}-text`}
              className="block text-xs font-semibold text-slate-700"
            >
              Texto visible (opcional si ya seleccionaste texto)
            </label>
            <input
              id={`${linkDialogTitleId}-text`}
              type="text"
              value={linkText}
              onChange={(e) => setLinkText(e.target.value)}
              placeholder="Consultar convocatoria oficial"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-iudex-primary"
            />
          </div>

          {linkError ? (
            <p role="alert" className="text-xs font-medium text-red-700">
              {linkError}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => linkDialogRef.current?.close()}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={applyLink}
              className="cursor-pointer rounded-lg bg-iudex-primary px-4 py-2 text-xs font-semibold text-white hover:bg-iudex-primary-hover"
            >
              Aplicar enlace
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
