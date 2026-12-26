import { NextResponse } from "next/server";
import { getDb } from "@/db/singleton";
import { listAuthorizedEvaluations } from "@/lib/evaluation/evaluation-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";

/**
 * Lists authorized tests and Casos Prácticos for the authenticated user.
 */
export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const evaluaciones = await listAuthorizedEvaluations(getDb(), auth.actor);
  return NextResponse.json(
    { evaluaciones },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
