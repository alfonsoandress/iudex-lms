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
    <div className="mt-3 flex items-center gap-2 text-xs text-slate-300">
      <span
        aria-hidden="true"
        className={
          status === "active"
            ? "inline-block h-2 w-2 rounded-full bg-emerald-400"
            : "inline-block h-2 w-2 rounded-full bg-amber-400"
        }
      />
      <span>
        {status === "active" ? "Sesión activa" : "Reconectando sesión..."}
      </span>
    </div>
  );
}
