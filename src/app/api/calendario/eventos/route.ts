import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import {
  createCalendarEvent,
  listCalendarEvents,
} from "@/lib/calendar/events-service";
import { getPublicEnv } from "@/lib/env/public";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const CreateEventSchema = z.object({
  titulo: z.string().trim().min(2).max(160),
  descripcion: z.string().trim().max(1000).optional().nullable(),
  curso: z.string().trim().min(1).max(80).default("General"),
  fechaInicio: z.string().datetime(),
  fechaFin: z.string().datetime().optional().nullable(),
  enlace: z.string().trim().max(500).optional().nullable(),
});

export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;

  const eventos = await listCalendarEvents(getDb(), auth.actor);
  return NextResponse.json(
    { eventos },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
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

  const parsed = CreateEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_event_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const created = await createCalendarEvent(getDb(), auth.actor, {
      titulo: parsed.data.titulo,
      descripcion: parsed.data.descripcion ?? null,
      curso: parsed.data.curso,
      fechaInicio: new Date(parsed.data.fechaInicio),
      fechaFin: parsed.data.fechaFin ? new Date(parsed.data.fechaFin) : null,
      enlace: parsed.data.enlace ?? null,
    });

    return NextResponse.json(
      { ok: true, id: created.id },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "invalid_event_link" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
}
