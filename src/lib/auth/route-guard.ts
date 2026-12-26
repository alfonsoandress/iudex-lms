import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/singleton";
import { SESSION_COOKIE_NAME } from "@/lib/auth/cookies";
import { verifyActiveSession } from "@/lib/auth/session-service";
import { classifyDeviceFromHeaders } from "@/lib/security/device-guard";

export interface PortalSessionContext {
  status: "authorized";
  sessionId: string;
  perfil: {
    id: string;
    email: string;
    nombre: string;
    dni: string | null;
    rol: "alumno" | "profesor";
    activo: boolean;
    politicaAceptada: boolean;
  };
}

export type PortalGuardResult =
  | PortalSessionContext
  | { status: "blocked_device" };

/**
 * Reusable server-side route guard enforcing Desktop-Only policy, active ephemeral
 * session verification against PostgreSQL, and strict role isolation (/aula vs /profesor).
 */
export async function requirePortalSession(options: {
  requiredRole: "alumno" | "profesor";
}): Promise<PortalGuardResult> {
  const headerStore = await headers();
  const device = classifyDeviceFromHeaders({
    userAgent: headerStore.get("user-agent"),
    secChUaMobile: headerStore.get("sec-ch-ua-mobile"),
    secChUaPlatform: headerStore.get("sec-ch-ua-platform"),
  });

  if (!device.allowed) {
    return { status: "blocked_device" };
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const verification = await verifyActiveSession(getDb(), rawToken);

  if (verification.status === "superseded") {
    redirect("/?reason=session_superseded");
  }
  if (verification.status === "inactive") {
    redirect("/?reason=session_inactive");
  }
  if (verification.status !== "valid") {
    redirect("/");
  }

  if (verification.perfil.rol !== options.requiredRole) {
    redirect(verification.perfil.rol === "profesor" ? "/profesor" : "/aula");
  }

  return {
    status: "authorized",
    sessionId: verification.sessionId,
    perfil: verification.perfil,
  };
}
