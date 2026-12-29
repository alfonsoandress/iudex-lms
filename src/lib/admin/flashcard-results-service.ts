import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { bloques, temas } from "@/db/schema/curriculum";
import {
  mazosTarjetas,
  respuestasTarjetas,
  rondasTarjetas,
  sesionesTarjetas,
  tarjetasDinamicas,
} from "@/db/schema/flashcards";
import { perfiles } from "@/db/schema/identity";
import type { EstadoSesionTarjetas } from "@/lib/flashcards/flashcard-service";
import { parseCardOrderJson } from "@/lib/flashcards/flashcard-service";

type Db = DatabaseConnection["db"];

function assertTeacher(actor: ActorContext): void {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }
}

function roundTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface FlashcardRoundEvolutionItem {
  numeroRonda: number;
  totalTarjetas: number;
  aciertos: number;
  fallos: number;
  pistasUsadas: number;
  completada: boolean;
}

export interface TeacherFlashcardSessionRow {
  sesionId: string;
  perfilId: string;
  alumnoNombre: string;
  alumnoEmail: string;
  mazoId: string;
  mazoTitulo: string;
  bloqueId: string | null;
  bloqueTitulo: string;
  bloqueOrden: number;
  temaId: string;
  temaNumero: number | null;
  temaTitulo: string;
  apartadoNumero: number | null;
  apartadoTitulo: string | null;
  estado: EstadoSesionTarjetas;
  totalTarjetasIniciales: number;
  totalRondas: number;
  tarjetasPendientesAlCerrar: number;
  ronda1Aciertos: number;
  ronda1Fallos: number;
  ronda1TasaAcierto: number | null;
  ultimaRondaAciertos: number;
  ultimaRondaFallos: number;
  ultimaRondaTasaAcierto: number | null;
  totalAciertosAcumulados: number;
  totalFallosAcumulados: number;
  totalPistasUsadas: number;
  tasaPistasPorcentaje: number | null;
  evolucionRondas: FlashcardRoundEvolutionItem[];
  inicioEn: Date;
  finEn: Date | null;
}

export interface TeacherFlashcardDeckSummaryItem {
  id: string;
  slug: string;
  tituloVisible: string;
  bloqueId: string | null;
  bloqueOrden: number;
  bloqueTitulo: string;
  temaId: string;
  temaOrden: number;
  temaNumero: number | null;
  temaTitulo: string;
  estadoVisibilidad: string;
  totalTarjetas: number;
  totalApartados: number;
  apartados: Array<{
    numero: number;
    titulo: string;
    totalTarjetas: number;
  }>;
  sesionesTotales: number;
  sesionesCompletadas100: number;
  sesionesConFallos: number;
  sesionesEnProgreso: number;
  alumnosDistintos: number;
  tasaAciertoRonda1Media: number | null;
  tasaUsoPistasMedia: number | null;
  rondasMedias: number | null;
  ultimaActividadEn: Date | null;
}

export interface TeacherFlashcardsOverview {
  resumenGlobal: {
    totalMazos: number;
    totalTarjetas: number;
    mazosConActividad: number;
    sesionesTotales: number;
    sesionesCompletadas100: number;
    sesionesConFallosSinRepetir: number;
    sesionesEnProgreso: number;
    alumnosConActividad: number;
    tasaAciertoRonda1Porcentaje: number | null;
    tasaAciertoFinalPorcentaje: number | null;
    tasaUsoPistasPorcentaje: number | null;
    rondasMediasPorSesion: number | null;
    totalRespuestas: number;
    totalPistasUsadas: number;
  };
  alumnos: Array<{ perfilId: string; nombre: string; email: string }>;
  mazos: TeacherFlashcardDeckSummaryItem[];
  sesiones: TeacherFlashcardSessionRow[];
}

export interface TeacherCardAnalyticsItem {
  tarjetaId: string;
  orden: number;
  apartadoNumero: number;
  apartadoTitulo: string;
  subapartadoRuta: string | null;
  pregunta: string;
  respuesta: string;
  pista: string;
  aciertos: number;
  fallos: number;
  pistasUsadas: number;
  totalRespuestas: number;
  tasaAciertoPorcentaje: number | null;
  tasaFalloPorcentaje: number | null;
  tasaPistasPorcentaje: number | null;
  alumnosQueFallaron: Array<{
    perfilId: string;
    nombre: string;
    email: string;
    vecesFallada: number;
    usoPista: boolean;
  }>;
  alumnosConPista: Array<{
    perfilId: string;
    nombre: string;
    email: string;
    vecesPista: number;
  }>;
}

export interface TeacherFlashcardDeckAnalytics {
  mazo: {
    id: string;
    slug: string;
    tituloVisible: string;
    bloqueTitulo: string;
    temaNumero: number | null;
    temaTitulo: string;
    estadoVisibilidad: string;
    totalTarjetas: number;
    apartados: Array<{ numero: number; titulo: string; totalTarjetas: number }>;
  };
  resumen: {
    sesionesTotales: number;
    sesionesCompletadas100: number;
    sesionesConFallosSinRepetir: number;
    sesionesEnProgreso: number;
    alumnosDistintos: number;
    tasaAciertoRonda1Media: number | null;
    tasaUsoPistasMedia: number | null;
    rondasMedias: number | null;
  };
  sesiones: TeacherFlashcardSessionRow[];
  tarjetasAnalisis: TeacherCardAnalyticsItem[];
}

export interface TeacherFlashcardSessionDetail {
  sesion: TeacherFlashcardSessionRow;
  tarjetasDetalle: Array<{
    tarjetaId: string;
    orden: number;
    apartadoNumero: number;
    apartadoTitulo: string;
    subapartadoRuta: string | null;
    pregunta: string;
    respuesta: string;
    pista: string;
    falladaAlgunaVez: boolean;
    usoPistaAlgunaVez: boolean;
    dominadaAlFinal: boolean;
    historialPorRonda: Array<{
      numeroRonda: number;
      acertada: boolean;
      pistaUsada: boolean;
      respondidoEn: Date;
    }>;
  }>;
}

function buildSessionRow(
  s: {
    sesionId: string;
    perfilId: string;
    alumnoNombre: string;
    alumnoEmail: string;
    mazoId: string;
    mazoTitulo: string;
    bloqueId: string | null;
    bloqueTitulo: string | null;
    bloqueOrden: number | null;
    temaId: string;
    temaNumero: number | null;
    temaTitulo: string;
    apartadoNumero: number | null;
    apartadoTitulo: string | null;
    estado: EstadoSesionTarjetas;
    totalTarjetasIniciales: number;
    totalRondas: number;
    tarjetasPendientesAlCerrar: number;
    inicioEn: Date;
    finEn: Date | null;
  },
  rounds: Array<{
    numeroRonda: number;
    totalTarjetas: number;
    aciertos: number;
    fallos: number;
    pistasUsadas: number;
    completada: boolean;
  }>,
): TeacherFlashcardSessionRow {
  const sortedRounds = [...rounds].sort((a, b) => a.numeroRonda - b.numeroRonda);
  const r1 = sortedRounds.find((r) => r.numeroRonda === 1) ?? sortedRounds[0];
  const lastR = sortedRounds[sortedRounds.length - 1];

  const r1Aciertos = r1?.aciertos ?? 0;
  const r1Fallos = r1?.fallos ?? 0;
  const r1Answered = r1Aciertos + r1Fallos;

  const lastAciertos = lastR?.aciertos ?? 0;
  const lastFallos = lastR?.fallos ?? 0;
  const lastAnswered = lastAciertos + lastFallos;

  let totalAciertosAcumulados = 0;
  let totalFallosAcumulados = 0;
  let totalPistasUsadas = 0;
  for (const r of sortedRounds) {
    totalAciertosAcumulados += r.aciertos;
    totalFallosAcumulados += r.fallos;
    totalPistasUsadas += r.pistasUsadas;
  }
  const totalRespuestas = totalAciertosAcumulados + totalFallosAcumulados;

  return {
    sesionId: s.sesionId,
    perfilId: s.perfilId,
    alumnoNombre: s.alumnoNombre,
    alumnoEmail: s.alumnoEmail,
    mazoId: s.mazoId,
    mazoTitulo: s.mazoTitulo,
    bloqueId: s.bloqueId,
    bloqueTitulo: s.bloqueTitulo ?? "General",
    bloqueOrden: s.bloqueOrden ?? 99,
    temaId: s.temaId,
    temaNumero: s.temaNumero,
    temaTitulo: s.temaTitulo,
    apartadoNumero: s.apartadoNumero,
    apartadoTitulo: s.apartadoTitulo,
    estado: s.estado,
    totalTarjetasIniciales: s.totalTarjetasIniciales,
    totalRondas: s.totalRondas,
    tarjetasPendientesAlCerrar: s.tarjetasPendientesAlCerrar,
    ronda1Aciertos: r1Aciertos,
    ronda1Fallos: r1Fallos,
    ronda1TasaAcierto:
      r1Answered > 0 ? roundTwo((r1Aciertos / r1Answered) * 100) : null,
    ultimaRondaAciertos: lastAciertos,
    ultimaRondaFallos: lastFallos,
    ultimaRondaTasaAcierto:
      lastAnswered > 0 ? roundTwo((lastAciertos / lastAnswered) * 100) : null,
    totalAciertosAcumulados,
    totalFallosAcumulados,
    totalPistasUsadas,
    tasaPistasPorcentaje:
      totalRespuestas > 0
        ? roundTwo((totalPistasUsadas / totalRespuestas) * 100)
        : null,
    evolucionRondas: sortedRounds,
    inicioEn: s.inicioEn,
    finEn: s.finEn,
  };
}

export async function getTeacherFlashcardsOverview(
  db: Db,
  actor: ActorContext,
): Promise<TeacherFlashcardsOverview> {
  assertTeacher(actor);

  const [allStudents, deckRows, cardStats, studentSessions] = await Promise.all([
    db
      .select({
        perfilId: perfiles.id,
        nombre: perfiles.nombre,
        email: perfiles.email,
      })
      .from(perfiles)
      .where(and(eq(perfiles.rol, "alumno"), eq(perfiles.activo, true)))
      .orderBy(asc(perfiles.nombre)),
    db
      .select({
        id: mazosTarjetas.id,
        slug: mazosTarjetas.slug,
        tituloVisible: mazosTarjetas.tituloVisible,
        estadoVisibilidad: mazosTarjetas.estadoVisibilidad,
        bloqueId: bloques.id,
        bloqueOrden: bloques.orden,
        bloqueTitulo: bloques.tituloVisible,
        temaId: temas.id,
        temaOrden: temas.orden,
        temaNumero: temas.numeroTema,
        temaTitulo: temas.tituloVisible,
      })
      .from(mazosTarjetas)
      .innerJoin(temas, eq(temas.id, mazosTarjetas.temaId))
      .leftJoin(bloques, eq(bloques.id, temas.bloqueId))
      .orderBy(asc(bloques.orden), asc(temas.orden)),
    db
      .select({
        mazoId: tarjetasDinamicas.mazoId,
        apartadoNumero: tarjetasDinamicas.apartadoNumero,
        apartadoTitulo: tarjetasDinamicas.apartadoTitulo,
        total: count(tarjetasDinamicas.id),
      })
      .from(tarjetasDinamicas)
      .groupBy(
        tarjetasDinamicas.mazoId,
        tarjetasDinamicas.apartadoNumero,
        tarjetasDinamicas.apartadoTitulo,
      )
      .orderBy(asc(tarjetasDinamicas.apartadoNumero)),
    db
      .select({
        sesionId: sesionesTarjetas.id,
        perfilId: perfiles.id,
        alumnoNombre: perfiles.nombre,
        alumnoEmail: perfiles.email,
        mazoId: mazosTarjetas.id,
        mazoTitulo: mazosTarjetas.tituloVisible,
        bloqueId: bloques.id,
        bloqueTitulo: bloques.tituloVisible,
        bloqueOrden: bloques.orden,
        temaId: temas.id,
        temaNumero: temas.numeroTema,
        temaTitulo: temas.tituloVisible,
        apartadoNumero: sesionesTarjetas.apartadoNumero,
        apartadoTitulo: sesionesTarjetas.apartadoTitulo,
        estado: sesionesTarjetas.estado,
        totalTarjetasIniciales: sesionesTarjetas.totalTarjetasIniciales,
        totalRondas: sesionesTarjetas.totalRondas,
        tarjetasPendientesAlCerrar: sesionesTarjetas.tarjetasPendientesAlCerrar,
        inicioEn: sesionesTarjetas.inicioEn,
        finEn: sesionesTarjetas.finEn,
      })
      .from(sesionesTarjetas)
      .innerJoin(perfiles, eq(perfiles.id, sesionesTarjetas.perfilId))
      .innerJoin(mazosTarjetas, eq(mazosTarjetas.id, sesionesTarjetas.mazoId))
      .innerJoin(temas, eq(temas.id, mazosTarjetas.temaId))
      .leftJoin(bloques, eq(bloques.id, temas.bloqueId))
      .where(eq(perfiles.rol, "alumno"))
      .orderBy(desc(sesionesTarjetas.inicioEn)),
  ]);

  const sessionIds = studentSessions.map((s) => s.sesionId);
  const allRounds =
    sessionIds.length > 0
      ? await db
          .select({
            sesionId: rondasTarjetas.sesionId,
            numeroRonda: rondasTarjetas.numeroRonda,
            totalTarjetas: rondasTarjetas.totalTarjetas,
            aciertos: rondasTarjetas.aciertos,
            fallos: rondasTarjetas.fallos,
            pistasUsadas: rondasTarjetas.pistasUsadas,
            completada: rondasTarjetas.completada,
          })
          .from(rondasTarjetas)
          .where(inArray(rondasTarjetas.sesionId, sessionIds))
          .orderBy(asc(rondasTarjetas.numeroRonda))
      : [];

  const roundsBySession = new Map<string, FlashcardRoundEvolutionItem[]>();
  for (const r of allRounds) {
    const list = roundsBySession.get(r.sesionId) ?? [];
    list.push({
      numeroRonda: r.numeroRonda,
      totalTarjetas: r.totalTarjetas,
      aciertos: r.aciertos,
      fallos: r.fallos,
      pistasUsadas: r.pistasUsadas,
      completada: r.completada,
    });
    roundsBySession.set(r.sesionId, list);
  }

  const sesiones = studentSessions.map((s) =>
    buildSessionRow(s, roundsBySession.get(s.sesionId) ?? []),
  );

  const cardsCountByMazo = new Map<string, number>();
  const apartadosByMazo = new Map<
    string,
    Array<{ numero: number; titulo: string; totalTarjetas: number }>
  >();
  let totalTarjetasGlobal = 0;
  for (const cs of cardStats) {
    const n = Number(cs.total);
    totalTarjetasGlobal += n;
    cardsCountByMazo.set(cs.mazoId, (cardsCountByMazo.get(cs.mazoId) ?? 0) + n);
    const list = apartadosByMazo.get(cs.mazoId) ?? [];
    const existing = list.find((a) => a.numero === cs.apartadoNumero);
    if (existing) {
      existing.totalTarjetas += n;
    } else {
      list.push({
        numero: cs.apartadoNumero,
        titulo: cs.apartadoTitulo,
        totalTarjetas: n,
      });
    }
    apartadosByMazo.set(cs.mazoId, list);
  }

  const sessionsByMazo = new Map<string, TeacherFlashcardSessionRow[]>();
  for (const s of sesiones) {
    const list = sessionsByMazo.get(s.mazoId) ?? [];
    list.push(s);
    sessionsByMazo.set(s.mazoId, list);
  }

  const mazos: TeacherFlashcardDeckSummaryItem[] = deckRows.map((d) => {
    const dSessions = sessionsByMazo.get(d.id) ?? [];
    const distinctStudents = new Set(dSessions.map((s) => s.perfilId));
    const r1Rates = dSessions
      .map((s) => s.ronda1TasaAcierto)
      .filter((v): v is number => v !== null);
    const hintRates = dSessions
      .map((s) => s.tasaPistasPorcentaje)
      .filter((v): v is number => v !== null);

    return {
      id: d.id,
      slug: d.slug,
      tituloVisible: d.tituloVisible,
      bloqueId: d.bloqueId,
      bloqueOrden: d.bloqueOrden ?? 99,
      bloqueTitulo: d.bloqueTitulo ?? "General",
      temaId: d.temaId,
      temaOrden: d.temaOrden,
      temaNumero: d.temaNumero,
      temaTitulo: d.temaTitulo,
      estadoVisibilidad: d.estadoVisibilidad,
      totalTarjetas: cardsCountByMazo.get(d.id) ?? 0,
      totalApartados: apartadosByMazo.get(d.id)?.length ?? 0,
      apartados: apartadosByMazo.get(d.id) ?? [],
      sesionesTotales: dSessions.length,
      sesionesCompletadas100: dSessions.filter(
        (s) => s.estado === "completada_100",
      ).length,
      sesionesConFallos: dSessions.filter(
        (s) => s.estado === "finalizada_con_fallos",
      ).length,
      sesionesEnProgreso: dSessions.filter((s) => s.estado === "en_progreso")
        .length,
      alumnosDistintos: distinctStudents.size,
      tasaAciertoRonda1Media:
        r1Rates.length > 0
          ? roundTwo(r1Rates.reduce((a, b) => a + b, 0) / r1Rates.length)
          : null,
      tasaUsoPistasMedia:
        hintRates.length > 0
          ? roundTwo(hintRates.reduce((a, b) => a + b, 0) / hintRates.length)
          : null,
      rondasMedias:
        dSessions.length > 0
          ? roundTwo(
              dSessions.reduce((a, b) => a + b.totalRondas, 0) /
                dSessions.length,
            )
          : null,
      ultimaActividadEn: dSessions[0]?.inicioEn ?? null,
    };
  });

  const activeStudentIds = new Set(sesiones.map((s) => s.perfilId));
  let globalR1Aciertos = 0;
  let globalR1Total = 0;
  let globalFinalAciertos = 0;
  let globalFinalTotal = 0;
  let globalRespuestas = 0;
  let globalPistas = 0;

  for (const s of sesiones) {
    globalR1Aciertos += s.ronda1Aciertos;
    globalR1Total += s.ronda1Aciertos + s.ronda1Fallos;
    globalFinalAciertos += s.ultimaRondaAciertos;
    globalFinalTotal += s.ultimaRondaAciertos + s.ultimaRondaFallos;
    globalRespuestas += s.totalAciertosAcumulados + s.totalFallosAcumulados;
    globalPistas += s.totalPistasUsadas;
  }

  return {
    resumenGlobal: {
      totalMazos: mazos.length,
      totalTarjetas: totalTarjetasGlobal,
      mazosConActividad: mazos.filter((m) => m.sesionesTotales > 0).length,
      sesionesTotales: sesiones.length,
      sesionesCompletadas100: sesiones.filter(
        (s) => s.estado === "completada_100",
      ).length,
      sesionesConFallosSinRepetir: sesiones.filter(
        (s) => s.estado === "finalizada_con_fallos",
      ).length,
      sesionesEnProgreso: sesiones.filter((s) => s.estado === "en_progreso")
        .length,
      alumnosConActividad: activeStudentIds.size,
      tasaAciertoRonda1Porcentaje:
        globalR1Total > 0
          ? roundTwo((globalR1Aciertos / globalR1Total) * 100)
          : null,
      tasaAciertoFinalPorcentaje:
        globalFinalTotal > 0
          ? roundTwo((globalFinalAciertos / globalFinalTotal) * 100)
          : null,
      tasaUsoPistasPorcentaje:
        globalRespuestas > 0
          ? roundTwo((globalPistas / globalRespuestas) * 100)
          : null,
      rondasMediasPorSesion:
        sesiones.length > 0
          ? roundTwo(
              sesiones.reduce((a, b) => a + b.totalRondas, 0) / sesiones.length,
            )
          : null,
      totalRespuestas: globalRespuestas,
      totalPistasUsadas: globalPistas,
    },
    alumnos: allStudents,
    mazos,
    sesiones,
  };
}

export async function getTeacherFlashcardDeckAnalytics(
  db: Db,
  actor: ActorContext,
  mazoId: string,
): Promise<TeacherFlashcardDeckAnalytics | null> {
  assertTeacher(actor);

  const [deckRow] = await db
    .select({
      id: mazosTarjetas.id,
      slug: mazosTarjetas.slug,
      tituloVisible: mazosTarjetas.tituloVisible,
      estadoVisibilidad: mazosTarjetas.estadoVisibilidad,
      bloqueId: bloques.id,
      bloqueOrden: bloques.orden,
      bloqueTitulo: bloques.tituloVisible,
      temaId: temas.id,
      temaNumero: temas.numeroTema,
      temaTitulo: temas.tituloVisible,
    })
    .from(mazosTarjetas)
    .innerJoin(temas, eq(temas.id, mazosTarjetas.temaId))
    .leftJoin(bloques, eq(bloques.id, temas.bloqueId))
    .where(eq(mazosTarjetas.id, mazoId))
    .limit(1);

  if (!deckRow) return null;

  const [cards, studentSessions] = await Promise.all([
    db
      .select()
      .from(tarjetasDinamicas)
      .where(eq(tarjetasDinamicas.mazoId, mazoId))
      .orderBy(asc(tarjetasDinamicas.orden)),
    db
      .select({
        sesionId: sesionesTarjetas.id,
        perfilId: perfiles.id,
        alumnoNombre: perfiles.nombre,
        alumnoEmail: perfiles.email,
        mazoId: mazosTarjetas.id,
        mazoTitulo: mazosTarjetas.tituloVisible,
        bloqueId: bloques.id,
        bloqueTitulo: bloques.tituloVisible,
        bloqueOrden: bloques.orden,
        temaId: temas.id,
        temaNumero: temas.numeroTema,
        temaTitulo: temas.tituloVisible,
        apartadoNumero: sesionesTarjetas.apartadoNumero,
        apartadoTitulo: sesionesTarjetas.apartadoTitulo,
        estado: sesionesTarjetas.estado,
        totalTarjetasIniciales: sesionesTarjetas.totalTarjetasIniciales,
        totalRondas: sesionesTarjetas.totalRondas,
        tarjetasPendientesAlCerrar: sesionesTarjetas.tarjetasPendientesAlCerrar,
        inicioEn: sesionesTarjetas.inicioEn,
        finEn: sesionesTarjetas.finEn,
      })
      .from(sesionesTarjetas)
      .innerJoin(perfiles, eq(perfiles.id, sesionesTarjetas.perfilId))
      .innerJoin(mazosTarjetas, eq(mazosTarjetas.id, sesionesTarjetas.mazoId))
      .innerJoin(temas, eq(temas.id, mazosTarjetas.temaId))
      .leftJoin(bloques, eq(bloques.id, temas.bloqueId))
      .where(
        and(eq(sesionesTarjetas.mazoId, mazoId), eq(perfiles.rol, "alumno")),
      )
      .orderBy(desc(sesionesTarjetas.inicioEn)),
  ]);

  const sessionIds = studentSessions.map((s) => s.sesionId);
  const [allRounds, allAnswers] =
    sessionIds.length > 0
      ? await Promise.all([
          db
            .select()
            .from(rondasTarjetas)
            .where(inArray(rondasTarjetas.sesionId, sessionIds))
            .orderBy(asc(rondasTarjetas.numeroRonda)),
          db
            .select({
              tarjetaId: respuestasTarjetas.tarjetaId,
              acertada: respuestasTarjetas.acertada,
              pistaUsada: respuestasTarjetas.pistaUsada,
              perfilId: perfiles.id,
              nombre: perfiles.nombre,
              email: perfiles.email,
            })
            .from(respuestasTarjetas)
            .innerJoin(
              sesionesTarjetas,
              eq(sesionesTarjetas.id, respuestasTarjetas.sesionId),
            )
            .innerJoin(perfiles, eq(perfiles.id, sesionesTarjetas.perfilId))
            .where(inArray(respuestasTarjetas.sesionId, sessionIds)),
        ])
      : [[], []];

  const roundsBySession = new Map<string, FlashcardRoundEvolutionItem[]>();
  for (const r of allRounds) {
    const list = roundsBySession.get(r.sesionId) ?? [];
    list.push({
      numeroRonda: r.numeroRonda,
      totalTarjetas: r.totalTarjetas,
      aciertos: r.aciertos,
      fallos: r.fallos,
      pistasUsadas: r.pistasUsadas,
      completada: r.completada,
    });
    roundsBySession.set(r.sesionId, list);
  }

  const sesiones = studentSessions.map((s) =>
    buildSessionRow(s, roundsBySession.get(s.sesionId) ?? []),
  );

  const apartados: Array<{ numero: number; titulo: string; totalTarjetas: number }> = [];
  for (const c of cards) {
    const existing = apartados.find((a) => a.numero === c.apartadoNumero);
    if (existing) existing.totalTarjetas += 1;
    else {
      apartados.push({
        numero: c.apartadoNumero,
        titulo: c.apartadoTitulo,
        totalTarjetas: 1,
      });
    }
  }

  const answersByCard = new Map<string, typeof allAnswers>();
  for (const ans of allAnswers) {
    const list = answersByCard.get(ans.tarjetaId) ?? [];
    list.push(ans);
    answersByCard.set(ans.tarjetaId, list);
  }

  const tarjetasAnalisis: TeacherCardAnalyticsItem[] = cards.map((c) => {
    const cAns = answersByCard.get(c.id) ?? [];
    const aciertos = cAns.filter((a) => a.acertada).length;
    const fallos = cAns.filter((a) => !a.acertada).length;
    const pistasUsadas = cAns.filter((a) => a.pistaUsada).length;
    const total = cAns.length;

    const failByStudent = new Map<
      string,
      { perfilId: string; nombre: string; email: string; vecesFallada: number; usoPista: boolean }
    >();
    const hintByStudent = new Map<
      string,
      { perfilId: string; nombre: string; email: string; vecesPista: number }
    >();

    for (const a of cAns) {
      if (!a.acertada) {
        const cur = failByStudent.get(a.perfilId) ?? {
          perfilId: a.perfilId,
          nombre: a.nombre,
          email: a.email,
          vecesFallada: 0,
          usoPista: false,
        };
        cur.vecesFallada += 1;
        if (a.pistaUsada) cur.usoPista = true;
        failByStudent.set(a.perfilId, cur);
      }
      if (a.pistaUsada) {
        const cur = hintByStudent.get(a.perfilId) ?? {
          perfilId: a.perfilId,
          nombre: a.nombre,
          email: a.email,
          vecesPista: 0,
        };
        cur.vecesPista += 1;
        hintByStudent.set(a.perfilId, cur);
      }
    }

    return {
      tarjetaId: c.id,
      orden: c.orden,
      apartadoNumero: c.apartadoNumero,
      apartadoTitulo: c.apartadoTitulo,
      subapartadoRuta: c.subapartadoRuta,
      pregunta: c.pregunta,
      respuesta: c.respuesta,
      pista: c.pista,
      aciertos,
      fallos,
      pistasUsadas,
      totalRespuestas: total,
      tasaAciertoPorcentaje: total > 0 ? roundTwo((aciertos / total) * 100) : null,
      tasaFalloPorcentaje: total > 0 ? roundTwo((fallos / total) * 100) : null,
      tasaPistasPorcentaje:
        total > 0 ? roundTwo((pistasUsadas / total) * 100) : null,
      alumnosQueFallaron: [...failByStudent.values()].sort(
        (a, b) => b.vecesFallada - a.vecesFallada,
      ),
      alumnosConPista: [...hintByStudent.values()].sort(
        (a, b) => b.vecesPista - a.vecesPista,
      ),
    };
  });

  const r1Rates = sesiones
    .map((s) => s.ronda1TasaAcierto)
    .filter((v): v is number => v !== null);
  const hintRates = sesiones
    .map((s) => s.tasaPistasPorcentaje)
    .filter((v): v is number => v !== null);

  return {
    mazo: {
      id: deckRow.id,
      slug: deckRow.slug,
      tituloVisible: deckRow.tituloVisible,
      bloqueTitulo: deckRow.bloqueTitulo ?? "General",
      temaNumero: deckRow.temaNumero,
      temaTitulo: deckRow.temaTitulo,
      estadoVisibilidad: deckRow.estadoVisibilidad,
      totalTarjetas: cards.length,
      apartados,
    },
    resumen: {
      sesionesTotales: sesiones.length,
      sesionesCompletadas100: sesiones.filter(
        (s) => s.estado === "completada_100",
      ).length,
      sesionesConFallosSinRepetir: sesiones.filter(
        (s) => s.estado === "finalizada_con_fallos",
      ).length,
      sesionesEnProgreso: sesiones.filter((s) => s.estado === "en_progreso")
        .length,
      alumnosDistintos: new Set(sesiones.map((s) => s.perfilId)).size,
      tasaAciertoRonda1Media:
        r1Rates.length > 0
          ? roundTwo(r1Rates.reduce((a, b) => a + b, 0) / r1Rates.length)
          : null,
      tasaUsoPistasMedia:
        hintRates.length > 0
          ? roundTwo(hintRates.reduce((a, b) => a + b, 0) / hintRates.length)
          : null,
      rondasMedias:
        sesiones.length > 0
          ? roundTwo(
              sesiones.reduce((a, b) => a + b.totalRondas, 0) / sesiones.length,
            )
          : null,
    },
    sesiones,
    tarjetasAnalisis,
  };
}

export async function getTeacherFlashcardSessionDetail(
  db: Db,
  actor: ActorContext,
  sesionId: string,
): Promise<TeacherFlashcardSessionDetail | null> {
  assertTeacher(actor);

  const [sessionRow] = await db
    .select({
      sesionId: sesionesTarjetas.id,
      perfilId: perfiles.id,
      alumnoNombre: perfiles.nombre,
      alumnoEmail: perfiles.email,
      mazoId: mazosTarjetas.id,
      mazoTitulo: mazosTarjetas.tituloVisible,
      bloqueId: bloques.id,
      bloqueTitulo: bloques.tituloVisible,
      bloqueOrden: bloques.orden,
      temaId: temas.id,
      temaNumero: temas.numeroTema,
      temaTitulo: temas.tituloVisible,
      apartadoNumero: sesionesTarjetas.apartadoNumero,
      apartadoTitulo: sesionesTarjetas.apartadoTitulo,
      estado: sesionesTarjetas.estado,
      totalTarjetasIniciales: sesionesTarjetas.totalTarjetasIniciales,
      totalRondas: sesionesTarjetas.totalRondas,
      tarjetasPendientesAlCerrar: sesionesTarjetas.tarjetasPendientesAlCerrar,
      inicioEn: sesionesTarjetas.inicioEn,
      finEn: sesionesTarjetas.finEn,
    })
    .from(sesionesTarjetas)
    .innerJoin(perfiles, eq(perfiles.id, sesionesTarjetas.perfilId))
    .innerJoin(mazosTarjetas, eq(mazosTarjetas.id, sesionesTarjetas.mazoId))
    .innerJoin(temas, eq(temas.id, mazosTarjetas.temaId))
    .leftJoin(bloques, eq(bloques.id, temas.bloqueId))
    .where(eq(sesionesTarjetas.id, sesionId))
    .limit(1);

  if (!sessionRow) return null;

  const [rounds, answers] = await Promise.all([
    db
      .select()
      .from(rondasTarjetas)
      .where(eq(rondasTarjetas.sesionId, sesionId))
      .orderBy(asc(rondasTarjetas.numeroRonda)),
    db
      .select()
      .from(respuestasTarjetas)
      .where(eq(respuestasTarjetas.sesionId, sesionId))
      .orderBy(asc(respuestasTarjetas.numeroRonda)),
  ]);

  const round1Ids =
    rounds.length > 0 ? parseCardOrderJson(rounds[0]!.tarjetasIdsOrden) : [];
  const cards =
    round1Ids.length > 0
      ? await db
          .select()
          .from(tarjetasDinamicas)
          .where(inArray(tarjetasDinamicas.id, round1Ids))
      : [];

  const cardById = new Map(cards.map((c) => [c.id, c]));
  const answersByCard = new Map<string, typeof answers>();
  for (const a of answers) {
    const list = answersByCard.get(a.tarjetaId) ?? [];
    list.push(a);
    answersByCard.set(a.tarjetaId, list);
  }

  const tarjetasDetalle = round1Ids
    .map((id) => cardById.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .map((c) => {
      const hist = (answersByCard.get(c.id) ?? []).map((a) => ({
        numeroRonda: a.numeroRonda,
        acertada: a.acertada,
        pistaUsada: a.pistaUsada,
        respondidoEn: a.respondidoEn,
      }));
      const last = hist[hist.length - 1];
      return {
        tarjetaId: c.id,
        orden: c.orden,
        apartadoNumero: c.apartadoNumero,
        apartadoTitulo: c.apartadoTitulo,
        subapartadoRuta: c.subapartadoRuta,
        pregunta: c.pregunta,
        respuesta: c.respuesta,
        pista: c.pista,
        falladaAlgunaVez: hist.some((h) => !h.acertada),
        usoPistaAlgunaVez: hist.some((h) => h.pistaUsada),
        dominadaAlFinal: Boolean(last?.acertada),
        historialPorRonda: hist,
      };
    });

  return {
    sesion: buildSessionRow(
      sessionRow,
      rounds.map((r) => ({
        numeroRonda: r.numeroRonda,
        totalTarjetas: r.totalTarjetas,
        aciertos: r.aciertos,
        fallos: r.fallos,
        pistasUsadas: r.pistasUsadas,
        completada: r.completada,
      })),
    ),
    tarjetasDetalle,
  };
}
