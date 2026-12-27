import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getStudentTrackingDetail } from "@/lib/admin/tracking-service";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";

const IdSchema = z.string().uuid();

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ perfilId: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;
  if (auth.actor.rol !== "profesor") {
    return NextResponse.json(
      { error: "teacher_role_required" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { perfilId } = await context.params;
  if (!IdSchema.safeParse(perfilId).success) {
    return NextResponse.json(
      { error: "invalid_profile_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const detalle = await getStudentTrackingDetail(getDb(), auth.actor, perfilId);
  if (!detalle) {
    return NextResponse.json(
      { error: "student_not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { detalle },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
