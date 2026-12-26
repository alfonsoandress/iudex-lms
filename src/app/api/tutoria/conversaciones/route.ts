import { NextResponse } from "next/server";
import { getDb } from "@/db/singleton";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { listTeacherConversations } from "@/lib/tutoring/tutoring-service";

/**
 * Returns the teacher's Slack-style tutoring inbox with live student presence
 * and unread counters. Strictly restricted to the teacher role.
 */
export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  if (auth.actor.rol !== "profesor") {
    return NextResponse.json(
      { error: "teacher_role_required" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const conversaciones = await listTeacherConversations(getDb(), auth.actor);
  return NextResponse.json(
    { conversaciones },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
