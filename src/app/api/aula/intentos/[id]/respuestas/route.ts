import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { saveEvaluationAnswer } from "@/lib/evaluation/evaluation-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const IdSchema = z.string().uuid();
const SaveAnswerSchema = z.object({
  preguntaId: z.string().uuid(),
  opcionId: z.string().uuid().nullable(),
});

/**
 * Autosaves or clears a student's answer for a question inside an active attempt.
 */
export async function PATCH(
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

  const parsed = SaveAnswerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_answer_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = await saveEvaluationAnswer(getDb(), auth.actor, {
    sesionId: id,
    preguntaId: parsed.data.preguntaId,
    opcionId: parsed.data.opcionId,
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

  if (result.status === "invalid_question_or_option") {
    return NextResponse.json(
      { error: "invalid_question_or_option" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      preguntaId: result.preguntaId,
      opcionId: result.opcionId,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
