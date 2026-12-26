"use client";

import { useEffect, useRef } from "react";
import type { IntegrityIncidentType } from "@/lib/evaluation/integrity-service";

export interface ExamIntegrityMonitorProps {
  sesionId: string;
  active: boolean;
  onIncidentRecorded: (info: { totalIncidents: number; frozen: boolean }) => void;
}

const DEBOUNCE_WINDOW_MS = 1_500;

/**
 * Non-invasive passive integrity monitor active only during an in-progress exam.
 * Reports tab switches, window focus loss, and copy attempts without camera/mic access.
 */
export function ExamIntegrityMonitor({
  sesionId,
  active,
  onIncidentRecorded,
}: ExamIntegrityMonitorProps) {
  const lastReportAtRef = useRef<number>(0);

  useEffect(() => {
    if (!active) {
      return;
    }

    async function reportIncident(tipo: IntegrityIncidentType) {
      const now = Date.now();
      if (now - lastReportAtRef.current < DEBOUNCE_WINDOW_MS) {
        return;
      }
      lastReportAtRef.current = now;

      try {
        const response = await fetch(
          `/api/aula/intentos/${encodeURIComponent(sesionId)}/incidencias`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tipo }),
          },
        );

        if (response.ok) {
          const data = (await response.json()) as {
            totalIncidents: number;
            frozen: boolean;
          };
          onIncidentRecorded(data);
        }
      } catch {
        // Ignore transient network errors in passive monitoring.
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        void reportIncident("tab_hidden");
      }
    }

    function handleWindowBlur() {
      void reportIncident("window_blur");
    }

    function handleClipboard(event: ClipboardEvent) {
      event.preventDefault();
      void reportIncident("clipboard_attempt");
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("copy", handleClipboard);
    document.addEventListener("cut", handleClipboard);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("copy", handleClipboard);
      document.removeEventListener("cut", handleClipboard);
    };
  }, [active, onIncidentRecorded, sesionId]);

  return null;
}
