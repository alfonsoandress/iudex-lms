import { NextResponse } from "next/server";
import { getDb } from "@/db/singleton";
import { listStudentFailedQuestions } from "@/lib/evaluation/failed-questions-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";

/**
 * Returns the authenticated student's consolidated failed-questions notebook
 * from completed evaluation attempts.
 */
export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const fallos = await listStudentFailedQuestions(getDb(), auth.actor);
  return NextResponse.json(
    { fallos },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
