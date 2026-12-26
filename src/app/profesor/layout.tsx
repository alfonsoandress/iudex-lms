import type { ReactNode } from "react";
import { MoodleTopShell } from "@/components/layout/MoodleTopShell";
import {
  DesktopOnlyBlockedScreen,
  DesktopOnlyClientGuard,
} from "@/components/security/DesktopOnlyGate";
import { requirePortalSession } from "@/lib/auth/route-guard";

const TEACHER_NAV = [
  { href: "/profesor", label: "Inicio del Aula" },
  { href: "/profesor#archivos", label: "Explorador de Archivos" },
  { href: "/profesor#calendario", label: "Calendario" },
  { href: "/profesor/alumnos", label: "Alumnos" },
  { href: "/profesor/tutoria", label: "Tutoría" },
  { href: "/profesor/solicitudes-pdf", label: "Copias PDF" },
];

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
      <MoodleTopShell
        portalTitle="Torre de Control Docente"
        homeHref="/profesor"
        userName={guard.perfil.nombre}
        navItems={TEACHER_NAV}
      >
        {children}
      </MoodleTopShell>
    </DesktopOnlyClientGuard>
  );
}
