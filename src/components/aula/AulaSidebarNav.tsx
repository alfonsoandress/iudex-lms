"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { NavigationBloque } from "@/lib/aula/navigation-service";

function materialTypeLabel(tipo: "pdf" | "video_hls" | "esquema"): string {
  if (tipo === "video_hls") return "Vídeo";
  if (tipo === "esquema") return "Esquema";
  return "PDF";
}

/**
 * Hierarchical dark-mode curriculum navigation tree for the Desktop-Only Aula Virtual.
 * Locked upcoming items are non-interactive and never prefetch protected endpoints.
 */
export function AulaSidebarNav({ bloques }: { bloques: NavigationBloque[] }) {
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
        aria-label="Navegación curricular del Aula Virtual"
        className="mt-6 flex-1 space-y-4 overflow-y-auto pr-1"
      >
        <Link
          href="/aula"
          className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
            pathname === "/aula"
              ? "bg-iudex-primary text-white"
              : "text-slate-200 hover:bg-slate-800"
          }`}
        >
          Inicio del Aula
        </Link>

        <Link
          href="/aula/evaluaciones"
          className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
            pathname.startsWith("/aula/evaluaciones")
              ? "bg-iudex-primary text-white"
              : "text-slate-200 hover:bg-slate-800"
          }`}
        >
          Tests y Casos Prácticos
        </Link>

        <Link
          href="/aula/fallos"
          className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
            pathname === "/aula/fallos"
              ? "bg-iudex-primary text-white"
              : "text-slate-200 hover:bg-slate-800"
          }`}
        >
          Cuaderno de Fallos
        </Link>

        {bloques.length === 0 ? (
          <p className="px-3 text-xs text-slate-400">
            Aún no hay materiales publicados en tu calendario.
          </p>
        ) : (
          bloques.map((bloque) => (
            <details key={bloque.id} open className="group">
              <summary className="cursor-pointer list-none rounded-md px-2 py-1.5 text-xs font-semibold tracking-wider text-iudex-accent uppercase hover:bg-slate-800/70">
                {bloque.tituloVisible}
              </summary>

              <div className="mt-1.5 space-y-2 pl-2">
                {bloque.temas.map((tema) => (
                  <details key={tema.id} open className="space-y-1">
                    <summary className="cursor-pointer list-none rounded px-2 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800/60">
                      {tema.tituloVisible}
                    </summary>

                    <div className="space-y-2 pl-2">
                      {tema.subtemas.map((sub) => (
                        <div key={sub.id} className="space-y-1">
                          <p className="px-2 pt-1 text-[11px] font-medium text-slate-400">
                            {sub.tituloVisible}
                          </p>
                          <ul className="space-y-1">
                            {sub.materiales.map((mat) => {
                              const href = `/aula/material/${mat.id}`;
                              const isActive = pathname === href;

                              if (mat.estadoAcceso !== "disponible") {
                                return (
                                  <li
                                    key={mat.id}
                                    className="rounded-md border border-slate-800 bg-slate-900/60 px-2.5 py-2 text-xs text-slate-400"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="truncate font-medium">
                                        {mat.tituloVisible}
                                      </span>
                                      <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                                        Bloqueado
                                      </span>
                                    </div>
                                    {mat.fechaPublicacionMadrid ? (
                                      <p className="mt-1 text-[10px] text-slate-500">
                                        Disponible: {mat.fechaPublicacionMadrid}
                                      </p>
                                    ) : null}
                                  </li>
                                );
                              }

                              return (
                                <li key={mat.id}>
                                  <Link
                                    href={href}
                                    className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs transition-colors ${
                                      isActive
                                        ? "bg-iudex-primary font-semibold text-white"
                                        : "text-slate-200 hover:bg-slate-800"
                                    }`}
                                  >
                                    <span className="truncate">
                                      {mat.tituloVisible}
                                    </span>
                                    <span
                                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                                        isActive
                                          ? "bg-white/20 text-white"
                                          : "bg-slate-800 text-iudex-accent"
                                      }`}
                                    >
                                      {materialTypeLabel(mat.tipo)}
                                    </span>
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
            </details>
          ))
        )}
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
