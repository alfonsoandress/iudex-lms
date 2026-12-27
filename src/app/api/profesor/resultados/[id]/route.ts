import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getEvaluationInternalResults } from "@/lib/admin/results-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";

const IdSchema = z.string().uuid();

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;
  if (auth.actor.rol !== "profesor") {
    return NextResponse.json(
      { error: "teacher_role_required" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "invalid_evaluation_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const resultados = await getEvaluationInternalResults(getDb(), auth.actor, id);
  if (!resultados) {
    return NextResponse.json(
      { error: "evaluation_not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { resultados },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
