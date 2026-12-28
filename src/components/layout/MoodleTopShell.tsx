"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useState } from "react";
import { BrandLogo } from "./BrandLogo";
import { ThemeToggle } from "./ThemeToggle";

export interface TopNavItem {
  href: string;
  label: string;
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
 * Clean institutional top navigation bar + matching 3-column footer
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
              <BrandLogo size="md" />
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

            <ThemeToggle />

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
              <BrandLogo size="sm" />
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
              © {new Date().getFullYear()} IUDEX Academia · Material protegido ·
              Sesión activa como{" "}
              <strong className="text-slate-200">{userName}</strong>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Desarrollado por{" "}
                <strong className="font-semibold text-slate-200">
                  @alfonsoandress_
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <a
                href="https://www.linkedin.com/in/alfonso-andr%C3%A9s-gim%C3%A9nez-s%C3%A1nchez"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-300 transition hover:text-white hover:underline"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
                </svg>
                LinkedIn
              </a>
              <a
                href="https://github.com/alfonsoandress/iudex-lms"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-300 transition hover:text-white hover:underline"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                >
                  <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2Z" />
                </svg>
                GitHub
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
