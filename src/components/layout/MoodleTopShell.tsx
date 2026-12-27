"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useState } from "react";

export interface TopNavItem {
  href: string;
  label: string;
}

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

export interface MoodleTopShellProps {
  portalTitle: string;
  homeHref: string;
  userName: string;
  navItems: TopNavItem[];
  academyEmail: string;
  telegramContactUrl: string;
  rightExtra?: ReactNode;
  floatingAction?: ReactNode;
  children: ReactNode;
}

/**
 * Clean Moodle-inspired top navigation bar + matching institutional footer
 * used across both student and teacher portals.
 */
export function MoodleTopShell({
  portalTitle,
  homeHref,
  userName,
  navItems,
  academyEmail,
  telegramContactUrl,
  rightExtra,
  floatingAction,
  children,
}: MoodleTopShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [themePreference, setThemePreference] = useState<"light" | "dark">(
    "light",
  );
  const isDarkPreference = themePreference === "dark";

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/");
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-iudex-surface text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-iudex-sidebar text-slate-100 shadow-sm print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-6">
            <Link href={homeHref} className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-iudex-primary text-xs font-black text-iudex-accent">
                IX
              </span>
              <div className="leading-tight">
                <p className="text-sm font-bold text-white">IUDEX Academia</p>
                <p className="text-[11px] text-iudex-accent">{portalTitle}</p>
              </div>
            </Link>

            <nav
              aria-label={`Menú de ${portalTitle}`}
              className="flex flex-wrap items-center gap-1"
            >
              {navItems.map((item) => {
                const baseHref = item.href.split("#")[0] || homeHref;
                const isActive =
                  !item.href.includes("#") &&
                  (item.href === homeHref
                    ? pathname === homeHref
                    : pathname.startsWith(baseHref));

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-iudex-primary text-white"
                        : "text-slate-200 hover:bg-slate-800 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {rightExtra}

            <button
              type="button"
              role="switch"
              aria-checked={isDarkPreference}
              onClick={() =>
                setThemePreference((prev) =>
                  prev === "light" ? "dark" : "light",
                )
              }
              aria-label={
                isDarkPreference
                  ? "Preferencia actual: modo oscuro. Pulsar para cambiar a modo claro"
                  : "Preferencia actual: modo claro. Pulsar para cambiar a modo oscuro"
              }
              title={
                isDarkPreference
                  ? "Modo oscuro seleccionado"
                  : "Modo claro seleccionado"
              }
              className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer items-center rounded-full border p-[3px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-iudex-accent/70 ${
                isDarkPreference
                  ? "border-iudex-primary bg-iudex-primary"
                  : "border-slate-700 bg-slate-800 hover:border-slate-600"
              }`}
            >
              <span className="relative block h-6 w-full">
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 left-0 flex h-6 w-6 items-center justify-center transition-opacity duration-200 ${
                    isDarkPreference ? "opacity-80" : "opacity-0"
                  }`}
                >
                  <SunIcon className="h-3.5 w-3.5 text-iudex-accent" />
                </span>
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 right-0 flex h-6 w-6 items-center justify-center transition-opacity duration-200 ${
                    isDarkPreference ? "opacity-0" : "opacity-75"
                  }`}
                >
                  <MoonIcon className="h-3.5 w-3.5 text-slate-400" />
                </span>
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm transition-all duration-200 ${
                    isDarkPreference ? "left-[calc(100%-1.5rem)]" : "left-0"
                  }`}
                >
                  {isDarkPreference ? (
                    <MoonIcon className="h-3.5 w-3.5 text-iudex-primary" />
                  ) : (
                    <SunIcon className="h-3.5 w-3.5 text-iudex-primary" />
                  )}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex h-8 cursor-pointer items-center justify-center rounded-lg border border-slate-700 px-3 text-xs font-medium leading-none text-slate-200 transition-colors hover:bg-slate-800 hover:text-white disabled:opacity-50"
            >
              {loggingOut ? "Saliendo..." : "Cerrar sesión"}
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col">
        <div className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
          {children}
        </div>
        {floatingAction ? (
          <div className="pointer-events-none sticky bottom-6 z-40 mr-6 mb-6 ml-auto w-fit print:hidden">
            {floatingAction}
          </div>
        ) : null}
      </div>

      <footer
        className={`${floatingAction ? "" : "mt-10"} border-t border-slate-800 bg-iudex-sidebar text-slate-300 print:hidden`}
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-6 py-7 md:flex-row md:items-start md:justify-between">
          <div className="md:max-w-xs">
            <div className="flex h-7 items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-iudex-primary text-[11px] font-black text-iudex-accent">
                IX
              </span>
              <p className="text-sm font-bold text-white">IUDEX Academia</p>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Preparación cerrada y personalizada para Auxilio Judicial y
              Tramitación Procesal.
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-iudex-accent">
              {portalTitle}
            </p>
          </div>

          <div>
            <div className="flex h-7 items-center">
              <h2 className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Navegación
              </h2>
            </div>
            <ul
              className={
                navItems.length > 3
                  ? "mt-3 grid grid-cols-2 gap-x-10 gap-y-2 text-xs"
                  : "mt-3 space-y-2 text-xs"
              }
            >
              {navItems.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-slate-300 transition hover:text-white hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="flex h-7 items-center">
              <h2 className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Contacto y legal
              </h2>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <a
                  href={`mailto:${academyEmail}`}
                  className="text-slate-300 transition hover:text-white hover:underline"
                >
                  {academyEmail}
                </a>
              </li>
              <li>
                <a
                  href={telegramContactUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-300 transition hover:text-white hover:underline"
                >
                  Canal / Contacto Telegram
                </a>
              </li>
              <li>
                <Link
                  href="/privacidad"
                  className="text-slate-300 transition hover:text-white hover:underline"
                >
                  Política de Privacidad y RGPD
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800/80 px-6 py-3.5">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <p>
              © {new Date().getFullYear()} IUDEX Academia · Todos los derechos
              reservados.
            </p>
            <p>
              Material protegido de uso personal e intransferible · Sesión
              activa como <strong className="text-slate-200">{userName}</strong>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
