import type { ReactNode } from "react";
import { MoodleTopShell } from "@/components/layout/MoodleTopShell";
import { RgpdConsentModal } from "@/components/privacy/RgpdConsentModal";
import { StudentTutoringDrawer } from "@/components/tutoring/StudentTutoringDrawer";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { getPublicEnv } from "@/lib/env/public";

const STUDENT_NAV = [
  { href: "/aula", label: "Inicio del Aula" },
  {
    href: "/aula#archivos",
    label: "Explorador de Archivos",
    mobileLabel: "Archivos",
  },
  { href: "/aula#calendario", label: "Calendario" },
  { href: "/aula/tutoria", label: "Tutoría" },
];

export default async function AulaLayout({ children }: { children: ReactNode }) {
  const guard = await requirePortalSession({ requiredRole: "alumno" });

  if (!guard.perfil.politicaAceptada) {
    return <RgpdConsentModal userName={guard.perfil.nombre} />;
  }

  const publicEnv = getPublicEnv();

  return (
    <MoodleTopShell
      portalTitle="Aula Virtual"
      mobilePortalTitle="Aula Virtual"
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
  );
}
