import type { ReactNode } from "react";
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
        <aside className="w-72 shrink-0 bg-iudex-sidebar p-6 text-slate-100">
          <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
            IUDEX Academia
          </p>
          <p className="mt-1 text-lg font-bold text-white">Torre de Control</p>
          <p className="mt-4 text-xs text-slate-400">{guard.perfil.nombre}</p>
        </aside>
        <div className="flex-1 p-8">{children}</div>
      </div>
    </DesktopOnlyClientGuard>
  );
}
