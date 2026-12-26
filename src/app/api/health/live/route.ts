import { NextResponse } from "next/server";

/**
 * Lightweight liveness probe without secrets or external dependencies.
 */
export function GET() {
  return NextResponse.json(
    { status: "ok" },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
