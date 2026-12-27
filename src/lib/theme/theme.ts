export const THEME_STORAGE_KEY = "color-scheme";
export const THEME_CHANGE_EVENT = "iudex-theme-change";

export type ThemeOverride = "light" | "dark" | null;
export type ResolvedTheme = "light" | "dark";

export function parseStoredTheme(raw: string | null | undefined): ThemeOverride {
  if (raw === "light" || raw === "dark") {
    return raw;
  }
  return null;
}

export function resolveEffectiveTheme(
  stored: ThemeOverride,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (stored === "dark" || stored === "light") {
    return stored;
  }
  return systemPrefersDark ? "dark" : "light";
}

/**
 * Computes the next stored override for a two-state toggle following
 * system-respecting semantics: toggling flips the currently rendered theme,
 * storing an explicit override when it diverges from the OS preference and
 * removing the override (null) when returning to the OS preference.
 */
export function computeNextThemeOverride(
  currentRendered: ResolvedTheme,
  systemPrefersDark: boolean,
): ThemeOverride {
  const target: ResolvedTheme = currentRendered === "dark" ? "light" : "dark";
  const systemTheme: ResolvedTheme = systemPrefersDark ? "dark" : "light";
  return target === systemTheme ? null : target;
}

/**
 * Tiny synchronous FOUC-prevention bootstrap script placed directly after
 * <meta name="color-scheme" content="light dark"> in the document head.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem("${THEME_STORAGE_KEY}");var v=s==="light"||s==="dark"?s:null;var m=document.querySelector('meta[name="color-scheme"]');if(m){m.setAttribute("content",v||"light dark");}var d=v?v==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.dataset.theme=d?"dark":"light";}catch(e){}})();`;
