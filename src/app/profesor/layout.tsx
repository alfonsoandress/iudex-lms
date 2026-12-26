import Link from "next/link";
import type { ReactNode } from "react";
import { CollapsibleRightShell } from "@/components/layout/CollapsibleRightShell";
import { ProfesorSidebarNav } from "@/components/profesor/ProfesorSidebarNav";
import {
  DesktopOnlyBlockedScreen,
  DesktopOnlyClientGuard,
} from "@/components/security/DesktopOnlyGate";
import { requirePortalSession } from "@/lib/auth/route-guard";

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
      <CollapsibleRightShell
        portalTitle="Torre de Control"
        userName={guard.perfil.nombre}
        sidebarContent={<ProfesorSidebarNav />}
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
