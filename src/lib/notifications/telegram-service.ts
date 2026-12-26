import { statfs } from "node:fs/promises";
import { and, asc, eq, lt, lte } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import {
  entregasNotificacion,
  outboxNotificaciones,
} from "@/db/schema/operations";

type Db = DatabaseConnection["db"];

export type TelegramChannel = "telegram_grupo" | "telegram_profesor";

/**
 * Idempotently enqueues a Telegram notification in PostgreSQL outbox.
 */
export async function enqueueTelegramNotification(
  db: Db,
  params: {
    canal: TelegramChannel;
    tipoEvento: string;
    claveIdempotencia: string;
    text: string;
    meta?: Record<string, unknown>;
  },
): Promise<{ enqueued: boolean }> {
  const inserted = await db
    .insert(outboxNotificaciones)
    .values({
      canal: params.canal,
      tipoEvento: params.tipoEvento,
      claveIdempotencia: params.claveIdempotencia,
      payload: { text: params.text, ...(params.meta ?? {}) },
      estado: "pendiente",
    })
    .onConflictDoNothing({
      target: outboxNotificaciones.claveIdempotencia,
    })
    .returning({ id: outboxNotificaciones.id });

  return { enqueued: inserted.length > 0 };
}

/**
 * Delivers pending outbox messages via Telegram Bot API with exponential backoff
 * and full delivery audit trail in entregas_notificacion.
 */
export async function processPendingTelegramOutbox(
  db: Db,
  params: {
    botToken?: string;
    studentsChatId?: string;
    teacherChatId?: string;
    now?: Date;
    fetchImpl?: typeof fetch;
  },
): Promise<{ processed: number; sent: number; failed: number }> {
  if (!params.botToken) {
    return { processed: 0, sent: 0, failed: 0 };
  }

  const now = params.now ?? new Date();
  const fetchFn = params.fetchImpl ?? fetch;

  const pending = await db
    .select()
    .from(outboxNotificaciones)
    .where(
      and(
        eq(outboxNotificaciones.estado, "pendiente"),
        lte(outboxNotificaciones.siguienteIntentoEn, now),
        lt(outboxNotificaciones.intentos, outboxNotificaciones.maxIntentos),
      ),
    )
    .orderBy(asc(outboxNotificaciones.creadoEn))
    .limit(20);

  let sent = 0;
  let failed = 0;

  for (const item of pending) {
    const chatId =
      item.canal === "telegram_grupo"
        ? params.studentsChatId
        : params.teacherChatId;

    if (!chatId) {
      continue;
    }

    const text =
      typeof item.payload.text === "string"
        ? item.payload.text
        : JSON.stringify(item.payload);

    let ok = false;
    let statusCode = 0;
    let messageId: string | null = null;
    let errorDetail: string | null = null;

    try {
      const response = await fetchFn(
        `https://api.telegram.org/bot${params.botToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            disable_web_page_preview: true,
          }),
        },
      );
      statusCode = response.status;
      if (response.ok) {
        const json = (await response.json()) as {
          ok?: boolean;
          result?: { message_id?: number };
        };
        ok = Boolean(json.ok);
        messageId = json.result?.message_id
          ? String(json.result.message_id)
          : null;
      } else {
        errorDetail = `HTTP ${response.status}`;
      }
    } catch (err: unknown) {
      errorDetail = err instanceof Error ? err.message : "network_error";
    }

    await db.insert(entregasNotificacion).values({
      outboxId: item.id,
      proveedorMensajeId: messageId,
      codigoHttp: statusCode || null,
      exitoso: ok,
      detalleError: errorDetail,
    });

    const nextAttempts = item.intentos + 1;
    if (ok) {
      sent += 1;
      await db
        .update(outboxNotificaciones)
        .set({
          estado: "enviada",
          intentos: nextAttempts,
          enviadoEn: now,
          ultimoError: null,
        })
        .where(eq(outboxNotificaciones.id, item.id));
    } else {
      failed += 1;
      const exhausted = nextAttempts >= item.maxIntentos;
      const backoffMs = Math.min(60 * 60_000, 60_000 * 2 ** item.intentos);
      await db
        .update(outboxNotificaciones)
        .set({
          estado: exhausted ? "fallida" : "pendiente",
          intentos: nextAttempts,
          siguienteIntentoEn: new Date(now.getTime() + backoffMs),
          ultimoError: errorDetail,
        })
        .where(eq(outboxNotificaciones.id, item.id));
    }
  }

  return { processed: pending.length, sent, failed };
}

/**
 * Checks disk utilization on mediaRootPath and enqueues an idempotent daily
 * Telegram alert for the teacher if usage exceeds thresholdPercent (default 80%).
 */
export async function checkDiskUsageAndAlert(
  db: Db,
  params: { mediaRootPath: string; thresholdPercent?: number; now?: Date },
): Promise<{ usagePercent: number | null; alerted: boolean }> {
  const threshold = params.thresholdPercent ?? 80;
  const now = params.now ?? new Date();

  try {
    const stats = await statfs(params.mediaRootPath);
    const total = stats.blocks * stats.bsize;
    const free = stats.bavail * stats.bsize;
    if (total <= 0) return { usagePercent: null, alerted: false };

    const usagePercent = Math.round(((total - free) / total) * 100);
    if (usagePercent >= threshold) {
      const dayKey = now.toISOString().slice(0, 10);
      const res = await enqueueTelegramNotification(db, {
        canal: "telegram_profesor",
        tipoEvento: "disk_usage_high",
        claveIdempotencia: `disk-alert:${dayKey}`,
        text: `⚠️ Alerta IUDEX: uso de disco al ${usagePercent}% en ${params.mediaRootPath}. Revisa /data/tmp-pdf y logs Docker.`,
      });
      return { usagePercent, alerted: res.enqueued };
    }
    return { usagePercent, alerted: false };
  } catch {
    return { usagePercent: null, alerted: false };
  }
}
