import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";
import {
  listThreadMessages,
  MAX_MESSAGE_LENGTH,
  sendTutoringMessage,
} from "@/lib/tutoring/tutoring-service";

const UuidSchema = z.string().uuid();
const SendMessageSchema = z.object({
  alumnoId: z.string().uuid().optional(),
  cuerpo: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
});

/**
 * Returns chronological messages for the student's own thread or, for teachers,
 * the thread specified by ?alumnoId=<uuid>.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const rawAlumnoId = request.nextUrl.searchParams.get("alumnoId") ?? undefined;
  if (rawAlumnoId && !UuidSchema.safeParse(rawAlumnoId).success) {
    return NextResponse.json(
      { error: "invalid_alumno_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const mensajes = await listThreadMessages(getDb(), auth.actor, {
    alumnoId: rawAlumnoId,
  });

  return NextResponse.json(
    { mensajes },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Sends a new asymmetric tutoring message and notifies real-time SSE subscribers
 * via PostgreSQL NOTIFY.
 */
export async function POST(request: NextRequest) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_json" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = SendMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_message_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = await sendTutoringMessage(getDb(), auth.actor, {
    alumnoId: parsed.data.alumnoId,
    cuerpo: parsed.data.cuerpo,
  });

  if (result.status === "invalid_body") {
    return NextResponse.json(
      { error: "invalid_body" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "recipient_not_found") {
    return NextResponse.json(
      { error: "recipient_not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { mensaje: result.message },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
