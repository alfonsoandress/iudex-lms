"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const HEARTBEAT_MS = 60_000;

/**
 * Sends a lightweight heartbeat every 60s strictly while the desktop tab is visible.
 * Redirects immediately to Landing if another login supersedes this session.
 */
export function SessionHeartbeatMonitor() {
  const router = useRouter();
  const [status, setStatus] = useState<"active" | "reconnecting">("active");

  useEffect(() => {
    let active = true;

    async function sendHeartbeat() {
      if (!active || document.visibilityState !== "visible") {
        return;
      }
      try {
        const res = await fetch("/api/sesiones/heartbeat", {
          method: "POST",
          cache: "no-store",
        });

        if (res.status === 401) {
          const data = (await res.json().catch(() => ({}))) as {
            reason?: string;
          };
          const reason = data.reason ?? "session_expired";
          active = false;
          router.replace(`/?reason=${encodeURIComponent(reason)}`);
          return;
        }

        if (active) {
          setStatus(res.ok ? "active" : "reconnecting");
        }
      } catch {
        if (active) {
          setStatus("reconnecting");
        }
      }
    }

    const intervalId = window.setInterval(sendHeartbeat, HEARTBEAT_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void sendHeartbeat();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [router]);

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
        status === "active"
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-amber-400/30 bg-amber-400/10 text-amber-200"
      }`}
    >
      <span
        aria-hidden="true"
        className={
          status === "active"
            ? "inline-block h-1.5 w-1.5 rounded-full bg-emerald-400"
            : "inline-block h-1.5 w-1.5 rounded-full bg-amber-300"
        }
      />
      <span>{status === "active" ? "Sesión activa" : "Reconectando..."}</span>
    </div>
  );
}
