import { describe, expect, it } from "vitest";
import { evaluateCalendarState, formatMadridDateTime } from "./madrid";

describe("Europe/Madrid calendar helpers", () => {
  it("formats winter (CET +01:00) and summer (CEST +02:00) timestamps accurately", () => {
    const winter = new Date("2026-01-15T07:00:00Z"); // 08:00 CET
    const summer = new Date("2026-07-15T06:00:00Z"); // 08:00 CEST

    expect(formatMadridDateTime(winter)).toContain("08:00");
    expect(formatMadridDateTime(summer)).toContain("08:00");
  });

  it("evaluates disponible, proximo, and oculto states around publication boundary", () => {
    const pubAt = new Date("2026-06-15T08:00:00+02:00");
    const oneSecondBefore = new Date("2026-06-15T07:59:59+02:00");
    const exactMoment = new Date("2026-06-15T08:00:00+02:00");

    expect(
      evaluateCalendarState(
        { estadoVisibilidad: "publicado", fechaPublicacion: pubAt },
        oneSecondBefore,
      ),
    ).toBe("proximo");

    expect(
      evaluateCalendarState(
        { estadoVisibilidad: "publicado", fechaPublicacion: pubAt },
        exactMoment,
      ),
    ).toBe("disponible");

    expect(
      evaluateCalendarState(
        { estadoVisibilidad: "bloqueado", fechaPublicacion: pubAt },
        exactMoment,
      ),
    ).toBe("oculto");

    expect(
      evaluateCalendarState(
        { estadoVisibilidad: "borrador", fechaPublicacion: null },
        exactMoment,
      ),
    ).toBe("oculto");
  });
});
