import { NextResponse } from "next/server";
import { getDb } from "@/db/singleton";
import { getTeacherFlashcardsOverview } from "@/lib/admin/flashcard-results-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";

export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;
  if (auth.actor.rol !== "profesor") {
    return NextResponse.json(
      { error: "teacher_role_required" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const overview = await getTeacherFlashcardsOverview(getDb(), auth.actor);
  return NextResponse.json(overview, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
