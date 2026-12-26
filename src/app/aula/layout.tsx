import Link from "next/link";
import type { ReactNode } from "react";
import { AulaSidebarNav } from "@/components/aula/AulaSidebarNav";
import { RgpdConsentModal } from "@/components/privacy/RgpdConsentModal";
import {
  DesktopOnlyBlockedScreen,
  DesktopOnlyClientGuard,
} from "@/components/security/DesktopOnlyGate";
import { SessionHeartbeatMonitor } from "@/components/sessions/SessionHeartbeatMonitor";
import { StudentTutoringDrawer } from "@/components/tutoring/StudentTutoringDrawer";
import { getDb } from "@/db/singleton";
import { getAuthorizedNavigationTree } from "@/lib/aula/navigation-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function AulaLayout({ children }: { children: ReactNode }) {
  const guard = await requirePortalSession({ requiredRole: "alumno" });

  if (guard.status === "blocked_device") {
    return <DesktopOnlyBlockedScreen />;
  }

  if (!guard.perfil.politicaAceptada) {
    return (
      <DesktopOnlyClientGuard>
        <RgpdConsentModal userName={guard.perfil.nombre} />
      </DesktopOnlyClientGuard>
    );
  }

  const bloques = await getAuthorizedNavigationTree(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  return (
    <DesktopOnlyClientGuard>
      <div className="flex min-h-screen bg-iudex-surface">
        <aside className="flex h-screen sticky top-0 w-80 shrink-0 flex-col bg-iudex-sidebar p-5 text-slate-100">
          <div className="border-b border-slate-800 pb-4">
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              IUDEX Academia
            </p>
            <p className="mt-1 text-lg font-bold text-white">Aula Virtual</p>
            <p className="mt-2 truncate text-xs text-slate-300">
              {guard.perfil.nombre}
            </p>
            <SessionHeartbeatMonitor />
          </div>

          <AulaSidebarNav bloques={bloques} />

          <footer className="mt-4 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
            <Link
              href="/privacidad"
              className="underline-offset-4 hover:text-white hover:underline"
            >
              Política de Privacidad
            </Link>
          </footer>
        </aside>

        <div className="min-w-0 flex-1 p-8">{children}</div>
        <StudentTutoringDrawer currentPerfilId={guard.perfil.id} />
      </div>
    </DesktopOnlyClientGuard>
  );
}
