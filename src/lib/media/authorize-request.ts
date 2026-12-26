import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import type { ActorContext } from "@/db/repositories/types";
import { getDb } from "@/db/singleton";
import { SESSION_COOKIE_NAME } from "@/lib/auth/cookies";
import { verifyActiveSession } from "@/lib/auth/session-service";
import { classifyDeviceFromHeaders } from "@/lib/security/device-guard";

export type AuthorizedMediaContext =
  | {
      ok: true;
      actor: ActorContext;
      rawIp: string;
      rawUserAgent: string;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Shared guard for protected media API routes: enforces Desktop-Only policy,
 * active ephemeral session, and RGPD consent before touching storage paths.
 */
export async function authorizeMediaApiRequest(): Promise<AuthorizedMediaContext> {
  const headerStore = await headers();
  const rawUserAgent = headerStore.get("user-agent") ?? "unknown";
  const rawIp =
    headerStore.get("cf-connecting-ip")?.trim() ||
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";

  const device = classifyDeviceFromHeaders({
    userAgent: rawUserAgent,
    secChUaMobile: headerStore.get("sec-ch-ua-mobile"),
    secChUaPlatform: headerStore.get("sec-ch-ua-platform"),
  });

  if (!device.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "desktop_only" },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      ),
    };
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifyActiveSession(getDb(), rawToken);

  if (session.status !== "valid") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "unauthorized", status: session.status },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      ),
    };
  }

  if (session.perfil.rol === "alumno" && !session.perfil.politicaAceptada) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "RGPD_CONSENT_REQUIRED" },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      ),
    };
  }

  return {
    ok: true,
    actor: {
      perfilId: session.perfil.id,
      rol: session.perfil.rol,
      activo: session.perfil.activo,
      politicaAceptada: session.perfil.politicaAceptada,
    },
    rawIp,
    rawUserAgent,
  };
}
