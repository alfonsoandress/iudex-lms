import type { ReactNode } from "react";
import {
  MoodleTopShell,
  type MobileBottomNavItem,
} from "@/components/layout/MoodleTopShell";
import { RgpdConsentModal } from "@/components/privacy/RgpdConsentModal";
import { StudentTutoringDrawer } from "@/components/tutoring/StudentTutoringDrawer";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { getPublicEnv } from "@/lib/env/public";

const STUDENT_NAV = [
  { href: "/aula", label: "Inicio del Aula" },
  { href: "/aula#archivos", label: "Explorador de Archivos" },
  { href: "/aula#calendario", label: "Calendario" },
  { href: "/aula/tutoria", label: "Tutoría" },
];

const STUDENT_DRAWER_EXTRA = [
  { href: "/aula/avisos", label: "Tablón de Anuncios" },
  { href: "/aula/tarjetas", label: "Tarjetas dinámicas" },
  { href: "/aula/evaluaciones", label: "Tests y Casos Prácticos" },
  { href: "/aula/fallos", label: "Cuaderno de fallos" },
];

const STUDENT_MOBILE_QUICK_NAV: MobileBottomNavItem[] = [
  { href: "/aula", label: "Inicio", icon: "home" },
  { href: "/aula#archivos", label: "Archivos", icon: "folder" },
  {
    href: "/aula/tarjetas",
    label: "Tarjetas",
    icon: "cards",
    matchPrefix: "/aula/tarjetas",
  },
  { href: "/aula#calendario", label: "Calendario", icon: "calendar" },
  {
    href: "/aula/tutoria",
    label: "Tutoría",
    icon: "chat",
    matchPrefix: "/aula/tutoria",
  },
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
      homeHref="/aula"
      userName={guard.perfil.nombre}
      navItems={STUDENT_NAV}
      drawerExtraLinks={STUDENT_DRAWER_EXTRA}
      mobileQuickNav={STUDENT_MOBILE_QUICK_NAV}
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
