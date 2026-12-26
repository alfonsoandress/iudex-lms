import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";
import { markThreadAsRead } from "@/lib/tutoring/tutoring-service";

const MarkReadSchema = z.object({
  alumnoId: z.string().uuid().optional(),
});

/**
 * Marks unread messages addressed to the authenticated actor in a tutoring
 * thread as read.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const publicEnv = getPublicEnv();
  if (
    !isTrustedMutationOrigin({
      originHeader: request.headers.get("origin"),
      allowedAppUrl: publicEnv.NEXT_PUBLIC_APP_URL,
    })
  ) {
    return NextResponse.json(
      { error: "invalid_origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  let alumnoId: string | undefined;
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const parsed = MarkReadSchema.safeParse(await request.json());
      if (!parsed.success) {
        return NextResponse.json(
          { error: "invalid_payload" },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }
      alumnoId = parsed.data.alumnoId;
    } catch {
      return NextResponse.json(
        { error: "invalid_json" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const result = await markThreadAsRead(getDb(), auth.actor, { alumnoId });
  return NextResponse.json(
    { ok: true, updatedCount: result.updatedCount },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
