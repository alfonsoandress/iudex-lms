import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { startFlashcardSession } from "@/lib/flashcards/flashcard-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const UuidSchema = z.string().uuid();
const StartSessionSchema = z.object({
  apartadoNumero: z.number().int().positive().nullable().default(null),
  ordenAleatorio: z.boolean().optional().default(false),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ mazoId: string }> },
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

  const { mazoId } = await context.params;
  if (!UuidSchema.safeParse(mazoId).success) {
    return NextResponse.json(
      { error: "invalid_mazo_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = StartSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_session_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const sesion = await startFlashcardSession(getDb(), auth.actor, {
      mazoId,
      apartadoNumero: parsed.data.apartadoNumero,
      ordenAleatorio: parsed.data.ordenAleatorio,
    });

    if (!sesion) {
      return NextResponse.json(
        { error: "not_found_or_forbidden" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { sesion },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof Error && err.message === "no_cards_for_selection") {
      return NextResponse.json(
        { error: "no_cards_for_selection" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw err;
  }
}
