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
import { getAllowedBloqueIdsForStudent } from "@/lib/aula/enrollment-service";
import {
  evaluateCalendarState,
  type CalendarAccessState,
} from "@/lib/calendar/madrid";

type Db = DatabaseConnection["db"];

export type EstadoSesionTarjetas =
  | "en_progreso"
  | "completada_100"
  | "finalizada_con_fallos";

export interface FlashcardApartadoOption {
  numero: number;
  titulo: string;
  totalTarjetas: number;
}

export interface FlashcardDeckSummary {
  id: string;
  slug: string;
  tituloVisible: string;
  bloqueId: string | null;
  bloqueTitulo: string;
  bloqueOrden: number;
  temaId: string;
  temaNumero: number | null;
  temaTitulo: string;
  temaOrden: number;
  estadoAcceso: CalendarAccessState;
  estadoVisibilidad: string;
  totalTarjetas: number;
  apartados: FlashcardApartadoOption[];
  sesionActivaId: string | null;
  totalSesionesAlumno: number;
  ultimaSesion: {
    sesionId: string;
    estado: EstadoSesionTarjetas;
    apartadoNumero: number | null;
    apartadoTitulo: string | null;
    totalRondas: number;
    tasaAciertoRonda1: number | null;
    inicioEn: Date;
    finEn: Date | null;
  } | null;
}

export interface FlashcardItemView {
  id: string;
  orden: number;
  apartadoNumero: number;
  apartadoTitulo: string;
  subapartadoRuta: string | null;
  pregunta: string;
  respuesta: string;
  pista: string;
}

export interface FlashcardRoundSummary {
  id: string;
  numeroRonda: number;
  totalTarjetas: number;
  respondidas: number;
  aciertos: number;
  fallos: number;
  pistasUsadas: number;
  completada: boolean;
  tasaAciertoPorcentaje: number | null;
  inicioEn: Date;
  finEn: Date | null;
}

export interface FlashcardSessionState {
  id: string;
  mazoId: string;
  mazoTitulo: string;
  bloqueTitulo: string;
  temaNumero: number | null;
  temaTitulo: string;
  apartadoNumero: number | null;
  apartadoTitulo: string | null;
  ordenAleatorio: boolean;
  estado: EstadoSesionTarjetas;
  totalTarjetasIniciales: number;
  rondaActual: number;
  totalRondas: number;
  tarjetasPendientesAlCerrar: number;
  inicioEn: Date;
  finEn: Date | null;
  rondas: FlashcardRoundSummary[];
  rondaActiva: {
    id: string;
    numeroRonda: number;
    totalTarjetas: number;
    respondidas: number;
    aciertos: number;
    fallos: number;
    pistasUsadas: number;
    completada: boolean;
    tarjetasPendientes: FlashcardItemView[];
    tarjetasFalladasCount: number;
  } | null;
}

export interface StudentDeckSessionHistoryItem {
  sesionId: string;
  apartadoNumero: number | null;
  apartadoTitulo: string | null;
  estado: EstadoSesionTarjetas;
  totalTarjetasIniciales: number;
  totalRondas: number;
  tarjetasPendientesAlCerrar: number;
  totalPistasUsadas: number;
  rondas: Array<{
    numeroRonda: number;
    totalTarjetas: number;
    aciertos: number;
    fallos: number;
    pistasUsadas: number;
    completada: boolean;
  }>;
  inicioEn: Date;
  finEn: Date | null;
}

export interface FlashcardDeckDetail {
  deck: {
    id: string;
    slug: string;
    tituloVisible: string;
    bloqueTitulo: string;
    temaNumero: number | null;
    temaTitulo: string;
    totalTarjetas: number;
    apartados: FlashcardApartadoOption[];
  };
  sesionActivaId: string | null;
  historialSesiones: StudentDeckSessionHistoryItem[];
}

function roundTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function shuffleCardIds(ids: string[]): string[] {
  const copy = [...ids];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function parseCardOrderJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === "string");
    }
    return [];
  } catch {
    return [];
  }
}

async function assertDeckAccessibleToActor(
  db: Db,
  actor: ActorContext,
  mazoId: string,
  now: Date = new Date(),
) {
  assertAuthorizedActor(actor);

  const [row] = await db
    .select({
      id: mazosTarjetas.id,
      slug: mazosTarjetas.slug,
      tituloVisible: mazosTarjetas.tituloVisible,
      estadoVisibilidad: mazosTarjetas.estadoVisibilidad,
      fechaPublicacion: mazosTarjetas.fechaPublicacion,
      bloqueId: mazosTarjetas.bloqueId,
      bloqueTitulo: bloques.tituloVisible,
      temaId: temas.id,
      temaNumero: temas.numeroTema,
      temaTitulo: temas.tituloVisible,
      temaVisibilidad: temas.estadoVisibilidad,
    })
    .from(mazosTarjetas)
    .innerJoin(temas, eq(temas.id, mazosTarjetas.temaId))
    .leftJoin(bloques, eq(bloques.id, temas.bloqueId))
    .where(eq(mazosTarjetas.id, mazoId))
    .limit(1);

  if (!row) return null;

  if (actor.rol !== "profesor") {
    if (
      row.temaVisibilidad === "borrador" ||
      row.temaVisibilidad === "bloqueado"
    ) {
      return null;
    }
    const access = evaluateCalendarState(
      {
        estadoVisibilidad: row.estadoVisibilidad,
        fechaPublicacion: row.fechaPublicacion,
      },
      now,
    );
    if (access !== "disponible") {
      return null;
    }
    const allowedBloques = await getAllowedBloqueIdsForStudent(
      db,
      actor.perfilId,
    );
    if (
      allowedBloques !== null &&
      row.bloqueId &&
      !allowedBloques.has(row.bloqueId)
    ) {
      return null;
    }
  }

  return row;
}

export async function listAuthorizedFlashcardDecks(
  db: Db,
  actor: ActorContext,
  now: Date = new Date(),
): Promise<FlashcardDeckSummary[]> {
  assertAuthorizedActor(actor);
  const isTeacher = actor.rol === "profesor";

  const [deckRows, cardGroups, actorSessions, allowedBloques] =
    await Promise.all([
      db
        .select({
          id: mazosTarjetas.id,
          slug: mazosTarjetas.slug,
          tituloVisible: mazosTarjetas.tituloVisible,
          estadoVisibilidad: mazosTarjetas.estadoVisibilidad,
          fechaPublicacion: mazosTarjetas.fechaPublicacion,
          bloqueId: bloques.id,
          bloqueTitulo: bloques.tituloVisible,
          bloqueOrden: bloques.orden,
          temaId: temas.id,
          temaNumero: temas.numeroTema,
          temaTitulo: temas.tituloVisible,
          temaOrden: temas.orden,
          temaVisibilidad: temas.estadoVisibilidad,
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
          mazoId: sesionesTarjetas.mazoId,
          estado: sesionesTarjetas.estado,
          apartadoNumero: sesionesTarjetas.apartadoNumero,
          apartadoTitulo: sesionesTarjetas.apartadoTitulo,
          totalRondas: sesionesTarjetas.totalRondas,
          inicioEn: sesionesTarjetas.inicioEn,
          finEn: sesionesTarjetas.finEn,
        })
        .from(sesionesTarjetas)
        .where(eq(sesionesTarjetas.perfilId, actor.perfilId))
        .orderBy(desc(sesionesTarjetas.inicioEn)),
      isTeacher
        ? Promise.resolve(null)
        : getAllowedBloqueIdsForStudent(db, actor.perfilId),
    ]);

  const sessionIds = actorSessions.map((s) => s.sesionId);
  const round1Rows =
    sessionIds.length > 0
      ? await db
          .select({
            sesionId: rondasTarjetas.sesionId,
            totalTarjetas: rondasTarjetas.totalTarjetas,
            aciertos: rondasTarjetas.aciertos,
            fallos: rondasTarjetas.fallos,
          })
          .from(rondasTarjetas)
          .where(
            and(
              inArray(rondasTarjetas.sesionId, sessionIds),
              eq(rondasTarjetas.numeroRonda, 1),
            ),
          )
      : [];

  const round1BySession = new Map(round1Rows.map((r) => [r.sesionId, r]));

  const apartadosByMazo = new Map<string, FlashcardApartadoOption[]>();
  const totalByMazo = new Map<string, number>();
  for (const row of cardGroups) {
    const list = apartadosByMazo.get(row.mazoId) ?? [];
    const total = Number(row.total);
    const existing = list.find((a) => a.numero === row.apartadoNumero);
    if (existing) {
      existing.totalTarjetas += total;
    } else {
      list.push({
        numero: row.apartadoNumero,
        titulo: row.apartadoTitulo,
        totalTarjetas: total,
      });
    }
    apartadosByMazo.set(row.mazoId, list);
    totalByMazo.set(row.mazoId, (totalByMazo.get(row.mazoId) ?? 0) + total);
  }

  const sessionsByMazo = new Map<string, typeof actorSessions>();
  for (const s of actorSessions) {
    const list = sessionsByMazo.get(s.mazoId) ?? [];
    list.push(s);
    sessionsByMazo.set(s.mazoId, list);
  }

  const result: FlashcardDeckSummary[] = [];
  for (const row of deckRows) {
    if (!isTeacher) {
      if (
        row.temaVisibilidad === "borrador" ||
        row.temaVisibilidad === "bloqueado"
      ) {
        continue;
      }
      if (
        allowedBloques !== null &&
        row.bloqueId &&
        !allowedBloques.has(row.bloqueId)
      ) {
        continue;
      }
    }
    const access = evaluateCalendarState(
      {
        estadoVisibilidad: row.estadoVisibilidad,
        fechaPublicacion: row.fechaPublicacion,
      },
      now,
    );
    if (!isTeacher && access !== "disponible") {
      continue;
    }

    const mSessions = sessionsByMazo.get(row.id) ?? [];
    const active = mSessions.find((s) => s.estado === "en_progreso") ?? null;
    const latest = mSessions[0] ?? null;
    const latestR1 = latest ? round1BySession.get(latest.sesionId) : null;
    const r1Answered = latestR1 ? latestR1.aciertos + latestR1.fallos : 0;

    result.push({
      id: row.id,
      slug: row.slug,
      tituloVisible: row.tituloVisible,
      bloqueId: row.bloqueId,
      bloqueTitulo: row.bloqueTitulo ?? "General",
      bloqueOrden: row.bloqueOrden ?? 99,
      temaId: row.temaId,
      temaNumero: row.temaNumero,
      temaTitulo: row.temaTitulo,
      temaOrden: row.temaOrden,
      estadoAcceso: access,
      estadoVisibilidad: row.estadoVisibilidad,
      totalTarjetas: totalByMazo.get(row.id) ?? 0,
      apartados: apartadosByMazo.get(row.id) ?? [],
      sesionActivaId: active?.sesionId ?? null,
      totalSesionesAlumno: mSessions.length,
      ultimaSesion: latest
        ? {
            sesionId: latest.sesionId,
            estado: latest.estado,
            apartadoNumero: latest.apartadoNumero,
            apartadoTitulo: latest.apartadoTitulo,
            totalRondas: latest.totalRondas,
            tasaAciertoRonda1:
              r1Answered > 0 && latestR1
                ? roundTwo((latestR1.aciertos / r1Answered) * 100)
                : null,
            inicioEn: latest.inicioEn,
            finEn: latest.finEn,
          }
        : null,
    });
  }

  return result;
}

export async function getFlashcardDeckDetail(
  db: Db,
  actor: ActorContext,
  mazoId: string,
  now: Date = new Date(),
): Promise<FlashcardDeckDetail | null> {
  const deck = await assertDeckAccessibleToActor(db, actor, mazoId, now);
  if (!deck) return null;

  const [apartadoRows, mySessions] = await Promise.all([
    db
      .select({
        apartadoNumero: tarjetasDinamicas.apartadoNumero,
        apartadoTitulo: tarjetasDinamicas.apartadoTitulo,
        total: count(tarjetasDinamicas.id),
      })
      .from(tarjetasDinamicas)
      .where(eq(tarjetasDinamicas.mazoId, mazoId))
      .groupBy(
        tarjetasDinamicas.apartadoNumero,
        tarjetasDinamicas.apartadoTitulo,
      )
      .orderBy(asc(tarjetasDinamicas.apartadoNumero)),
    db
      .select()
      .from(sesionesTarjetas)
      .where(
        and(
          eq(sesionesTarjetas.mazoId, mazoId),
          eq(sesionesTarjetas.perfilId, actor.perfilId),
        ),
      )
      .orderBy(desc(sesionesTarjetas.inicioEn))
      .limit(20),
  ]);

  const apartados: FlashcardApartadoOption[] = [];
  let totalTarjetas = 0;
  for (const row of apartadoRows) {
    const total = Number(row.total);
    totalTarjetas += total;
    const existing = apartados.find((a) => a.numero === row.apartadoNumero);
    if (existing) {
      existing.totalTarjetas += total;
    } else {
      apartados.push({
        numero: row.apartadoNumero,
        titulo: row.apartadoTitulo,
        totalTarjetas: total,
      });
    }
  }

  const sessionIds = mySessions.map((s) => s.id);
  const allRounds =
    sessionIds.length > 0
      ? await db
          .select()
          .from(rondasTarjetas)
          .where(inArray(rondasTarjetas.sesionId, sessionIds))
          .orderBy(asc(rondasTarjetas.numeroRonda))
      : [];

  const roundsBySession = new Map<string, typeof allRounds>();
  for (const r of allRounds) {
    const list = roundsBySession.get(r.sesionId) ?? [];
    list.push(r);
    roundsBySession.set(r.sesionId, list);
  }

  const activeSession =
    mySessions.find((s) => s.estado === "en_progreso") ?? null;

  return {
    deck: {
      id: deck.id,
      slug: deck.slug,
      tituloVisible: deck.tituloVisible,
      bloqueTitulo: deck.bloqueTitulo ?? "General",
      temaNumero: deck.temaNumero,
      temaTitulo: deck.temaTitulo,
      totalTarjetas,
      apartados,
    },
    sesionActivaId: activeSession?.id ?? null,
    historialSesiones: mySessions.map((s) => {
      const sRounds = roundsBySession.get(s.id) ?? [];
      return {
        sesionId: s.id,
        apartadoNumero: s.apartadoNumero,
        apartadoTitulo: s.apartadoTitulo,
        estado: s.estado,
        totalTarjetasIniciales: s.totalTarjetasIniciales,
        totalRondas: s.totalRondas,
        tarjetasPendientesAlCerrar: s.tarjetasPendientesAlCerrar,
        totalPistasUsadas: sRounds.reduce((acc, r) => acc + r.pistasUsadas, 0),
        rondas: sRounds.map((r) => ({
          numeroRonda: r.numeroRonda,
          totalTarjetas: r.totalTarjetas,
          aciertos: r.aciertos,
          fallos: r.fallos,
          pistasUsadas: r.pistasUsadas,
          completada: r.completada,
        })),
        inicioEn: s.inicioEn,
        finEn: s.finEn,
      };
    }),
  };
}

export async function getFlashcardSessionState(
  db: Db,
  actor: ActorContext,
  sesionId: string,
): Promise<FlashcardSessionState | null> {
  assertAuthorizedActor(actor);

  const [sessionRow] = await db
    .select({
      id: sesionesTarjetas.id,
      perfilId: sesionesTarjetas.perfilId,
      mazoId: sesionesTarjetas.mazoId,
      apartadoNumero: sesionesTarjetas.apartadoNumero,
      apartadoTitulo: sesionesTarjetas.apartadoTitulo,
      ordenAleatorio: sesionesTarjetas.ordenAleatorio,
      estado: sesionesTarjetas.estado,
      totalTarjetasIniciales: sesionesTarjetas.totalTarjetasIniciales,
      rondaActual: sesionesTarjetas.rondaActual,
      totalRondas: sesionesTarjetas.totalRondas,
      tarjetasPendientesAlCerrar: sesionesTarjetas.tarjetasPendientesAlCerrar,
      inicioEn: sesionesTarjetas.inicioEn,
      finEn: sesionesTarjetas.finEn,
      mazoTitulo: mazosTarjetas.tituloVisible,
      temaNumero: temas.numeroTema,
      temaTitulo: temas.tituloVisible,
      bloqueTitulo: bloques.tituloVisible,
    })
    .from(sesionesTarjetas)
    .innerJoin(mazosTarjetas, eq(mazosTarjetas.id, sesionesTarjetas.mazoId))
    .innerJoin(temas, eq(temas.id, mazosTarjetas.temaId))
    .leftJoin(bloques, eq(bloques.id, temas.bloqueId))
    .where(eq(sesionesTarjetas.id, sesionId))
    .limit(1);

  if (!sessionRow) return null;
  if (actor.rol !== "profesor" && sessionRow.perfilId !== actor.perfilId) {
    return null;
  }

  const rounds = await db
    .select()
    .from(rondasTarjetas)
    .where(eq(rondasTarjetas.sesionId, sesionId))
    .orderBy(asc(rondasTarjetas.numeroRonda));

  const currentRound =
    rounds.find((r) => r.numeroRonda === sessionRow.rondaActual) ??
    rounds[rounds.length - 1] ??
    null;

  let rondaActiva: FlashcardSessionState["rondaActiva"] = null;

  if (currentRound) {
    const orderedIds = parseCardOrderJson(currentRound.tarjetasIdsOrden);
    const answeredRows = await db
      .select({
        tarjetaId: respuestasTarjetas.tarjetaId,
        acertada: respuestasTarjetas.acertada,
      })
      .from(respuestasTarjetas)
      .where(eq(respuestasTarjetas.rondaId, currentRound.id));

    const answeredSet = new Set(answeredRows.map((a) => a.tarjetaId));
    const pendingIds = orderedIds.filter((id) => !answeredSet.has(id));

    const pendingCardsRows =
      pendingIds.length > 0
        ? await db
            .select({
              id: tarjetasDinamicas.id,
              orden: tarjetasDinamicas.orden,
              apartadoNumero: tarjetasDinamicas.apartadoNumero,
              apartadoTitulo: tarjetasDinamicas.apartadoTitulo,
              subapartadoRuta: tarjetasDinamicas.subapartadoRuta,
              pregunta: tarjetasDinamicas.pregunta,
              respuesta: tarjetasDinamicas.respuesta,
              pista: tarjetasDinamicas.pista,
            })
            .from(tarjetasDinamicas)
            .where(inArray(tarjetasDinamicas.id, pendingIds))
        : [];

    const byId = new Map(pendingCardsRows.map((c) => [c.id, c]));
    const tarjetasPendientes = pendingIds
      .map((id) => byId.get(id))
      .filter((c): c is FlashcardItemView => Boolean(c));

    rondaActiva = {
      id: currentRound.id,
      numeroRonda: currentRound.numeroRonda,
      totalTarjetas: currentRound.totalTarjetas,
      respondidas: answeredRows.length,
      aciertos: currentRound.aciertos,
      fallos: currentRound.fallos,
      pistasUsadas: currentRound.pistasUsadas,
      completada: currentRound.completada,
      tarjetasPendientes,
      tarjetasFalladasCount: currentRound.fallos,
    };
  }

  return {
    id: sessionRow.id,
    mazoId: sessionRow.mazoId,
    mazoTitulo: sessionRow.mazoTitulo,
    bloqueTitulo: sessionRow.bloqueTitulo ?? "General",
    temaNumero: sessionRow.temaNumero,
    temaTitulo: sessionRow.temaTitulo,
    apartadoNumero: sessionRow.apartadoNumero,
    apartadoTitulo: sessionRow.apartadoTitulo,
    ordenAleatorio: sessionRow.ordenAleatorio,
    estado: sessionRow.estado,
    totalTarjetasIniciales: sessionRow.totalTarjetasIniciales,
    rondaActual: sessionRow.rondaActual,
    totalRondas: sessionRow.totalRondas,
    tarjetasPendientesAlCerrar: sessionRow.tarjetasPendientesAlCerrar,
    inicioEn: sessionRow.inicioEn,
    finEn: sessionRow.finEn,
    rondas: rounds.map((r) => {
      const answered = r.aciertos + r.fallos;
      return {
        id: r.id,
        numeroRonda: r.numeroRonda,
        totalTarjetas: r.totalTarjetas,
        respondidas: answered,
        aciertos: r.aciertos,
        fallos: r.fallos,
        pistasUsadas: r.pistasUsadas,
        completada: r.completada,
        tasaAciertoPorcentaje:
          answered > 0 ? roundTwo((r.aciertos / answered) * 100) : null,
        inicioEn: r.inicioEn,
        finEn: r.finEn,
      };
    }),
    rondaActiva,
  };
}

export async function startFlashcardSession(
  db: Db,
  actor: ActorContext,
  params: {
    mazoId: string;
    apartadoNumero: number | null;
    ordenAleatorio?: boolean;
  },
  now: Date = new Date(),
): Promise<FlashcardSessionState | null> {
  const deck = await assertDeckAccessibleToActor(db, actor, params.mazoId, now);
  if (!deck) return null;

  const whereClause =
    params.apartadoNumero !== null
      ? and(
          eq(tarjetasDinamicas.mazoId, params.mazoId),
          eq(tarjetasDinamicas.apartadoNumero, params.apartadoNumero),
        )
      : eq(tarjetasDinamicas.mazoId, params.mazoId);

  const cards = await db
    .select({
      id: tarjetasDinamicas.id,
      apartadoTitulo: tarjetasDinamicas.apartadoTitulo,
    })
    .from(tarjetasDinamicas)
    .where(whereClause)
    .orderBy(asc(tarjetasDinamicas.orden));

  if (cards.length === 0) {
    throw new Error("no_cards_for_selection");
  }

  const orderedIds = params.ordenAleatorio
    ? shuffleCardIds(cards.map((c) => c.id))
    : cards.map((c) => c.id);

  const apartadoTitulo =
    params.apartadoNumero !== null ? (cards[0]?.apartadoTitulo ?? null) : null;

  const sesionId = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(sesionesTarjetas)
      .values({
        perfilId: actor.perfilId,
        mazoId: params.mazoId,
        apartadoNumero: params.apartadoNumero,
        apartadoTitulo,
        ordenAleatorio: Boolean(params.ordenAleatorio),
        estado: "en_progreso",
        totalTarjetasIniciales: orderedIds.length,
        rondaActual: 1,
        totalRondas: 1,
        tarjetasPendientesAlCerrar: 0,
        inicioEn: now,
        actualizadoEn: now,
      })
      .returning({ id: sesionesTarjetas.id });

    await tx.insert(rondasTarjetas).values({
      sesionId: created!.id,
      numeroRonda: 1,
      tarjetasIdsOrden: JSON.stringify(orderedIds),
      totalTarjetas: orderedIds.length,
      inicioEn: now,
    });

    return created!.id;
  });

  return getFlashcardSessionState(db, actor, sesionId);
}

export async function recordFlashcardAnswer(
  db: Db,
  actor: ActorContext,
  params: {
    sesionId: string;
    tarjetaId: string;
    acertada: boolean;
    pistaUsada: boolean;
  },
  now: Date = new Date(),
): Promise<FlashcardSessionState | null> {
  assertAuthorizedActor(actor);

  const [session] = await db
    .select()
    .from(sesionesTarjetas)
    .where(eq(sesionesTarjetas.id, params.sesionId))
    .limit(1);

  if (!session || session.perfilId !== actor.perfilId) {
    return null;
  }
  if (session.estado !== "en_progreso") {
    return getFlashcardSessionState(db, actor, session.id);
  }

  const [activeRound] = await db
    .select()
    .from(rondasTarjetas)
    .where(
      and(
        eq(rondasTarjetas.sesionId, session.id),
        eq(rondasTarjetas.numeroRonda, session.rondaActual),
      ),
    )
    .limit(1);

  if (!activeRound || activeRound.completada) {
    return getFlashcardSessionState(db, actor, session.id);
  }

  const allowedIds = new Set(parseCardOrderJson(activeRound.tarjetasIdsOrden));
  if (!allowedIds.has(params.tarjetaId)) {
    throw new Error("card_not_in_active_round");
  }

  await db.transaction(async (tx) => {
    await tx
      .insert(respuestasTarjetas)
      .values({
        sesionId: session.id,
        rondaId: activeRound.id,
        tarjetaId: params.tarjetaId,
        numeroRonda: activeRound.numeroRonda,
        acertada: params.acertada,
        pistaUsada: params.pistaUsada,
        respondidoEn: now,
      })
      .onConflictDoNothing({
        target: [respuestasTarjetas.rondaId, respuestasTarjetas.tarjetaId],
      });

    const roundAnswers = await tx
      .select({
        acertada: respuestasTarjetas.acertada,
        pistaUsada: respuestasTarjetas.pistaUsada,
      })
      .from(respuestasTarjetas)
      .where(eq(respuestasTarjetas.rondaId, activeRound.id));

    const aciertos = roundAnswers.filter((a) => a.acertada).length;
    const fallos = roundAnswers.filter((a) => !a.acertada).length;
    const pistasUsadas = roundAnswers.filter((a) => a.pistaUsada).length;
    const completada = roundAnswers.length >= activeRound.totalTarjetas;

    await tx
      .update(rondasTarjetas)
      .set({
        aciertos,
        fallos,
        pistasUsadas,
        completada,
        finEn: completada ? now : null,
      })
      .where(eq(rondasTarjetas.id, activeRound.id));

    if (completada && fallos === 0) {
      await tx
        .update(sesionesTarjetas)
        .set({
          estado: "completada_100",
          tarjetasPendientesAlCerrar: 0,
          finEn: now,
          actualizadoEn: now,
        })
        .where(eq(sesionesTarjetas.id, session.id));
    } else {
      await tx
        .update(sesionesTarjetas)
        .set({ actualizadoEn: now })
        .where(eq(sesionesTarjetas.id, session.id));
    }
  });

  return getFlashcardSessionState(db, actor, session.id);
}

export async function startNextFlashcardRound(
  db: Db,
  actor: ActorContext,
  sesionId: string,
  now: Date = new Date(),
): Promise<FlashcardSessionState | null> {
  assertAuthorizedActor(actor);

  const [session] = await db
    .select()
    .from(sesionesTarjetas)
    .where(eq(sesionesTarjetas.id, sesionId))
    .limit(1);

  if (!session || session.perfilId !== actor.perfilId) {
    return null;
  }
  if (session.estado !== "en_progreso") {
    throw new Error("session_already_finished");
  }

  const [currentRound] = await db
    .select()
    .from(rondasTarjetas)
    .where(
      and(
        eq(rondasTarjetas.sesionId, session.id),
        eq(rondasTarjetas.numeroRonda, session.rondaActual),
      ),
    )
    .limit(1);

  if (!currentRound || !currentRound.completada) {
    throw new Error("current_round_not_completed");
  }

  const failedRows = await db
    .select({ tarjetaId: respuestasTarjetas.tarjetaId })
    .from(respuestasTarjetas)
    .where(
      and(
        eq(respuestasTarjetas.rondaId, currentRound.id),
        eq(respuestasTarjetas.acertada, false),
      ),
    );

  if (failedRows.length === 0) {
    throw new Error("no_failed_cards_to_repeat");
  }

  const failedSet = new Set(failedRows.map((r) => r.tarjetaId));
  const previousOrder = parseCardOrderJson(currentRound.tarjetasIdsOrden);
  const failedOrdered = previousOrder.filter((id) => failedSet.has(id));
  const nextOrder = session.ordenAleatorio
    ? shuffleCardIds(failedOrdered)
    : failedOrdered;
  const nextRoundNumber = currentRound.numeroRonda + 1;

  await db.transaction(async (tx) => {
    await tx.insert(rondasTarjetas).values({
      sesionId: session.id,
      numeroRonda: nextRoundNumber,
      tarjetasIdsOrden: JSON.stringify(nextOrder),
      totalTarjetas: nextOrder.length,
      inicioEn: now,
    });

    await tx
      .update(sesionesTarjetas)
      .set({
        rondaActual: nextRoundNumber,
        totalRondas: nextRoundNumber,
        actualizadoEn: now,
      })
      .where(eq(sesionesTarjetas.id, session.id));
  });

  return getFlashcardSessionState(db, actor, session.id);
}

export async function finalizeFlashcardSession(
  db: Db,
  actor: ActorContext,
  sesionId: string,
  now: Date = new Date(),
): Promise<FlashcardSessionState | null> {
  assertAuthorizedActor(actor);

  const [session] = await db
    .select()
    .from(sesionesTarjetas)
    .where(eq(sesionesTarjetas.id, sesionId))
    .limit(1);

  if (!session || session.perfilId !== actor.perfilId) {
    return null;
  }
  if (session.estado !== "en_progreso") {
    return getFlashcardSessionState(db, actor, session.id);
  }

  const [currentRound] = await db
    .select()
    .from(rondasTarjetas)
    .where(
      and(
        eq(rondasTarjetas.sesionId, session.id),
        eq(rondasTarjetas.numeroRonda, session.rondaActual),
      ),
    )
    .limit(1);

  const answeredInCurrent = currentRound
    ? currentRound.aciertos + currentRound.fallos
    : 0;
  const unansweredInCurrent = currentRound
    ? Math.max(0, currentRound.totalTarjetas - answeredInCurrent)
    : 0;
  const pendingAtClose =
    (currentRound?.fallos ?? 0) + unansweredInCurrent;

  const finalState: EstadoSesionTarjetas =
    pendingAtClose === 0 && Boolean(currentRound?.completada)
      ? "completada_100"
      : "finalizada_con_fallos";

  await db
    .update(sesionesTarjetas)
    .set({
      estado: finalState,
      tarjetasPendientesAlCerrar: pendingAtClose,
      finEn: now,
      actualizadoEn: now,
    })
    .where(eq(sesionesTarjetas.id, session.id));

  return getFlashcardSessionState(db, actor, session.id);
}
