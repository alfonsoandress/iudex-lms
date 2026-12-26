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
  rightExtra?: ReactNode;
  children: ReactNode;
}

/**
 * Clean Moodle-inspired top navigation bar layout used across both student
 * and teacher portals, maximizing horizontal space for the File Explorer,
 * Calendar, PDF canvas viewer, and video player.
 */
export function MoodleTopShell({
  portalTitle,
  homeHref,
  userName,
  navItems,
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

            <nav aria-label={`Menú de ${portalTitle}`} className="flex items-center gap-1">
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

      <footer className="border-t border-slate-200 bg-white px-6 py-4 text-xs text-slate-500 print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <p>IUDEX Academia · Aula Virtual Privada</p>
          <Link
            href="/privacidad"
            className="underline-offset-4 hover:text-iudex-primary hover:underline"
          >
            Política de Privacidad y RGPD
          </Link>
        </div>
      </footer>
    </div>
  );
}
