import type { NextRequest } from "next/server";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import {
  getTutoringNotificationHub,
  type Unsubscribe,
} from "@/lib/tutoring/notification-hub";
import {
  canReceiveTutoringEvent,
  formatSseComment,
  formatSseEvent,
  SSE_CLIENT_RETRY_MS,
  SSE_KEEP_ALIVE_INTERVAL_MS,
} from "@/lib/tutoring/sse-events";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Real-time tutoring stream over Server-Sent Events backed by PostgreSQL LISTEN/NOTIFY.
 * Each connection only receives events it is authorized to see.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const actor = auth.actor;
  const hub = getTutoringNotificationHub();
  const encoder = new TextEncoder();
  let closeStream: (() => Promise<void>) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let unsubscribe: Unsubscribe | null = null;
      let keepAlive: ReturnType<typeof setInterval> | null = null;

      const close = async () => {
        if (closed) {
          return;
        }
        closed = true;
        if (keepAlive) {
          clearInterval(keepAlive);
        }
        request.signal.removeEventListener("abort", onAbort);
        if (unsubscribe) {
          await unsubscribe();
        }
        try {
          controller.close();
        } catch {
          // Stream already closed by the runtime.
        }
      };

      const send = (frame: string) => {
        if (closed) {
          return;
        }
        try {
          controller.enqueue(encoder.encode(frame));
        } catch {
          void close();
        }
      };

      const onAbort = () => {
        void close();
      };

      closeStream = close;
      request.signal.addEventListener("abort", onAbort);

      send(`retry: ${SSE_CLIENT_RETRY_MS}\n\n`);

      try {
        unsubscribe = await hub.subscribe((payload) => {
          if (canReceiveTutoringEvent(actor, payload)) {
            send(formatSseEvent("message", payload, payload.messageId));
          }
        });
      } catch {
        send(formatSseEvent("error", { error: "realtime_unavailable" }));
        await close();
        return;
      }

      // The client may have disconnected while the LISTEN connection was opening.
      if (closed) {
        await unsubscribe();
        return;
      }

      send(formatSseEvent("ready", { rol: actor.rol }));
      keepAlive = setInterval(
        () => send(formatSseComment("keep-alive")),
        SSE_KEEP_ALIVE_INTERVAL_MS,
      );
    },
    async cancel() {
      if (closeStream) {
        await closeStream();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
