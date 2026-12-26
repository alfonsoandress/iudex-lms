import type { ReactNode } from "react";
import { MoodleTopShell } from "@/components/layout/MoodleTopShell";
import { RgpdConsentModal } from "@/components/privacy/RgpdConsentModal";
import {
  DesktopOnlyBlockedScreen,
  DesktopOnlyClientGuard,
} from "@/components/security/DesktopOnlyGate";
import { SessionHeartbeatMonitor } from "@/components/sessions/SessionHeartbeatMonitor";
import { StudentTutoringDrawer } from "@/components/tutoring/StudentTutoringDrawer";
import { requirePortalSession } from "@/lib/auth/route-guard";

const STUDENT_NAV = [
  { href: "/aula", label: "Inicio del Aula" },
  { href: "/aula#archivos", label: "Explorador de Archivos" },
  { href: "/aula#calendario", label: "Calendario" },
];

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

  return (
    <DesktopOnlyClientGuard>
      <MoodleTopShell
        portalTitle="Aula Virtual"
        homeHref="/aula"
        userName={guard.perfil.nombre}
        navItems={STUDENT_NAV}
        rightExtra={
          <div className="flex items-center gap-3">
            <SessionHeartbeatMonitor />
            <StudentTutoringDrawer currentPerfilId={guard.perfil.id} />
          </div>
        }
      >
        {children}
      </MoodleTopShell>
    </DesktopOnlyClientGuard>
  );
}
