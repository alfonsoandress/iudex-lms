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
import { getPublicEnv } from "@/lib/env/public";

const STUDENT_NAV = [
  { href: "/aula", label: "Inicio del Aula" },
  { href: "/aula#archivos", label: "Explorador de Archivos" },
  { href: "/aula#calendario", label: "Calendario" },
  { href: "/aula/tutoria", label: "Tutoría" },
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

  const publicEnv = getPublicEnv();

  return (
    <DesktopOnlyClientGuard>
      <MoodleTopShell
        portalTitle="Aula Virtual"
        homeHref="/aula"
        userName={guard.perfil.nombre}
        navItems={STUDENT_NAV}
        academyEmail={publicEnv.NEXT_PUBLIC_ACADEMY_EMAIL}
        telegramContactUrl={publicEnv.NEXT_PUBLIC_TELEGRAM_CONTACT}
        floatingAction={
          <StudentTutoringDrawer currentPerfilId={guard.perfil.id} />
        }
      >
        {children}
      </MoodleTopShell>
      <SessionHeartbeatMonitor />
    </DesktopOnlyClientGuard>
  );
}
