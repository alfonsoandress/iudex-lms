import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import {
  setStudentAccessState,
  setStudentCuerpoOposicion,
} from "@/lib/admin/students-service";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const IdSchema = z.string().uuid();
const UpdateStudentSchema = z
  .object({
    estado: z.enum(["invitado", "activo", "revocado"]).optional(),
    cuerpoOposicion: z
      .enum(["auxilio_judicial", "tramitacion_procesal"])
      .optional(),
  })
  .refine(
    (data) => data.estado !== undefined || data.cuerpoOposicion !== undefined,
    { message: "At least one field must be provided" },
  );

export async function PATCH(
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
      { error: "invalid_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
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

  const parsed = UpdateStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_student_update" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const db = getDb();
  let updated = false;

  if (parsed.data.estado !== undefined) {
    const res = await setStudentAccessState(db, auth.actor, {
      autorizacionId: id,
      estado: parsed.data.estado,
    });
    updated = updated || res.updated;
  }

  if (parsed.data.cuerpoOposicion !== undefined) {
    const res = await setStudentCuerpoOposicion(db, auth.actor, {
      autorizacionId: id,
      cuerpoOposicion: parsed.data.cuerpoOposicion,
    });
    updated = updated || res.updated;
  }

  if (!updated) {
    return NextResponse.json(
      { error: "not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  await recordAuditEvent(db, {
    perfilId: auth.actor.perfilId,
    tipoEvento:
      parsed.data.cuerpoOposicion !== undefined &&
      parsed.data.estado === undefined
        ? "student_cuerpo_oposicion_changed"
        : "whitelist_state_changed",
    recurso: `/api/profesor/alumnos/${id}`,
    rawIp: auth.rawIp,
    rawUserAgent: auth.rawUserAgent,
    hashSalt: getServerEnv().SECURITY_HASH_SALT,
    metadatos: {
      autorizacionId: id,
      ...(parsed.data.estado !== undefined
        ? { estado: parsed.data.estado }
        : {}),
      ...(parsed.data.cuerpoOposicion !== undefined
        ? { cuerpoOposicion: parsed.data.cuerpoOposicion }
        : {}),
    },
  });

  return NextResponse.json(
    {
      ok: true,
      ...(parsed.data.estado !== undefined
        ? { estado: parsed.data.estado }
        : {}),
      ...(parsed.data.cuerpoOposicion !== undefined
        ? { cuerpoOposicion: parsed.data.cuerpoOposicion }
        : {}),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
