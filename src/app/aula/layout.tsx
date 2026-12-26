import Link from "next/link";
import type { ReactNode } from "react";
import { RgpdConsentModal } from "@/components/privacy/RgpdConsentModal";
import {
  DesktopOnlyBlockedScreen,
  DesktopOnlyClientGuard,
} from "@/components/security/DesktopOnlyGate";
import { SessionHeartbeatMonitor } from "@/components/sessions/SessionHeartbeatMonitor";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function AulaLayout({ children }: { children: ReactNode }) {
  const guard = await requirePortalSession({ requiredRole: "alumno" });

  if (guard.status === "blocked_device") {
    return <DesktopOnlyBlockedScreen />;
  }

  // Block all Aula UI and child Server Components until explicit RGPD consent is persisted.
  if (!guard.perfil.politicaAceptada) {
    return (
      <DesktopOnlyClientGuard>
        <RgpdConsentModal userName={guard.perfil.nombre} />
      </DesktopOnlyClientGuard>
    );
  }

  return (
    <DesktopOnlyClientGuard>
      <div className="flex min-h-screen bg-iudex-surface">
        <aside className="flex w-72 shrink-0 flex-col justify-between bg-iudex-sidebar p-6 text-slate-100">
          <div>
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              IUDEX Academia
            </p>
            <p className="mt-1 text-lg font-bold text-white">Aula Virtual</p>
            <p className="mt-4 text-xs text-slate-400">{guard.perfil.nombre}</p>
            <SessionHeartbeatMonitor />
          </div>
          <footer className="border-t border-slate-800 pt-4 text-xs text-slate-400">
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
