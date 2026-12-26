import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { finalizeEvaluationSession } from "@/lib/evaluation/evaluation-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const IdSchema = z.string().uuid();

/**
 * Transactionally grades and finalizes an evaluation attempt, returning the
 * official score and normative explanations for each question.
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

  const db = getDb();
  const result = await finalizeEvaluationSession(db, auth.actor, {
    sesionId: id,
  });

  if (result.status === "session_not_found") {
    return NextResponse.json(
      { error: "session_not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "session_frozen") {
    return NextResponse.json(
      { error: "session_frozen" },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  const env = getServerEnv();
  await recordAuditEvent(db, {
    perfilId: auth.actor.perfilId,
    tipoEvento: "evaluation_completed",
    recurso: `/api/aula/intentos/${id}/finalizar`,
    rawIp: auth.rawIp,
    rawUserAgent: auth.rawUserAgent,
    hashSalt: env.SECURITY_HASH_SALT,
    metadatos: {
      sesionId: id,
      evaluacionId: result.review.evaluacion.id,
      notaSobre10: result.review.puntuacion.notaSobre10,
      aciertos: result.review.puntuacion.aciertos,
      fallos: result.review.puntuacion.fallos,
      blancas: result.review.puntuacion.blancas,
    },
  });

  return NextResponse.json(
    { revision: result.review },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
