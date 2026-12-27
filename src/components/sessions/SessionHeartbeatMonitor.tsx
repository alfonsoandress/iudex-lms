"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const HEARTBEAT_MS = 60_000;

/**
 * Sends a silent lightweight heartbeat every 60s strictly while the desktop tab
 * is visible and redirects immediately if another login supersedes this session.
 */
export function SessionHeartbeatMonitor() {
  const router = useRouter();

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
        }
      } catch {
        // Transient network error; next interval will retry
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

  return null;
}
