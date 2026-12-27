import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { hmacSha256Hex } from "@/lib/auth/crypto";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import {
  listOwnEvaluationAttempts,
  startOrResumeEvaluationSession,
} from "@/lib/evaluation/evaluation-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const IdSchema = z.string().uuid();

/**
 * Lists the authenticated actor's own attempts for an evaluation.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "invalid_evaluation_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const intentos = await listOwnEvaluationAttempts(getDb(), auth.actor, id);
  if (intentos === null) {
    return NextResponse.json(
      { error: "not_found_or_locked" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { intentos },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Starts a new exam attempt or resumes an existing active attempt for the
 * authenticated student without exposing answer keys or explanations.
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
      { error: "invalid_evaluation_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const env = getServerEnv();
  const db = getDb();
  const result = await startOrResumeEvaluationSession(db, auth.actor, {
    evaluacionId: id,
    ipHash: hmacSha256Hex(auth.rawIp, env.SECURITY_HASH_SALT),
    uaHash: hmacSha256Hex(auth.rawUserAgent, env.SECURITY_HASH_SALT),
  });

  if (result.status === "not_found_or_locked") {
    return NextResponse.json(
      { error: "not_found_or_locked" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "empty_evaluation") {
    return NextResponse.json(
      { error: "empty_evaluation" },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "started") {
    await recordAuditEvent(db, {
      perfilId: auth.actor.perfilId,
      tipoEvento: "evaluation_started",
      recurso: `/api/aula/evaluaciones/${id}/intentos`,
      rawIp: auth.rawIp,
      rawUserAgent: auth.rawUserAgent,
      hashSalt: env.SECURITY_HASH_SALT,
      metadatos: {
        evaluacionId: id,
        sesionId: result.session.sesionId,
      },
    });
  }

  return NextResponse.json(
    {
      resumed: result.status === "resumed",
      intento: result.session,
    },
    {
      status: result.status === "started" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
