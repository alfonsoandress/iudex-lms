import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { recordFlashcardAnswer } from "@/lib/flashcards/flashcard-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const UuidSchema = z.string().uuid();
const RecordAnswerSchema = z.object({
  tarjetaId: z.string().uuid(),
  acertada: z.boolean(),
  pistaUsada: z.boolean().default(false),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sesionId: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;

  if (
    !isTrustedMutationOrigin({
      originHeader: request.headers.get("origin"),
      allowedAppUrl: getPublicEnv().NEXT_PUBLIC_APP_URL,
    })
  ) {
    return NextResponse.json(
      { error: "invalid_origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { sesionId } = await context.params;
  if (!UuidSchema.safeParse(sesionId).success) {
    return NextResponse.json(
      { error: "invalid_sesion_id" },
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

  const parsed = RecordAnswerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_answer_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const sesion = await recordFlashcardAnswer(getDb(), auth.actor, {
      sesionId,
      tarjetaId: parsed.data.tarjetaId,
      acertada: parsed.data.acertada,
      pistaUsada: parsed.data.pistaUsada,
    });
    if (!sesion) {
      return NextResponse.json(
        { error: "not_found_or_forbidden" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { sesion },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof Error && err.message === "card_not_in_active_round") {
      return NextResponse.json(
        { error: "card_not_in_active_round" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw err;
  }
}
