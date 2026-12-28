import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getFlashcardSessionState } from "@/lib/flashcards/flashcard-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";

const UuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ sesionId: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;

  const { sesionId } = await context.params;
  if (!UuidSchema.safeParse(sesionId).success) {
    return NextResponse.json(
      { error: "invalid_sesion_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const sesion = await getFlashcardSessionState(getDb(), auth.actor, sesionId);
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
