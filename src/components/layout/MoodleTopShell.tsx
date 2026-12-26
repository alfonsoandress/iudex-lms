"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useState } from "react";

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

            <span className="hidden text-xs font-medium text-slate-300 lg:inline">
              {userName}
            </span>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {loggingOut ? "Saliendo..." : "Cerrar sesión"}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">{children}</div>

      <footer className="mt-12 border-t border-slate-800 bg-iudex-sidebar text-slate-300 print:hidden">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-6 py-10 md:grid-cols-3">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-iudex-primary text-xs font-black text-iudex-accent">
                IX
              </span>
              <div>
                <p className="text-sm font-bold text-white">IUDEX Academia</p>
                <p className="text-[11px] text-iudex-accent">{portalTitle}</p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              Preparación cerrada y personalizada para oposiciones a la
              Administración de Justicia: Auxilio Judicial y Tramitación
              Procesal.
            </p>
          </div>

          <div>
            <h2 className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Navegación rápida
            </h2>
            <ul className="mt-3 space-y-2 text-xs">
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
            <h2 className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Contacto y legal
            </h2>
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

        <div className="border-t border-slate-800/80 px-6 py-4">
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
