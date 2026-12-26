import { describe, expect, it } from "vitest";
import {
  canReceiveTutoringEvent,
  formatSseComment,
  formatSseEvent,
  parseTutoringNotifyPayload,
} from "./sse-events";
import type { TutoringNotifyPayload } from "./tutoring-service";

const ALUMNO_A = "11111111-1111-4111-8111-111111111111";
const ALUMNO_B = "22222222-2222-4222-8222-222222222222";
const PROFESOR = "33333333-3333-4333-8333-333333333333";

const payload: TutoringNotifyPayload = {
  type: "new_message",
  messageId: "44444444-4444-4444-8444-444444444444",
  alumnoId: ALUMNO_A,
  emisorId: ALUMNO_A,
  receptorId: PROFESOR,
  creadoEn: "2026-12-26T15:00:00.000Z",
};

describe("tutoring SSE events", () => {
  it("parses valid NOTIFY payloads and rejects malformed or spoofed ones", () => {
    expect(parseTutoringNotifyPayload(JSON.stringify(payload))).toEqual(payload);
    expect(parseTutoringNotifyPayload(undefined)).toBeNull();
    expect(parseTutoringNotifyPayload("not-json")).toBeNull();
    expect(
      parseTutoringNotifyPayload(JSON.stringify({ ...payload, type: "other" })),
    ).toBeNull();
    expect(
      parseTutoringNotifyPayload(
        JSON.stringify({ ...payload, alumnoId: "../../etc" }),
      ),
    ).toBeNull();
  });

  it("delivers events only to the owning student or to teachers", () => {
    expect(
      canReceiveTutoringEvent({ perfilId: ALUMNO_A, rol: "alumno" }, payload),
    ).toBe(true);
    expect(
      canReceiveTutoringEvent({ perfilId: ALUMNO_B, rol: "alumno" }, payload),
    ).toBe(false);
    expect(
      canReceiveTutoringEvent({ perfilId: PROFESOR, rol: "profesor" }, payload),
    ).toBe(true);
  });

  it("formats EventSource frames without allowing header injection", () => {
    expect(formatSseEvent("message", { ok: true }, "abc")).toBe(
      'id: abc\nevent: message\ndata: {"ok":true}\n\n',
    );
    expect(formatSseEvent("ev\nil", { a: "x\ny" })).toBe(
      'event: evil\ndata: {"a":"x\\ny"}\n\n',
    );
    expect(formatSseComment("keep-alive")).toBe(": keep-alive\n\n");
  });
});
