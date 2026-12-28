import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import {
  getTeacherFileExplorerTree,
  setMaterialsVisibilityBatch,
} from "@/lib/admin/explorer-service";
import { getPublicEnv } from "@/lib/env/public";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const ToggleVisibilitySchema = z
  .object({
    materialIds: z.array(z.string().uuid()).max(1000).default([]),
    evaluacionIds: z.array(z.string().uuid()).max(1000).default([]),
    mazoIds: z.array(z.string().uuid()).max(1000).default([]),
    visible: z.boolean(),
  })
  .refine(
    (data) =>
      data.materialIds.length +
        data.evaluacionIds.length +
        data.mazoIds.length >
      0,
    "At least one materialId, evaluacionId, or mazoId is required",
  );

export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;
  if (auth.actor.rol !== "profesor") {
    return NextResponse.json(
      { error: "teacher_role_required" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const arbol = await getTeacherFileExplorerTree(getDb(), auth.actor);
  return NextResponse.json(
    { arbol },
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

  const parsed = ToggleVisibilitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_visibility_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const res = await setMaterialsVisibilityBatch(
    getDb(),
    auth.actor,
    parsed.data,
  );

  return NextResponse.json(
    { ok: true, updatedCount: res.updatedCount },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
