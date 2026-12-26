import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { AuthorizationError } from "@/db/repositories/types";
import { getDb } from "@/db/singleton";
import { getAuthorizedNavigationTree } from "@/lib/aula/navigation-service";
import { SESSION_COOKIE_NAME } from "@/lib/auth/cookies";
import { verifyActiveSession } from "@/lib/auth/session-service";
import { classifyDeviceFromHeaders } from "@/lib/security/device-guard";

/**
 * Returns the authorized hierarchical curriculum navigation tree for the Aula Virtual.
 */
export async function GET() {
  const headerStore = await headers();
  const device = classifyDeviceFromHeaders({
    userAgent: headerStore.get("user-agent"),
    secChUaMobile: headerStore.get("sec-ch-ua-mobile"),
    secChUaPlatform: headerStore.get("sec-ch-ua-platform"),
  });

  if (!device.allowed) {
    return NextResponse.json(
      { error: "desktop_only" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifyActiveSession(getDb(), rawToken);

  if (session.status !== "valid") {
    return NextResponse.json(
      { error: "unauthorized", status: session.status },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const now = new Date();
    const bloques = await getAuthorizedNavigationTree(
      getDb(),
      {
        perfilId: session.perfil.id,
        rol: session.perfil.rol,
        activo: session.perfil.activo,
        politicaAceptada: session.perfil.politicaAceptada,
      },
      now,
    );

    return NextResponse.json(
      { bloques, generatedAt: now.toISOString() },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: error.code },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw error;
  }
}
