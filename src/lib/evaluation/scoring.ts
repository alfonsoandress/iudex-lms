export const DEFAULT_PENALTY_PER_ERROR = 0.25;

export interface EvaluationScoreInput {
  totalPreguntas: number;
  aciertos: number;
  fallos: number;
  penaltyPerError?: number;
}

export interface EvaluationScoreResult {
  totalPreguntas: number;
  aciertos: number;
  fallos: number;
  blancas: number;
  puntuacionBruta: number;
  notaSobre10: number;
  porcentajeAciertos: number;
}

function roundTwoDecimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Computes civil-service exam score using standard 1/4 error penalty (4 errors subtract 1 hit).
 * Clamps normalized score to [0, 10] and rounds to 2 decimal places.
 */
export function calculateEvaluationScore(
  input: EvaluationScoreInput,
): EvaluationScoreResult {
  const total = Math.max(0, Math.floor(input.totalPreguntas));
  const aciertos = Math.max(0, Math.min(total, Math.floor(input.aciertos)));
  const fallos = Math.max(
    0,
    Math.min(total - aciertos, Math.floor(input.fallos)),
  );
  const blancas = Math.max(0, total - aciertos - fallos);
  const penalty =
    input.penaltyPerError !== undefined && input.penaltyPerError >= 0
      ? input.penaltyPerError
      : DEFAULT_PENALTY_PER_ERROR;

  if (total === 0) {
    return {
      totalPreguntas: 0,
      aciertos: 0,
      fallos: 0,
      blancas: 0,
      puntuacionBruta: 0,
      notaSobre10: 0,
      porcentajeAciertos: 0,
    };
  }

  const rawScore = aciertos - fallos * penalty;
  const clampedRatio = Math.max(0, Math.min(1, rawScore / total));

  return {
    totalPreguntas: total,
    aciertos,
    fallos,
    blancas,
    puntuacionBruta: roundTwoDecimals(rawScore),
    notaSobre10: roundTwoDecimals(clampedRatio * 10),
    porcentajeAciertos: roundTwoDecimals((aciertos / total) * 100),
  };
}
