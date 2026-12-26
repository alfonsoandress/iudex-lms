import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import {
  listManageableCalendarItems,
  updateCalendarVisibility,
} from "@/lib/admin/calendar-service";
import { getPublicEnv } from "@/lib/env/public";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const UpdateCalendarSchema = z.object({
  kind: z.enum(["material", "evaluacion"]),
  id: z.string().uuid(),
  estadoVisibilidad: z.enum([
    "borrador",
    "programado",
    "publicado",
    "bloqueado",
  ]),
  fechaPublicacion: z.string().datetime().nullable(),
});

export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;
  if (auth.actor.rol !== "profesor") {
    return NextResponse.json(
      { error: "teacher_role_required" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const items = await listManageableCalendarItems(getDb(), auth.actor);
  return NextResponse.json(
    { items },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: NextRequest) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_json" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = UpdateCalendarSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_calendar_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const res = await updateCalendarVisibility(getDb(), auth.actor, {
    kind: parsed.data.kind,
    id: parsed.data.id,
    estadoVisibilidad: parsed.data.estadoVisibilidad,
    fechaPublicacion: parsed.data.fechaPublicacion
      ? new Date(parsed.data.fechaPublicacion)
      : null,
  });

  if (!res.updated) {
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
