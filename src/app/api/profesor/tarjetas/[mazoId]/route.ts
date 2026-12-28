import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getTeacherFlashcardDeckAnalytics } from "@/lib/admin/flashcard-results-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";

const UuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ mazoId: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;
  if (auth.actor.rol !== "profesor") {
    return NextResponse.json(
      { error: "teacher_role_required" },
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

  const detail = await getTeacherFlashcardDeckAnalytics(
    getDb(),
    auth.actor,
    mazoId,
  );
  if (!detail) {
    return NextResponse.json(
      { error: "not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(detail, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
