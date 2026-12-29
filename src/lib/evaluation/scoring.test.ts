import { describe, expect, it } from "vitest";
import {
  calculateEvaluationScore,
  getScoringRule,
  resolveModalidadExamen,
} from "./scoring";

describe("calculateEvaluationScore (Auxilio Judicial & Tramitación Procesal)", () => {
  it("applies Auxilio Judicial test scoring (+0,60 / -0,15) over 100 questions (max 60 pts)", () => {
    const result = calculateEvaluationScore({
      totalPreguntas: 100,
      aciertos: 80,
      fallos: 12,
      cuerpo: "auxilio_judicial",
      modalidad: "test",
    });

    expect(result.blancas).toBe(8);
    expect(result.puntosAcierto).toBe(0.6);
    expect(result.penalizacionFallo).toBe(0.15);
    expect(result.puntuacionMaxima).toBe(60);
    expect(result.puntuacionBruta).toBe(46.2);
    expect(result.puntuacionOficial).toBe(46.2);
    expect(result.notaSobre10).toBe(7.7);
    expect(result.porcentajeAciertos).toBe(80);
  });

  it("applies Auxilio Judicial caso práctico scoring (+1,00 / -0,25) over 40 questions (max 40 pts)", () => {
    const result = calculateEvaluationScore({
      totalPreguntas: 40,
      aciertos: 30,
      fallos: 4,
      cuerpo: "auxilio_judicial",
      modalidad: "caso_practico",
    });

    expect(result.blancas).toBe(6);
    expect(result.puntosAcierto).toBe(1);
    expect(result.penalizacionFallo).toBe(0.25);
    expect(result.puntuacionMaxima).toBe(40);
    expect(result.puntuacionOficial).toBe(29);
    expect(result.notaSobre10).toBe(7.25);
  });

  it("applies Tramitación Procesal caso práctico scoring (+2,00 / -0,50) over 10 questions (max 20 pts)", () => {
    const result = calculateEvaluationScore({
      totalPreguntas: 10,
      aciertos: 8,
      fallos: 2,
      cuerpo: "tramitacion_procesal",
      modalidad: "caso_practico",
    });

    expect(result.blancas).toBe(0);
    expect(result.puntosAcierto).toBe(2);
    expect(result.penalizacionFallo).toBe(0.5);
    expect(result.puntuacionMaxima).toBe(20);
    expect(result.puntuacionBruta).toBe(15);
    expect(result.puntuacionOficial).toBe(15);
    expect(result.notaSobre10).toBe(7.5);
  });

  it("applies Tramitación Procesal informática scoring (+1,00 / -0,25) over 20 questions (max 20 pts)", () => {
    const result = calculateEvaluationScore({
      totalPreguntas: 20,
      aciertos: 16,
      fallos: 4,
      cuerpo: "tramitacion_procesal",
      modalidad: "informatica",
    });

    expect(result.puntuacionMaxima).toBe(20);
    expect(result.puntuacionOficial).toBe(15);
    expect(result.notaSobre10).toBe(7.5);
    expect(
      getScoringRule("tramitacion_procesal", "informatica").preguntasOficiales,
    ).toBe(20);
  });

  it("clamps negative raw scores to 0 on both official and 0-10 scales", () => {
    const result = calculateEvaluationScore({
      totalPreguntas: 10,
      aciertos: 1,
      fallos: 8,
      cuerpo: "auxilio_judicial",
      modalidad: "caso_practico",
    });

    expect(result.puntuacionBruta).toBe(-1);
    expect(result.puntuacionOficial).toBe(0);
    expect(result.notaSobre10).toBe(0);
    expect(result.blancas).toBe(1);
  });

  it("handles zero questions, custom penalty overrides, and exam modality resolution", () => {
    expect(
      calculateEvaluationScore({ totalPreguntas: 0, aciertos: 0, fallos: 0 })
        .notaSobre10,
    ).toBe(0);

    const noPenalty = calculateEvaluationScore({
      totalPreguntas: 10,
      aciertos: 8,
      fallos: 2,
      pointsPerCorrect: 1,
      penaltyPerError: 0,
    });
    expect(noPenalty.notaSobre10).toBe(8);
    expect(noPenalty.puntuacionOficial).toBe(8);

    expect(
      resolveModalidadExamen({
        tipo: "caso_practico",
        bloqueSlug: "casos-practicos",
      }),
    ).toBe("caso_practico");
    expect(
      resolveModalidadExamen({
        tipo: "test_tema",
        bloqueSlug: "informatica",
      }),
    ).toBe("informatica");
    expect(
      resolveModalidadExamen({
        tipo: "test_apartado",
        bloqueSlug: "organizacion-judicial",
      }),
    ).toBe("test");
  });
});
