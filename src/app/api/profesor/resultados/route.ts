import { NextResponse } from "next/server";
import { getDb } from "@/db/singleton";
import { getTeacherResultsOverview } from "@/lib/admin/results-service";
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

  const resultados = await getTeacherResultsOverview(getDb(), auth.actor);
  return NextResponse.json(
    { resultados },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
