"use client";

import { useSyncExternalStore } from "react";
import {
  computeNextThemeOverride,
  parseStoredTheme,
  resolveEffectiveTheme,
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemeOverride,
} from "@/lib/theme/theme";

function SunIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2.5 12h2M19.5 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

function MoonIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <g transform="translate(1.2 -1.2)">
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </g>
    </svg>
  );
}

function readStoredOverride(): ThemeOverride {
  try {
    return parseStoredTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

function applyThemeToDocument(override: ThemeOverride): ResolvedTheme {
  const systemPrefersDark = window.matchMedia(
    "(prefers-color-scheme: dark)",
  ).matches;
  const resolved = resolveEffectiveTheme(override, systemPrefersDark);

  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", override ?? "light dark");
  }
  document.documentElement.dataset.theme = resolved;
  return resolved;
}

function getClientSnapshot(): ResolvedTheme {
  if (typeof document === "undefined") return "light";
  const attr = document.documentElement.dataset.theme;
  if (attr === "dark" || attr === "light") {
    return attr;
  }
  const systemPrefersDark = window.matchMedia(
    "(prefers-color-scheme: dark)",
  ).matches;
  return resolveEffectiveTheme(readStoredOverride(), systemPrefersDark);
}

function getServerSnapshot(): ResolvedTheme {
  return "light";
}

function subscribeTheme(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const media = window.matchMedia("(prefers-color-scheme: dark)");

  const handleSystemChange = () => {
    applyThemeToDocument(readStoredOverride());
    callback();
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      applyThemeToDocument(readStoredOverride());
      callback();
    }
  };

  const handleCustomChange = () => {
    callback();
  };

  media.addEventListener("change", handleSystemChange);
  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, handleCustomChange);

  return () => {
    media.removeEventListener("change", handleSystemChange);
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, handleCustomChange);
  };
}

/**
 * Accessible Light/Dark switch synchronized across tabs, persisting user
 * overrides in localStorage while respecting OS preference by default.
 */
export function ThemeToggle() {
  const resolved = useSyncExternalStore(
    subscribeTheme,
    getClientSnapshot,
    getServerSnapshot,
  );
  const isDark = resolved === "dark";

  function handleToggle() {
    const systemPrefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)",
    ).matches;
    const nextOverride = computeNextThemeOverride(resolved, systemPrefersDark);

    try {
      if (nextOverride === null) {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
      } else {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextOverride);
      }
    } catch {
      // Even when storage is blocked, still apply theme for the active session.
    }

    applyThemeToDocument(nextOverride);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      suppressHydrationWarning
      onClick={handleToggle}
      aria-label={
        isDark
          ? "Tema actual: modo oscuro. Pulsar para cambiar a modo claro"
          : "Tema actual: modo claro. Pulsar para cambiar a modo oscuro"
      }
      title={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer items-center rounded-full border p-[3px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-iudex-accent/70 ${
        isDark
          ? "border-iudex-primary bg-iudex-primary"
          : "border-slate-700 bg-slate-800 hover:border-slate-600"
      }`}
    >
      <span className="relative block h-6 w-full">
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 left-0 flex h-6 w-6 items-center justify-center transition-opacity duration-200 ${
            isDark ? "opacity-85" : "opacity-0"
          }`}
        >
          <SunIcon className="h-3.5 w-3.5 text-iudex-accent" />
        </span>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 right-0 flex h-6 w-6 items-center justify-center transition-opacity duration-200 ${
            isDark ? "opacity-0" : "opacity-75"
          }`}
        >
          <MoonIcon className="h-3.5 w-3.5 text-slate-400" />
        </span>
        <span
          aria-hidden="true"
          className={`iudex-keep-light pointer-events-none absolute top-0 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm transition-all duration-200 ${
            isDark ? "left-[calc(100%-1.5rem)]" : "left-0"
          }`}
        >
          {isDark ? (
            <MoonIcon className="h-3.5 w-3.5 text-[#6b1d3e]" />
          ) : (
            <SunIcon className="h-3.5 w-3.5 text-[#6b1d3e]" />
          )}
        </span>
      </span>
    </button>
  );
}
