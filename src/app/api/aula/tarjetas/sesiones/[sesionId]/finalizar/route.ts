import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { finalizeFlashcardSession } from "@/lib/flashcards/flashcard-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const UuidSchema = z.string().uuid();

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

  const sesion = await finalizeFlashcardSession(getDb(), auth.actor, sesionId);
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
}
