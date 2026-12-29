export type CuerpoOposicion = "auxilio_judicial" | "tramitacion_procesal";

export type ModalidadExamen = "test" | "caso_practico" | "informatica";

export const DEFAULT_CUERPO_OPOSICION: CuerpoOposicion = "auxilio_judicial";
export const DEFAULT_POINTS_PER_CORRECT = 0.6;
export const DEFAULT_PENALTY_PER_ERROR = 0.15;

export const CUERPO_OPOSICION_LABELS: Record<CuerpoOposicion, string> = {
  auxilio_judicial: "Auxilio Judicial",
  tramitacion_procesal: "Tramitación Procesal",
};

export interface ScoringRule {
  cuerpo: CuerpoOposicion;
  cuerpoLabel: string;
  modalidad: ModalidadExamen;
  modalidadLabel: string;
  preguntasOficiales: number;
  puntosAcierto: number;
  penalizacionFallo: number;
  etiquetaCorta: string;
  etiquetaBaremo: string;
}

export interface EvaluationScoreInput {
  totalPreguntas: number;
  aciertos: number;
  fallos: number;
  cuerpo?: CuerpoOposicion;
  modalidad?: ModalidadExamen;
  pointsPerCorrect?: number;
  penaltyPerError?: number;
}

export interface EvaluationScoreResult {
  totalPreguntas: number;
  aciertos: number;
  fallos: number;
  blancas: number;
  cuerpo: CuerpoOposicion;
  cuerpoLabel: string;
  modalidad: ModalidadExamen;
  modalidadLabel: string;
  puntosAcierto: number;
  penalizacionFallo: number;
  puntuacionBruta: number;
  puntuacionOficial: number;
  puntuacionMaxima: number;
  notaSobre10: number;
  porcentajeAciertos: number;
  etiquetaCorta: string;
  etiquetaBaremo: string;
}

function roundTwoDecimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatEsDecimal(value: number): string {
  return value.toFixed(2).replace(".", ",");
}

function normalizeAscii(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Resolves the official exam modality (test, caso_practico, or informatica)
 * from the evaluation type and its parent bloque/slug metadata.
 */
export function resolveModalidadExamen(params: {
  tipo: string;
  bloqueSlug?: string | null;
  bloqueTitulo?: string | null;
  evaluacionSlug?: string | null;
}): ModalidadExamen {
  if (params.tipo === "caso_practico") {
    return "caso_practico";
  }

  const hay = [
    params.bloqueSlug ?? "",
    params.bloqueTitulo ?? "",
    params.evaluacionSlug ?? "",
  ]
    .map(normalizeAscii)
    .join(" ");

  if (hay.includes("informatica")) {
    return "informatica";
  }

  return "test";
}

/**
 * Returns the official scoring rule for a given civil-service body and exam modality:
 * - Auxilio Judicial:
 *     - Test (100q): +0,60 acierto / -0,15 fallo
 *     - Caso Práctico (40q): +1,00 acierto / -0,25 fallo
 * - Tramitación Procesal:
 *     - Test (100q): +0,60 acierto / -0,15 fallo
 *     - Caso Práctico (10q): +2,00 acierto / -0,50 fallo
 *     - Informática (20q): +1,00 acierto / -0,25 fallo
 */
export function getScoringRule(
  cuerpo: CuerpoOposicion = DEFAULT_CUERPO_OPOSICION,
  modalidad: ModalidadExamen = "test",
): ScoringRule {
  const cuerpoLabel = CUERPO_OPOSICION_LABELS[cuerpo];

  if (modalidad === "caso_practico") {
    if (cuerpo === "tramitacion_procesal") {
      return {
        cuerpo,
        cuerpoLabel,
        modalidad,
        modalidadLabel: "Caso práctico",
        preguntasOficiales: 10,
        puntosAcierto: 2.0,
        penalizacionFallo: 0.5,
        etiquetaCorta: "+2,00 acierto · −0,50 fallo · 0 blanco",
        etiquetaBaremo: `${cuerpoLabel} · Caso práctico (+2,00 / −0,50)`,
      };
    }

    return {
      cuerpo,
      cuerpoLabel,
      modalidad,
      modalidadLabel: "Caso práctico",
      preguntasOficiales: 40,
      puntosAcierto: 1.0,
      penalizacionFallo: 0.25,
      etiquetaCorta: "+1,00 acierto · −0,25 fallo · 0 blanco",
      etiquetaBaremo: `${cuerpoLabel} · Caso práctico (+1,00 / −0,25)`,
    };
  }

  if (modalidad === "informatica") {
    return {
      cuerpo,
      cuerpoLabel,
      modalidad,
      modalidadLabel: "Examen de Informática",
      preguntasOficiales: 20,
      puntosAcierto: 1.0,
      penalizacionFallo: 0.25,
      etiquetaCorta: "+1,00 acierto · −0,25 fallo · 0 blanco",
      etiquetaBaremo: `${cuerpoLabel} · Informática (+1,00 / −0,25)`,
    };
  }

  return {
    cuerpo,
    cuerpoLabel,
    modalidad: "test",
    modalidadLabel: "Test teórico",
    preguntasOficiales: 100,
    puntosAcierto: 0.6,
    penalizacionFallo: 0.15,
    etiquetaCorta: "+0,60 acierto · −0,15 fallo · 0 blanco",
    etiquetaBaremo: `${cuerpoLabel} · Test teórico (+0,60 / −0,15)`,
  };
}

/**
 * Computes civil-service exam score using official scoring rules for
 * Auxilio Judicial and Tramitación Procesal.
 */
export function calculateEvaluationScore(
  input: EvaluationScoreInput,
): EvaluationScoreResult {
  const cuerpo = input.cuerpo ?? DEFAULT_CUERPO_OPOSICION;
  const modalidad = input.modalidad ?? "test";
  const rule = getScoringRule(cuerpo, modalidad);

  const total = Math.max(0, Math.floor(input.totalPreguntas));
  const aciertos = Math.max(0, Math.min(total, Math.floor(input.aciertos)));
  const fallos = Math.max(
    0,
    Math.min(total - aciertos, Math.floor(input.fallos)),
  );
  const blancas = Math.max(0, total - aciertos - fallos);

  const puntosAcierto =
    input.pointsPerCorrect !== undefined && input.pointsPerCorrect > 0
      ? input.pointsPerCorrect
      : rule.puntosAcierto;
  const penalizacionFallo =
    input.penaltyPerError !== undefined && input.penaltyPerError >= 0
      ? input.penaltyPerError
      : rule.penalizacionFallo;

  const etiquetaCorta =
    input.pointsPerCorrect !== undefined || input.penaltyPerError !== undefined
      ? `+${formatEsDecimal(puntosAcierto)} acierto · −${formatEsDecimal(penalizacionFallo)} fallo · 0 blanco`
      : rule.etiquetaCorta;
  const etiquetaBaremo =
    input.pointsPerCorrect !== undefined || input.penaltyPerError !== undefined
      ? `${rule.cuerpoLabel} · ${rule.modalidadLabel} (+${formatEsDecimal(puntosAcierto)} / −${formatEsDecimal(penalizacionFallo)})`
      : rule.etiquetaBaremo;

  if (total === 0) {
    return {
      totalPreguntas: 0,
      aciertos: 0,
      fallos: 0,
      blancas: 0,
      cuerpo,
      cuerpoLabel: rule.cuerpoLabel,
      modalidad,
      modalidadLabel: rule.modalidadLabel,
      puntosAcierto,
      penalizacionFallo,
      puntuacionBruta: 0,
      puntuacionOficial: 0,
      puntuacionMaxima: 0,
      notaSobre10: 0,
      porcentajeAciertos: 0,
      etiquetaCorta,
      etiquetaBaremo,
    };
  }

  const maxScore = total * puntosAcierto;
  const rawScore = aciertos * puntosAcierto - fallos * penalizacionFallo;
  const clampedOfficial = Math.max(0, Math.min(maxScore, rawScore));
  const clampedRatio = maxScore > 0 ? clampedOfficial / maxScore : 0;

  return {
    totalPreguntas: total,
    aciertos,
    fallos,
    blancas,
    cuerpo,
    cuerpoLabel: rule.cuerpoLabel,
    modalidad,
    modalidadLabel: rule.modalidadLabel,
    puntosAcierto,
    penalizacionFallo,
    puntuacionBruta: roundTwoDecimals(rawScore),
    puntuacionOficial: roundTwoDecimals(clampedOfficial),
    puntuacionMaxima: roundTwoDecimals(maxScore),
    notaSobre10: roundTwoDecimals(clampedRatio * 10),
    porcentajeAciertos: roundTwoDecimals((aciertos / total) * 100),
    etiquetaCorta,
    etiquetaBaremo,
  };
}
