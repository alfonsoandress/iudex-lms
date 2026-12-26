import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { recordIntegrityIncident } from "@/lib/evaluation/integrity-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const IdSchema = z.string().uuid();
const IncidentSchema = z.object({
  tipo: z.enum([
    "tab_hidden",
    "window_blur",
    "clipboard_attempt",
    "context_menu_attempt",
  ]),
});

/**
 * Records passive integrity signals (tab switch / focus loss) during an active
 * exam attempt and returns whether the session reached the freeze threshold.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const publicEnv = getPublicEnv();
  if (
    !isTrustedMutationOrigin({
      originHeader: request.headers.get("origin"),
      allowedAppUrl: publicEnv.NEXT_PUBLIC_APP_URL,
    })
  ) {
    return NextResponse.json(
      { error: "invalid_origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "invalid_session_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_json" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = IncidentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_incident_type" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const env = getServerEnv();
  const result = await recordIntegrityIncident(getDb(), auth.actor, {
    sesionId: id,
    tipo: parsed.data.tipo,
    rawIp: auth.rawIp,
    rawUserAgent: auth.rawUserAgent,
    hashSalt: env.SECURITY_HASH_SALT,
  });

  if (result.status === "session_not_found") {
    return NextResponse.json(
      { error: "session_not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "session_not_active") {
    return NextResponse.json(
      { error: "session_not_active", estado: result.estado },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      totalIncidents: result.totalIncidents,
      frozen: result.frozen,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
