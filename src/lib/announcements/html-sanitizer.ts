import sanitizeHtml from "sanitize-html";

export const ANNOUNCEMENT_ALLOWED_TAGS = [
  "p",
  "br",
  "h1",
  "h2",
  "h3",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "ul",
  "ol",
  "li",
  "a",
  "img",
  "blockquote",
  "hr",
] as const;

export const ANNOUNCEMENT_ALLOWED_ATTRIBUTES = [
  "href",
  "target",
  "rel",
  "src",
  "alt",
] as const;

const INTERNAL_AVISO_IMAGE_RE =
  /^\/api\/avisos\/archivos\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function isSafeLinkHref(rawHref: string): boolean {
  const trimmed = rawHref.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

export function isSafeImageSrc(rawSrc: string): boolean {
  const trimmed = rawSrc.trim();
  if (!trimmed) return false;
  if (INTERNAL_AVISO_IMAGE_RE.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Strictly sanitizes rich-text announcement HTML on the server as defense in depth.
 * Preserves headings (H1-H3), text styles (bold, italic, underline, strike), lists,
 * validated hyperlinks, and authenticated inline images while stripping all XSS vectors.
 */
export function sanitizeAnnouncementHtml(rawHtml: string): string {
  const cleaned = sanitizeHtml(rawHtml, {
    allowedTags: [...ANNOUNCEMENT_ALLOWED_TAGS],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      a: ["http", "https", "mailto"],
      img: ["https"],
    },
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    transformTags: {
      a: (_tagName, attribs): sanitizeHtml.Tag => {
        const href = attribs.href?.trim() ?? "";
        if (!isSafeLinkHref(href)) {
          return { tagName: "span", attribs: {} };
        }
        return {
          tagName: "a",
          attribs: {
            href,
            target: "_blank",
            rel: "noopener noreferrer",
          },
        };
      },
      img: (_tagName, attribs): sanitizeHtml.Tag => {
        const src = attribs.src?.trim() ?? "";
        if (!isSafeImageSrc(src)) {
          return { tagName: "span", attribs: {} };
        }
        const safeAttribs: Record<string, string> = { src };
        if (attribs.alt?.trim()) {
          safeAttribs.alt = attribs.alt.trim().slice(0, 200);
        } else {
          safeAttribs.alt = "Imagen adjunta al aviso";
        }
        return {
          tagName: "img",
          attribs: safeAttribs,
        };
      },
    },
    exclusiveFilter: (frame) => {
      if (frame.tag === "span" && !frame.text.trim()) {
        return true;
      }
      return false;
    },
  });

  return cleaned.trim();
}

/**
 * Checks whether sanitized announcement HTML contains real text or at least one inline image.
 */
export function hasMeaningfulAnnouncementContent(
  sanitizedHtml: string,
): boolean {
  if (/<img\s[^>]*src=/i.test(sanitizedHtml)) {
    return true;
  }
  const textOnly = sanitizedHtml
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .trim();
  return textOnly.length > 0;
}

/**
 * Extracts all internal `/api/avisos/archivos/<uuid>` IDs referenced by `<img>` tags.
 */
export function extractInlineImageIdsFromHtml(sanitizedHtml: string): string[] {
  const ids = new Set<string>();
  const re =
    /src=["']\/api\/avisos\/archivos\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})["']/gi;
  let match: RegExpExecArray | null = re.exec(sanitizedHtml);
  while (match !== null) {
    if (match[1]) {
      ids.add(match[1].toLowerCase());
    }
    match = re.exec(sanitizedHtml);
  }
  return [...ids];
}
