import type { ReactNode } from "react";
import {
  MoodleTopShell,
  type MobileBottomNavItem,
} from "@/components/layout/MoodleTopShell";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { getPublicEnv } from "@/lib/env/public";

const TEACHER_NAV = [
  { href: "/profesor", label: "Inicio" },
  { href: "/profesor#archivos", label: "Archivos" },
  { href: "/profesor#calendario", label: "Calendario" },
  { href: "/profesor/resultados", label: "Resultados" },
  { href: "/profesor/alumnos", label: "Alumnos" },
  { href: "/profesor/tutoria", label: "Tutoría" },
  { href: "/profesor/solicitudes-pdf", label: "Copias PDF" },
];

const TEACHER_DRAWER_EXTRA = [
  { href: "/profesor/avisos", label: "Tablón de Anuncios" },
  { href: "/profesor/tarjetas", label: "Tarjetas dinámicas" },
];

const TEACHER_MOBILE_QUICK_NAV: MobileBottomNavItem[] = [
  { href: "/profesor", label: "Inicio", icon: "home" },
  { href: "/profesor#archivos", label: "Archivos", icon: "folder" },
  {
    href: "/profesor/avisos",
    label: "Avisos",
    icon: "megaphone",
    matchPrefix: "/profesor/avisos",
  },
  {
    href: "/profesor/resultados",
    label: "Resultados",
    icon: "chart",
    matchPrefix: "/profesor/resultados",
  },
  {
    href: "/profesor/tutoria",
    label: "Tutoría",
    icon: "chat",
    matchPrefix: "/profesor/tutoria",
  },
];

export default async function ProfesorLayout({
  children,
}: {
  children: ReactNode;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  const publicEnv = getPublicEnv();

  return (
    <MoodleTopShell
      portalTitle="Torre de Control Docente"
      homeHref="/profesor"
      userName={guard.perfil.nombre}
      navItems={TEACHER_NAV}
      drawerExtraLinks={TEACHER_DRAWER_EXTRA}
      mobileQuickNav={TEACHER_MOBILE_QUICK_NAV}
      academyEmail={publicEnv.NEXT_PUBLIC_ACADEMY_EMAIL}
      telegramContactUrl={publicEnv.NEXT_PUBLIC_TELEGRAM_CONTACT}
    >
      {children}
    </MoodleTopShell>
  );
}
