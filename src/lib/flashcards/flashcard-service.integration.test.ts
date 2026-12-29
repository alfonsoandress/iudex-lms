import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import type { ActorContext } from "@/db/repositories/types";
import { bloques, subtemas, temas } from "@/db/schema/curriculum";
import { mazosTarjetas, tarjetasDinamicas } from "@/db/schema/flashcards";
import { perfiles } from "@/db/schema/identity";
import { getTeacherFileExplorerTree } from "@/lib/admin/explorer-service";
import {
  getTeacherFlashcardDeckAnalytics,
  getTeacherFlashcardSessionDetail,
  getTeacherFlashcardsOverview,
} from "@/lib/admin/flashcard-results-service";
import {
  finalizeFlashcardSession,
  getFlashcardDeckDetail,
  getFlashcardSessionState,
  listAuthorizedFlashcardDecks,
  recordFlashcardAnswer,
  startFlashcardSession,
  startNextFlashcardRound,
} from "./flashcard-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("flashcards engine, multi-round mastery & teacher analytics (PostgreSQL 16)", () => {
  let conn: DatabaseConnection;
  let teacher: ActorContext;
  let studentA: ActorContext;
  let studentB: ActorContext;
  let publicDeckId: string;
  let blockedDeckId: string;
  let card1Id: string;
  let card2Id: string;
  let card3Id: string;
  let card4Id: string;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
    const suffix = Date.now().toString();

    const [pT, pA, pB] = await conn.db
      .insert(perfiles)
      .values([
        {
          email: `fc-prof-${suffix}@example.com`,
          nombre: "Docente Flashcards",
          dni: `T${suffix.slice(-7)}A`,
          rol: "profesor",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `fc-alum-a-${suffix}@example.com`,
          nombre: "Alumno Flashcards A",
          dni: `A${suffix.slice(-7)}B`,
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `fc-alum-b-${suffix}@example.com`,
          nombre: "Alumno Flashcards B",
          dni: `B${suffix.slice(-7)}C`,
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
      ])
      .returning();

    teacher = {
      perfilId: pT!.id,
      rol: "profesor",
      activo: true,
      politicaAceptada: true,
    };
    studentA = {
      perfilId: pA!.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };
    studentB = {
      perfilId: pB!.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };

    const [bloque] = await conn.db
      .insert(bloques)
      .values({
        slug: `fc-bloque-${suffix}`,
        tituloVisible: "Bloque Demo Flashcards",
        orden: 90,
      })
      .returning();

    const [temaPub, temaBlocked] = await conn.db
      .insert(temas)
      .values([
        {
          bloqueId: bloque!.id,
          slug: `fc-tema-pub-${suffix}`,
          numeroTema: 91,
          tituloVisible: "Tema 91",
          orden: 91,
          estadoVisibilidad: "publicado",
        },
        {
          bloqueId: bloque!.id,
          slug: `fc-tema-blk-${suffix}`,
          numeroTema: 92,
          tituloVisible: "Tema 92",
          orden: 92,
          estadoVisibilidad: "publicado",
        },
      ])
      .returning();

    const [subPub, subBlk] = await conn.db
      .insert(subtemas)
      .values([
        {
          temaId: temaPub!.id,
          slug: "tarjetas-dinamicas",
          tituloVisible: "Tarjetas dinámicas",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
        {
          temaId: temaBlocked!.id,
          slug: "tarjetas-dinamicas",
          tituloVisible: "Tarjetas dinámicas",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
      ])
      .returning();

    const [mPub, mBlk] = await conn.db
      .insert(mazosTarjetas)
      .values([
        {
          temaId: temaPub!.id,
          subtemaId: subPub!.id,
          bloqueId: bloque!.id,
          slug: `fc-mazo-pub-${suffix}`,
          tituloVisible: "Tarjetas dinámicas - Tema 91. Demo",
          estadoVisibilidad: "publicado",
          fechaPublicacion: new Date(Date.now() - 60_000),
        },
        {
          temaId: temaBlocked!.id,
          subtemaId: subBlk!.id,
          bloqueId: bloque!.id,
          slug: `fc-mazo-blk-${suffix}`,
          tituloVisible: "Tarjetas dinámicas - Tema 92. Oculto",
          estadoVisibilidad: "bloqueado",
        },
      ])
      .returning();

    publicDeckId = mPub!.id;
    blockedDeckId = mBlk!.id;

    const insertedCards = await conn.db
      .insert(tarjetasDinamicas)
      .values([
        {
          mazoId: publicDeckId,
          orden: 1,
          apartadoNumero: 1,
          apartadoTitulo: "Apartado Uno",
          subapartadoRuta: "1.1 Base",
          pregunta: "¿Pregunta 1?",
          respuesta: "Respuesta 1",
          pista: "Pista 1",
        },
        {
          mazoId: publicDeckId,
          orden: 2,
          apartadoNumero: 1,
          apartadoTitulo: "Apartado Uno",
          subapartadoRuta: "1.2 Detalle",
          pregunta: "¿Pregunta 2?",
          respuesta: "Respuesta 2",
          pista: "Pista 2",
        },
        {
          mazoId: publicDeckId,
          orden: 3,
          apartadoNumero: 1,
          apartadoTitulo: "Apartado Uno",
          subapartadoRuta: "1.2 Detalle",
          pregunta: "¿Pregunta 3?",
          respuesta: "Respuesta 3",
          pista: "Pista 3",
        },
        {
          mazoId: publicDeckId,
          orden: 4,
          apartadoNumero: 2,
          apartadoTitulo: "Apartado Dos",
          subapartadoRuta: "2.1 Reglas",
          pregunta: "¿Pregunta 4?",
          respuesta: "Respuesta 4",
          pista: "Pista 4",
        },
      ])
      .returning();

    card1Id = insertedCards[0]!.id;
    card2Id = insertedCards[1]!.id;
    card3Id = insertedCards[2]!.id;
    card4Id = insertedCards[3]!.id;
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("enforces deck visibility and apartado scoping", async () => {
    const decksForStudent = await listAuthorizedFlashcardDecks(
      conn.db,
      studentA,
    );
    expect(decksForStudent.some((d) => d.id === publicDeckId)).toBe(true);
    expect(decksForStudent.some((d) => d.id === blockedDeckId)).toBe(false);

    const blockedDetail = await getFlashcardDeckDetail(
      conn.db,
      studentA,
      blockedDeckId,
    );
    expect(blockedDetail).toBeNull();

    const detail = await getFlashcardDeckDetail(
      conn.db,
      studentA,
      publicDeckId,
    );
    expect(detail?.deck.totalTarjetas).toBe(4);
    expect(detail?.deck.apartados).toEqual([
      { numero: 1, titulo: "Apartado Uno", totalTarjetas: 3 },
      { numero: 2, titulo: "Apartado Dos", totalTarjetas: 1 },
    ]);

    // Starting on Apartado 2 selects only card 4
    const ap2Session = await startFlashcardSession(conn.db, studentA, {
      mazoId: publicDeckId,
      apartadoNumero: 2,
    });
    expect(ap2Session?.totalTarjetasIniciales).toBe(1);
    expect(ap2Session?.rondaActiva?.tarjetasPendientes.map((c) => c.id)).toEqual(
      [card4Id],
    );
  });

  it("runs multi-round failure review until 100% mastery with hint tracking and idempotency", async () => {
    const s0 = await startFlashcardSession(conn.db, studentA, {
      mazoId: publicDeckId,
      apartadoNumero: 1,
    });
    expect(s0).not.toBeNull();
    const sesionId = s0!.id;

    // Isolation check: Student B cannot read Student A's session
    const foreignRead = await getFlashcardSessionState(
      conn.db,
      studentB,
      sesionId,
    );
    expect(foreignRead).toBeNull();

    // Round 1: card1 OK (no hint), card2 FAIL (with hint), card3 FAIL (no hint)
    await recordFlashcardAnswer(conn.db, studentA, {
      sesionId,
      tarjetaId: card1Id,
      acertada: true,
      pistaUsada: false,
    });
    // Duplicate submission of card1 in Round 1 must be idempotent
    await recordFlashcardAnswer(conn.db, studentA, {
      sesionId,
      tarjetaId: card1Id,
      acertada: false,
      pistaUsada: true,
    });
    await recordFlashcardAnswer(conn.db, studentA, {
      sesionId,
      tarjetaId: card2Id,
      acertada: false,
      pistaUsada: true,
    });
    const afterR1 = await recordFlashcardAnswer(conn.db, studentA, {
      sesionId,
      tarjetaId: card3Id,
      acertada: false,
      pistaUsada: false,
    });

    expect(afterR1?.estado).toBe("en_progreso");
    expect(afterR1?.rondaActiva?.completada).toBe(true);
    expect(afterR1?.rondaActiva?.aciertos).toBe(1);
    expect(afterR1?.rondaActiva?.fallos).toBe(2);
    expect(afterR1?.rondaActiva?.pistasUsadas).toBe(1);

    // Round 2: ONLY failed cards [card2, card3]
    const r2Start = await startNextFlashcardRound(conn.db, studentA, sesionId);
    expect(r2Start?.rondaActual).toBe(2);
    expect(r2Start?.rondaActiva?.tarjetasPendientes.map((c) => c.id)).toEqual([
      card2Id,
      card3Id,
    ]);

    await recordFlashcardAnswer(conn.db, studentA, {
      sesionId,
      tarjetaId: card2Id,
      acertada: true,
      pistaUsada: false,
    });
    const afterR2 = await recordFlashcardAnswer(conn.db, studentA, {
      sesionId,
      tarjetaId: card3Id,
      acertada: false,
      pistaUsada: true,
    });
    expect(afterR2?.estado).toBe("en_progreso");
    expect(afterR2?.rondaActiva?.fallos).toBe(1);

    // Round 3: ONLY card3 -> answered right -> auto-completes 100%
    const r3Start = await startNextFlashcardRound(conn.db, studentA, sesionId);
    expect(r3Start?.rondaActiva?.tarjetasPendientes.map((c) => c.id)).toEqual([
      card3Id,
    ]);
    const afterR3 = await recordFlashcardAnswer(conn.db, studentA, {
      sesionId,
      tarjetaId: card3Id,
      acertada: true,
      pistaUsada: false,
    });

    expect(afterR3?.estado).toBe("completada_100");
    expect(afterR3?.totalRondas).toBe(3);
    expect(afterR3?.tarjetasPendientesAlCerrar).toBe(0);
    expect(afterR3?.rondas.map((r) => [r.aciertos, r.fallos, r.pistasUsadas])).toEqual([
      [1, 2, 1],
      [1, 1, 1],
      [1, 0, 0],
    ]);

    // Teacher drill-down verifies full session detail & hint flags
    const teacherDetail = await getTeacherFlashcardSessionDetail(
      conn.db,
      teacher,
      sesionId,
    );
    expect(teacherDetail?.sesion.estado).toBe("completada_100");
    expect(teacherDetail?.sesion.totalPistasUsadas).toBe(2);
    const c3Detail = teacherDetail?.tarjetasDetalle.find(
      (c) => c.tarjetaId === card3Id,
    );
    expect(c3Detail?.falladaAlgunaVez).toBe(true);
    expect(c3Detail?.usoPistaAlgunaVez).toBe(true);
    expect(c3Detail?.dominadaAlFinal).toBe(true);
    expect(c3Detail?.historialPorRonda.length).toBe(3);
  });

  it("records abandonment with unrepeated failures and aggregates teacher analytics", async () => {
    const s = await startFlashcardSession(conn.db, studentB, {
      mazoId: publicDeckId,
      apartadoNumero: 2,
    });
    const sesionId = s!.id;

    await recordFlashcardAnswer(conn.db, studentB, {
      sesionId,
      tarjetaId: card4Id,
      acertada: false,
      pistaUsada: true,
    });

    const finalized = await finalizeFlashcardSession(
      conn.db,
      studentB,
      sesionId,
    );
    expect(finalized?.estado).toBe("finalizada_con_fallos");
    expect(finalized?.tarjetasPendientesAlCerrar).toBe(1);

    const deckAnalytics = await getTeacherFlashcardDeckAnalytics(
      conn.db,
      teacher,
      publicDeckId,
    );
    expect(deckAnalytics?.resumen.sesionesCompletadas100).toBeGreaterThanOrEqual(
      1,
    );
    expect(
      deckAnalytics?.resumen.sesionesConFallosSinRepetir,
    ).toBeGreaterThanOrEqual(1);

    const card4Stats = deckAnalytics?.tarjetasAnalisis.find(
      (c) => c.tarjetaId === card4Id,
    );
    expect(card4Stats?.fallos).toBe(1);
    expect(card4Stats?.pistasUsadas).toBe(1);
    expect(card4Stats?.alumnosConPista[0]?.perfilId).toBe(studentB.perfilId);

    const overview = await getTeacherFlashcardsOverview(conn.db, teacher);
    expect(overview.sesiones.some((row) => row.sesionId === sesionId)).toBe(
      true,
    );
  });

  it("exposes individual apartados in the Tarjetas dinámicas explorer folder and lets teachers practice without polluting student analytics", async () => {
    // 1. Explorer tree expands deck into per-apartado items + Tema Completo
    const tree = await getTeacherFileExplorerTree(conn.db, teacher);
    const allFlashcardNodes = tree.flatMap((b) =>
      b.temas.flatMap((t) =>
        t.subtemas.flatMap((s) =>
          s.archivos.filter(
            (a) => a.tipo === "tarjetas" && a.mazoId === publicDeckId,
          ),
        ),
      ),
    );
    expect(allFlashcardNodes.map((n) => n.apartadoNumero)).toEqual([
      1,
      2,
      null,
    ]);
    expect(allFlashcardNodes[0]?.tituloVisible).toContain("Apartado 1.");
    expect(allFlashcardNodes[1]?.tituloVisible).toContain("Apartado 2.");
    expect(allFlashcardNodes[2]?.tituloVisible).toBe(
      "Tarjetas - Tema Completo",
    );

    // 2. Teacher can practice a concrete apartado (even on blocked decks too!)
    const teacherSession = await startFlashcardSession(conn.db, teacher, {
      mazoId: publicDeckId,
      apartadoNumero: 2,
    });
    expect(teacherSession).not.toBeNull();
    expect(teacherSession?.totalTarjetasIniciales).toBe(1);

    const afterAnswer = await recordFlashcardAnswer(conn.db, teacher, {
      sesionId: teacherSession!.id,
      tarjetaId: card4Id,
      acertada: true,
      pistaUsada: true,
    });
    expect(afterAnswer?.estado).toBe("completada_100");

    // 3. Teacher's own history shows the session, while student analytics exclude it
    const teacherDeckDetail = await getFlashcardDeckDetail(
      conn.db,
      teacher,
      publicDeckId,
    );
    expect(
      teacherDeckDetail?.historialSesiones.some(
        (h) => h.sesionId === teacherSession!.id,
      ),
    ).toBe(true);

    const overview = await getTeacherFlashcardsOverview(conn.db, teacher);
    expect(
      overview.sesiones.some((s) => s.sesionId === teacherSession!.id),
    ).toBe(false);
    expect(
      overview.mazos.find((m) => m.id === publicDeckId)?.apartados.length,
    ).toBe(2);

    const deckAnalytics = await getTeacherFlashcardDeckAnalytics(
      conn.db,
      teacher,
      publicDeckId,
    );
    expect(
      deckAnalytics?.sesiones.some((s) => s.sesionId === teacherSession!.id),
    ).toBe(false);
  });
});
