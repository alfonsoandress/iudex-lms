import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { deleteCalendarEvent } from "@/lib/calendar/events-service";
import { getPublicEnv } from "@/lib/env/public";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const IdSchema = z.string().uuid();

export async function DELETE(
  request: NextRequest,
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

  if (
    !isTrustedMutationOrigin({
      originHeader: request.headers.get("origin"),
      allowedAppUrl: getPublicEnv().NEXT_PUBLIC_APP_URL,
    })
  ) {
    return NextResponse.json(
      { error: "invalid_origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "invalid_event_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const res = await deleteCalendarEvent(getDb(), auth.actor, id);
  if (!res.deleted) {
    return NextResponse.json(
      { error: "not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { ok: true },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
