import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { setStudentCourseEnrollments } from "@/lib/aula/enrollment-service";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const IdSchema = z.string().uuid();
const EnrollmentsSchema = z.object({
  bloqueIds: z.array(z.string().uuid()).max(50),
});

/**
 * Replaces the enrolled course/bloque list for a student profile (teacher-only).
 */
export async function PUT(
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
      { error: "invalid_perfil_id" },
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

  const parsed = EnrollmentsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_enrollments_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const db = getDb();
  const result = await setStudentCourseEnrollments(db, auth.actor, {
    perfilId: id,
    bloqueIds: parsed.data.bloqueIds,
  });

  await recordAuditEvent(db, {
    perfilId: auth.actor.perfilId,
    tipoEvento: "student_course_enrollments_updated",
    recurso: `/api/profesor/alumnos/${id}/matriculas`,
    rawIp: auth.rawIp,
    rawUserAgent: auth.rawUserAgent,
    hashSalt: getServerEnv().SECURITY_HASH_SALT,
    metadatos: { targetPerfilId: id, enrolledCount: result.enrolledCount },
  });

  return NextResponse.json(
    { ok: true, enrolledCount: result.enrolledCount },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
