import Link from "next/link";
import type { ReactNode } from "react";
import { AulaSidebarNav } from "@/components/aula/AulaSidebarNav";
import { CollapsibleRightShell } from "@/components/layout/CollapsibleRightShell";
import { RgpdConsentModal } from "@/components/privacy/RgpdConsentModal";
import {
  DesktopOnlyBlockedScreen,
  DesktopOnlyClientGuard,
} from "@/components/security/DesktopOnlyGate";
import { SessionHeartbeatMonitor } from "@/components/sessions/SessionHeartbeatMonitor";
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
      <CollapsibleRightShell
        portalTitle="Aula Virtual"
        userName={guard.perfil.nombre}
        headerExtra={<SessionHeartbeatMonitor />}
        sidebarContent={
          <AulaSidebarNav
            bloques={bloques}
            currentPerfilId={guard.perfil.id}
          />
        }
        sidebarFooter={
          <Link
            href="/privacidad"
            className="underline-offset-4 hover:text-white hover:underline"
          >
            Política de Privacidad
          </Link>
        }
      >
        {children}
      </CollapsibleRightShell>
    </DesktopOnlyClientGuard>
  );
}
