"use client";

import { useEffect, useRef } from "react";
import {
  ANNOUNCEMENT_ALLOWED_ATTRIBUTES,
  ANNOUNCEMENT_ALLOWED_TAGS,
} from "@/lib/announcements/html-sanitizer";

interface NativeSanitizerElement extends HTMLElement {
  setHTML?: (
    html: string,
    options?: {
      sanitizer?: {
        elements?: readonly string[];
        attributes?: readonly string[];
      };
    },
  ) => void;
}

let domPurifyPromise: Promise<{
  sanitize: (dirty: string, cfg?: Record<string, unknown>) => string;
}> | null = null;

function loadDomPurify() {
  domPurifyPromise ??= import("dompurify").then((mod) => {
    const resolved = mod.default ?? mod;
    return resolved as unknown as {
      sanitize: (dirty: string, cfg?: Record<string, unknown>) => string;
    };
  });
  return domPurifyPromise;
}

/**
 * Renders server-sanitized announcement HTML using the native Sanitizer API
 * (`Element.prototype.setHTML`) when available, falling back to lazy-loaded
 * DOMPurify with an aligned allowlist on browsers without native support.
 */
export function SanitizedHtmlContent({
  html,
  className = "",
}: {
  html: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const el = containerRef.current as NativeSanitizerElement | null;
    if (!el) return;

    async function applySafeHtml(target: NativeSanitizerElement) {
      const elements = [...ANNOUNCEMENT_ALLOWED_TAGS];
      const attributes = [...ANNOUNCEMENT_ALLOWED_ATTRIBUTES];

      if ("setHTML" in Element.prototype && typeof target.setHTML === "function") {
        target.setHTML(html, {
          sanitizer: { elements, attributes },
        });
      } else {
        const DOMPurify = await loadDomPurify();
        if (cancelled) return;
        target.innerHTML = DOMPurify.sanitize(html, {
          ALLOWED_TAGS: [...elements, "#text"],
          ALLOWED_ATTR: attributes,
          ALLOW_ARIA_ATTR: false,
          ALLOW_DATA_ATTR: false,
          KEEP_CONTENT: false,
        });
      }

      if (cancelled) return;
      for (const anchor of target.querySelectorAll("a")) {
        const href = anchor.getAttribute("href")?.trim() ?? "";
        if (
          !href ||
          (!href.startsWith("https://") &&
            !href.startsWith("http://") &&
            !href.startsWith("mailto:") &&
            !(href.startsWith("/") && !href.startsWith("//")))
        ) {
          anchor.removeAttribute("href");
        } else {
          anchor.setAttribute("target", "_blank");
          anchor.setAttribute("rel", "noopener noreferrer");
        }
      }
      for (const img of target.querySelectorAll("img")) {
        img.setAttribute("loading", "lazy");
      }
    }

    void applySafeHtml(el);
    return () => {
      cancelled = true;
    };
  }, [html]);

  return <div ref={containerRef} className={`announcement-prose ${className}`} />;
}
