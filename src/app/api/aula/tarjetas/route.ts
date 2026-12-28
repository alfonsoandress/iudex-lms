import { NextResponse } from "next/server";
import { getDb } from "@/db/singleton";
import { listAuthorizedFlashcardDecks } from "@/lib/flashcards/flashcard-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";

export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;

  const mazos = await listAuthorizedFlashcardDecks(getDb(), auth.actor);
  return NextResponse.json(
    { mazos },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
