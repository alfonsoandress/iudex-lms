import { describe, expect, it } from "vitest";
import { calculateEvaluationScore } from "./scoring";

describe("calculateEvaluationScore", () => {
  it("applies standard 1/4 penalty per error and computes blanks", () => {
    const result = calculateEvaluationScore({
      totalPreguntas: 20,
      aciertos: 14,
      fallos: 4,
    });

    expect(result).toEqual({
      totalPreguntas: 20,
      aciertos: 14,
      fallos: 4,
      blancas: 2,
      puntuacionBruta: 13,
      notaSobre10: 6.5,
      porcentajeAciertos: 70,
    });
  });

  it("clamps negative raw scores to 0 on the 0-10 scale", () => {
    const result = calculateEvaluationScore({
      totalPreguntas: 10,
      aciertos: 1,
      fallos: 8,
    });

    expect(result.puntuacionBruta).toBe(-1);
    expect(result.notaSobre10).toBe(0);
    expect(result.blancas).toBe(1);
  });

  it("handles zero questions and custom penalty cleanly", () => {
    expect(
      calculateEvaluationScore({ totalPreguntas: 0, aciertos: 0, fallos: 0 })
        .notaSobre10,
    ).toBe(0);

    const noPenalty = calculateEvaluationScore({
      totalPreguntas: 10,
      aciertos: 8,
      fallos: 2,
      penaltyPerError: 0,
    });
    expect(noPenalty.notaSobre10).toBe(8);
  });
});
