import type { ReactNode } from "react";
import { MoodleTopShell } from "@/components/layout/MoodleTopShell";
import {
  DesktopOnlyBlockedScreen,
  DesktopOnlyClientGuard,
} from "@/components/security/DesktopOnlyGate";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { getPublicEnv } from "@/lib/env/public";

const TEACHER_NAV = [
  { href: "/profesor", label: "Inicio" },
  { href: "/profesor/tarjetas", label: "Tarjetas dinámicas" },
  { href: "/profesor#archivos", label: "Archivos" },
  { href: "/profesor#calendario", label: "Calendario" },
  { href: "/profesor/resultados", label: "Resultados" },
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

  const publicEnv = getPublicEnv();

  return (
    <DesktopOnlyClientGuard>
      <MoodleTopShell
        portalTitle="Torre de Control Docente"
        homeHref="/profesor"
        userName={guard.perfil.nombre}
        navItems={TEACHER_NAV}
        academyEmail={publicEnv.NEXT_PUBLIC_ACADEMY_EMAIL}
        telegramContactUrl={publicEnv.NEXT_PUBLIC_TELEGRAM_CONTACT}
      >
        {children}
      </MoodleTopShell>
    </DesktopOnlyClientGuard>
  );
}
