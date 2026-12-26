import { NextResponse } from "next/server";
import { getDb } from "@/db/singleton";
import { getTeacherAnalyticsOverview } from "@/lib/admin/analytics-service";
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

  const analitica = await getTeacherAnalyticsOverview(getDb(), auth.actor);
  return NextResponse.json(
    { analitica },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
