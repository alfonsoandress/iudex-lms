import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getCompletedEvaluationReview } from "@/lib/evaluation/evaluation-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";

const IdSchema = z.string().uuid();

/**
 * Returns the full post-submission review for a completed evaluation attempt.
 * Students can only inspect their own completed attempts; teachers can inspect any.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "invalid_session_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const revision = await getCompletedEvaluationReview(getDb(), auth.actor, id);
  if (!revision) {
    return NextResponse.json(
      { error: "attempt_not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { revision },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
