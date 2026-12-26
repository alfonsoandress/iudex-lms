import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { perfiles } from "@/db/schema/identity";
import { getDb } from "@/db/singleton";
import { buildEphemeralSessionCookie } from "@/lib/auth/cookies";
import { hmacSha256Hex } from "@/lib/auth/crypto";
import { createEphemeralStudySession } from "@/lib/auth/session-service";
import { getServerEnv } from "@/lib/env/server";

const DevLoginSchema = z.object({
  email: z.string().email(),
});

/**
 * Local development-only login shortcut allowing quick testing as seeded
 * teacher or student accounts without configuring Google Cloud OAuth.
 * Strictly disabled (HTTP 404) outside NODE_ENV === "development".
 */
export async function POST(request: NextRequest) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = DevLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }

  const db = getDb();
  const [perfil] = await db
    .select()
    .from(perfiles)
    .where(eq(perfiles.email, parsed.data.email.trim().toLowerCase()))
    .limit(1);

  if (!perfil || !perfil.activo) {
    return NextResponse.json({ error: "profile_not_found" }, { status: 404 });
  }

  const env = getServerEnv();
  const { rawToken } = await createEphemeralStudySession(db, {
    perfilId: perfil.id,
    ipHash: hmacSha256Hex("127.0.0.1", env.SECURITY_HASH_SALT),
    uaHash: hmacSha256Hex(
      request.headers.get("user-agent") ?? "local-dev",
      env.SECURITY_HASH_SALT,
    ),
  });

  const redirectTo = perfil.rol === "profesor" ? "/profesor" : "/aula";
  const response = NextResponse.json(
    { ok: true, redirectTo },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );

  response.cookies.set(
    buildEphemeralSessionCookie(rawToken, false),
  );

  return response;
}
