import Link from "next/link";
import type { ReactNode } from "react";
import { ProfesorSidebarNav } from "@/components/profesor/ProfesorSidebarNav";
import {
  DesktopOnlyBlockedScreen,
  DesktopOnlyClientGuard,
} from "@/components/security/DesktopOnlyGate";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorLayout({
  children,
}: {
  children: ReactNode;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });

  if (guard.status === "blocked_device") {
    return <DesktopOnlyBlockedScreen />;
  }

  return (
    <DesktopOnlyClientGuard>
      <div className="flex min-h-screen bg-iudex-surface">
        <aside className="sticky top-0 flex h-screen w-72 shrink-0 flex-col justify-between bg-iudex-sidebar p-6 text-slate-100">
          <div className="border-b border-slate-800 pb-4">
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              IUDEX Academia
            </p>
            <p className="mt-1 text-lg font-bold text-white">Torre de Control</p>
            <p className="mt-2 truncate text-xs text-slate-300">
              {guard.perfil.nombre}
            </p>
          </div>

          <ProfesorSidebarNav />

          <footer className="mt-4 border-t border-slate-800 pt-3 text-xs text-slate-400">
            <Link
              href="/privacidad"
              className="underline-offset-4 hover:text-white hover:underline"
            >
              Política de Privacidad
            </Link>
          </footer>
        </aside>
        <div className="flex-1 p-8">{children}</div>
      </div>
    </DesktopOnlyClientGuard>
  );
}
