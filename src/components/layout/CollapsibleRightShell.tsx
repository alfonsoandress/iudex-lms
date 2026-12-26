"use client";

import type { ReactNode } from "react";
import { useState } from "react";

export interface CollapsibleRightShellProps {
  portalTitle: string;
  userName: string;
  headerExtra?: ReactNode;
  sidebarContent: ReactNode;
  sidebarFooter?: ReactNode;
  children: ReactNode;
}

/**
 * Shared Desktop-Only portal frame placing the main workspace on the left and a
 * collapsible dark-mode navigation panel on the right edge.
 */
export function CollapsibleRightShell({
  portalTitle,
  userName,
  headerExtra,
  sidebarContent,
  sidebarFooter,
  children,
}: CollapsibleRightShellProps) {
  const [open, setOpen] = useState(true);

  return (
    <div className="flex min-h-screen bg-iudex-surface">
      <div className="min-w-0 flex-1 p-8">{children}</div>

      <aside
        aria-label={`Panel lateral de ${portalTitle}`}
        className={`sticky top-0 flex h-screen shrink-0 flex-col border-l border-slate-800 bg-iudex-sidebar text-slate-100 transition-all duration-200 print:hidden ${
          open ? "w-80 p-5" : "w-14 items-center px-2 py-4"
        }`}
      >
        {open ? (
          <>
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                  IUDEX Academia
                </p>
                <p className="mt-1 truncate text-lg font-bold text-white">
                  {portalTitle}
                </p>
                <p className="mt-1.5 truncate text-xs text-slate-300">
                  {userName}
                </p>
                {headerExtra}
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Contraer barra lateral"
                title="Contraer panel lateral"
                className="shrink-0 rounded-lg border border-slate-700 px-2 py-1 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
              >
                »
              </button>
            </div>

            {sidebarContent}

            {sidebarFooter ? (
              <footer className="mt-4 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
                {sidebarFooter}
              </footer>
            ) : null}
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-between">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Desplegar barra lateral"
              title="Desplegar panel lateral"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-iudex-primary text-sm font-bold text-white shadow-sm transition hover:bg-iudex-primary-hover"
            >
              «
            </button>

            <span className="[writing-mode:vertical-rl] rotate-180 text-[11px] font-semibold tracking-widest text-slate-400 uppercase select-none">
              {portalTitle}
            </span>

            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-[11px] font-bold text-iudex-accent">
              IX
            </span>
          </div>
        )}
      </aside>
    </div>
  );
}
