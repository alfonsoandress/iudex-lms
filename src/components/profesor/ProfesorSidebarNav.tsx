"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const NAV_ITEMS = [
  { href: "/profesor", label: "Resumen y Analítica", exact: true },
  { href: "/profesor/explorador", label: "Explorador de Archivos", exact: false },
  { href: "/profesor/calendario", label: "Calendario y Eventos", exact: false },
  { href: "/profesor/tutoria", label: "Tutoría en Vivo", exact: false },
  { href: "/profesor/alumnos", label: "Alumnos y Whitelist", exact: false },
  { href: "/profesor/solicitudes-pdf", label: "Copias PDF", exact: false },
] as const;

/**
 * Right-side navigation sidebar for the teacher Control Tower portal.
 */
export function ProfesorSidebarNav() {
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
    <div className="flex flex-1 flex-col justify-between overflow-hidden">
      <nav
        aria-label="Navegación docente"
        className="mt-5 flex-1 space-y-1.5 overflow-y-auto"
      >
        {NAV_ITEMS.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-iudex-primary text-white"
                  : "text-slate-200 hover:bg-slate-800"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-4 border-t border-slate-800 pt-4">
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50"
        >
          {loggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
        </button>
      </div>
    </div>
  );
}
