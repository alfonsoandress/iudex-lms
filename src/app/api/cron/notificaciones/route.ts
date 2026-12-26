import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/singleton";
import { getServerEnv } from "@/lib/env/server";
import {
  checkDiskUsageAndAlert,
  processPendingTelegramOutbox,
} from "@/lib/notifications/telegram-service";
import { cleanupExpiredTempPdfs } from "@/lib/pdf/watermark-engine";
import { closeInactiveSessions } from "@/lib/sessions/heartbeat-service";

function isValidCronSecret(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Periodic maintenance & notification worker endpoint protected by CRON_SECRET.
 * Closes inactive study sessions, cleans expired temporary PDFs, checks disk usage,
 * and delivers pending Telegram outbox notifications.
 */
export async function POST(request: NextRequest) {
  const env = getServerEnv();
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  if (!isValidCronSecret(token, env.CRON_SECRET)) {
    return NextResponse.json(
      { error: "unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const db = getDb();
  const [closedSessions, cleanedPdfs, diskStatus, telegramResult] =
    await Promise.all([
      closeInactiveSessions(db),
      cleanupExpiredTempPdfs(db, { pdfTmpPath: env.PDF_TMP_PATH }),
      checkDiskUsageAndAlert(db, { mediaRootPath: env.MEDIA_ROOT_PATH }),
      processPendingTelegramOutbox(db, {
        botToken: env.TELEGRAM_BOT_TOKEN,
        studentsChatId: env.TELEGRAM_STUDENTS_CHAT_ID,
        teacherChatId: env.TELEGRAM_TEACHER_CHAT_ID,
      }),
    ]);

  return NextResponse.json(
    {
      ok: true,
      closedSessions,
      cleanedPdfs,
      diskStatus,
      telegramResult,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
