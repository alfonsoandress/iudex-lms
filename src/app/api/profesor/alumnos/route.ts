import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import {
  inviteOrUpdateStudent,
  listWhitelistAndStudents,
} from "@/lib/admin/students-service";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const InviteStudentSchema = z.object({
  email: z.string().email(),
  nombre: z.string().trim().min(2).max(120),
  dni: z.string().trim().max(20).optional().nullable(),
  rol: z.enum(["alumno", "profesor"]).optional(),
  cuerpoOposicion: z
    .enum(["auxilio_judicial", "tramitacion_procesal"])
    .optional(),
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

  const alumnos = await listWhitelistAndStudents(getDb(), auth.actor);
  return NextResponse.json(
    { alumnos },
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

  const parsed = InviteStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_student_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const db = getDb();
  const result = await inviteOrUpdateStudent(db, auth.actor, parsed.data);

  await recordAuditEvent(db, {
    perfilId: auth.actor.perfilId,
    tipoEvento: "whitelist_student_upserted",
    recurso: `/api/profesor/alumnos/${result.autorizacionId}`,
    rawIp: auth.rawIp,
    rawUserAgent: auth.rawUserAgent,
    hashSalt: getServerEnv().SECURITY_HASH_SALT,
    metadatos: { autorizacionId: result.autorizacionId },
  });

  return NextResponse.json(
    { ok: true, ...result },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
