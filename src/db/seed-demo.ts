import { fileURLToPath } from "node:url";
import { and, eq } from "drizzle-orm";
import { createDb } from "./client";
import { runMigrations } from "./migrate";
import {
  autorizacionesAcceso,
  bloques,
  consentimientosPrivacidad,
  evaluaciones,
  flashcards,
  materiales,
  mensajesTutoria,
  opcionesRespuesta,
  perfiles,
  preguntas,
  sesionesEstudio,
  solicitudesCopiaPdf,
  subtemas,
  temas,
} from "./schema";

const DEFAULT_DEV_DATABASE_URL =
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_dev";

export interface SeedDemoSummary {
  perfiles: number;
  bloques: number;
  materiales: number;
  evaluaciones: number;
  flashcards: number;
}

/**
 * Idempotently populates a development or portfolio database with synthetic data.
 * Contains zero copyrighted academy content or real student personal information.
 */
export async function seedDemo(
  databaseUrl: string = process.env.DATABASE_URL ?? DEFAULT_DEV_DATABASE_URL,
): Promise<SeedDemoSummary> {
  await runMigrations(databaseUrl);
  const { pool, db } = createDb(databaseUrl);

  try {
    // 1. Users & Whitelist
    const demoUsers = [
      {
        email: "profesor.demo@iudex.local",
        nombre: "Dr. Carlos Mendoza (Demo)",
        dni: "00000000T",
        rol: "profesor" as const,
        activo: true,
        politicaAceptada: true,
        politicaVersionAceptada: "2026-01",
        whitelistEstado: "activo" as const,
      },
      {
        email: "ana.demo@iudex.local",
        nombre: "Ana García (Demo)",
        dni: "11111111A",
        rol: "alumno" as const,
        activo: true,
        politicaAceptada: true,
        politicaVersionAceptada: "2026-01",
        whitelistEstado: "activo" as const,
      },
      {
        email: "javier.demo@iudex.local",
        nombre: "Javier López (Demo)",
        dni: "22222222B",
        rol: "alumno" as const,
        activo: true,
        politicaAceptada: true,
        politicaVersionAceptada: "2026-01",
        whitelistEstado: "activo" as const,
      },
      {
        email: "nuevo.demo@iudex.local",
        nombre: "Lucía Martín (Sin RGPD)",
        dni: "33333333C",
        rol: "alumno" as const,
        activo: true,
        politicaAceptada: false,
        politicaVersionAceptada: null,
        whitelistEstado: "invitado" as const,
      },
      {
        email: "revocado.demo@iudex.local",
        nombre: "Usuario Revocado (Demo)",
        dni: "44444444D",
        rol: "alumno" as const,
        activo: false,
        politicaAceptada: false,
        politicaVersionAceptada: null,
        whitelistEstado: "revocado" as const,
      },
    ];

    const profileIds = new Map<string, string>();

    for (const user of demoUsers) {
      await db
        .insert(perfiles)
        .values({
          email: user.email,
          nombre: user.nombre,
          dni: user.dni,
          rol: user.rol,
          activo: user.activo,
          politicaAceptada: user.politicaAceptada,
          politicaVersionAceptada: user.politicaVersionAceptada,
        })
        .onConflictDoNothing({ target: perfiles.email });

      const [existing] = await db
        .select()
        .from(perfiles)
        .where(eq(perfiles.email, user.email))
        .limit(1);

      const perfilId = existing!.id;
      profileIds.set(user.email, perfilId);

      await db
        .insert(autorizacionesAcceso)
        .values({
          email: user.email,
          rolAsignado: user.rol,
          estado: user.whitelistEstado,
          perfilId,
          creadoPor: profileIds.get("profesor.demo@iudex.local"),
        })
        .onConflictDoNothing({ target: autorizacionesAcceso.email });

      if (user.politicaAceptada) {
        await db
          .insert(consentimientosPrivacidad)
          .values({
            perfilId,
            versionPolitica: "2026-01",
            finalidad: "analitica_pedagogica_y_seguridad",
            huellaEvidencia: `sha256:demo-consent-${user.email}`,
          })
          .onConflictDoNothing({
            target: [
              consentimientosPrivacidad.perfilId,
              consentimientosPrivacidad.versionPolitica,
            ],
          });
      }
    }

    const teacherId = profileIds.get("profesor.demo@iudex.local")!;
    const anaId = profileIds.get("ana.demo@iudex.local")!;

    // 2. Curricular Blocks, Topics, Subtopics & Materials
    const bloquesData = [
      {
        slug: "organizacion-judicial",
        tituloVisible: "Organización Judicial",
        descripcion: "Constitución Española, Poder Judicial y Administración de Justicia.",
        orden: 1,
      },
      {
        slug: "procedimiento-judicial",
        tituloVisible: "Procedimiento Judicial",
        descripcion: "Procesos declarativos, ejecución y jurisdicción penal/social.",
        orden: 2,
      },
      {
        slug: "casos-practicos",
        tituloVisible: "Casos Prácticos",
        descripcion: "Supuestos prácticos reales de Auxilio Judicial y Tramitación Procesal.",
        orden: 3,
      },
    ];

    const bloqueIds = new Map<string, string>();
    for (const b of bloquesData) {
      await db.insert(bloques).values(b).onConflictDoNothing({ target: bloques.slug });
      const [row] = await db.select().from(bloques).where(eq(bloques.slug, b.slug)).limit(1);
      bloqueIds.set(b.slug, row!.id);
    }

    const orgId = bloqueIds.get("organizacion-judicial")!;
    const procId = bloqueIds.get("procedimiento-judicial")!;
    const casosId = bloqueIds.get("casos-practicos")!;

    await db
      .insert(temas)
      .values([
        {
          bloqueId: orgId,
          slug: "tema-01",
          numeroTema: 1,
          tituloVisible: "Tema 1. La Constitución Española de 1978",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
        {
          bloqueId: orgId,
          slug: "tema-02",
          numeroTema: 2,
          tituloVisible: "Tema 2. El Poder Judicial (Próxima publicación)",
          orden: 2,
          estadoVisibilidad: "programado",
        },
        {
          bloqueId: procId,
          slug: "tema-16",
          numeroTema: 16,
          tituloVisible: "Tema 16. Procesos Declarativos en la LEC",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
      ])
      .onConflictDoNothing({ target: [temas.bloqueId, temas.slug] });

    const [tema1] = await db
      .select()
      .from(temas)
      .where(and(eq(temas.bloqueId, orgId), eq(temas.slug, "tema-01")))
      .limit(1);
    const [tema2] = await db
      .select()
      .from(temas)
      .where(and(eq(temas.bloqueId, orgId), eq(temas.slug, "tema-02")))
      .limit(1);

    await db
      .insert(subtemas)
      .values([
        {
          temaId: tema1!.id,
          slug: "apartado-01",
          tituloVisible: "Apartado 1. Principios Generales y Derechos Fundamentales",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
        {
          temaId: tema2!.id,
          slug: "apartado-01",
          tituloVisible: "Apartado 1. El Consejo General del Poder Judicial",
          orden: 1,
          estadoVisibilidad: "programado",
        },
      ])
      .onConflictDoNothing({ target: [subtemas.temaId, subtemas.slug] });

    const [subtema1] = await db
      .select()
      .from(subtemas)
      .where(and(eq(subtemas.temaId, tema1!.id), eq(subtemas.slug, "apartado-01")))
      .limit(1);
    const [subtema2] = await db
      .select()
      .from(subtemas)
      .where(and(eq(subtemas.temaId, tema2!.id), eq(subtemas.slug, "apartado-01")))
      .limit(1);

    const publishedDate = new Date("2026-01-10T08:00:00+01:00");
    const futureDate = new Date("2099-01-10T08:00:00+01:00");

    await db
      .insert(materiales)
      .values([
        {
          subtemaId: subtema1!.id,
          tipo: "pdf",
          claveAlmacenamiento: "demo/org-judicial/tema-01/apartado-01.pdf",
          tituloVisible: "Tema 1 - Apartado 1. La Constitución Española (Demo)",
          nombreDescarga: "Tema 1 - Apartado 1. La Constitucion Espanola (Demo).pdf",
          estadoVisibilidad: "publicado",
          fechaPublicacion: publishedDate,
        },
        {
          subtemaId: subtema1!.id,
          tipo: "video_hls",
          claveAlmacenamiento: "demo/org-judicial/tema-01/video-01/index.m3u8",
          tituloVisible: "Vídeo 1 - Explicación Título Preliminar (Demo)",
          nombreDescarga: "video-01.m3u8",
          duracionSegundos: 640,
          estadoVisibilidad: "publicado",
          fechaPublicacion: publishedDate,
        },
        {
          subtemaId: subtema2!.id,
          tipo: "pdf",
          claveAlmacenamiento: "demo/org-judicial/tema-02/apartado-01.pdf",
          tituloVisible: "Tema 2 - Apartado 1. El CGPJ (Bloqueado por calendario)",
          nombreDescarga: "Tema 2 - Apartado 1. El CGPJ (Demo).pdf",
          estadoVisibilidad: "publicado",
          fechaPublicacion: futureDate,
        },
      ])
      .onConflictDoNothing({ target: materiales.claveAlmacenamiento });

    const [demoPdf] = await db
      .select()
      .from(materiales)
      .where(eq(materiales.claveAlmacenamiento, "demo/org-judicial/tema-01/apartado-01.pdf"))
      .limit(1);

    // 3. Theoretical Test + Caso Práctico (shared legal scenario)
    await db
      .insert(evaluaciones)
      .values([
        {
          subtemaId: subtema1!.id,
          bloqueId: orgId,
          slug: "test-demo-tema-01",
          tipo: "test_apartado",
          tituloVisible: "Test 1 - Apartado 1. Constitución Española (Demo)",
          instrucciones: "Selecciona la única respuesta correcta. Cada error penaliza según bases.",
          estadoVisibilidad: "publicado",
          fechaPublicacion: publishedDate,
        },
        {
          bloqueId: casosId,
          slug: "caso-practico-demo-01",
          tipo: "caso_practico",
          tituloVisible: "Caso Práctico Demo 1 — Demanda de Juicio Verbal",
          enunciadoCompartido:
            "Supuesto práctico sintético: El 15 de marzo se presenta demanda de juicio verbal reclamando 3.200 € por impago de un contrato de servicios ante el Juzgado de Primera Instancia del domicilio del demandado.",
          estadoVisibilidad: "publicado",
          fechaPublicacion: publishedDate,
        },
      ])
      .onConflictDoNothing({ target: evaluaciones.slug });

    const [testEval] = await db
      .select()
      .from(evaluaciones)
      .where(eq(evaluaciones.slug, "test-demo-tema-01"))
      .limit(1);
    const [casoEval] = await db
      .select()
      .from(evaluaciones)
      .where(eq(evaluaciones.slug, "caso-practico-demo-01"))
      .limit(1);

    const seedQuestions = [
      {
        evaluacionId: testEval!.id,
        orden: 1,
        enunciado: "¿En qué fecha entró en vigor la Constitución Española de 1978?",
        referenciaLegal: "Disposición Final CE",
        explicacion: "Entró en vigor el mismo día de su publicación en el BOE: 29 de diciembre de 1978.",
        opciones: [
          { orden: 1, texto: "6 de diciembre de 1978", esCorrecta: false },
          { orden: 2, texto: "27 de diciembre de 1978", esCorrecta: false },
          { orden: 3, texto: "29 de diciembre de 1978", esCorrecta: true },
          { orden: 4, texto: "1 de enero de 1979", esCorrecta: false },
        ],
      },
      {
        evaluacionId: casoEval!.id,
        orden: 1,
        enunciado: "En el supuesto planteado (cuantía 3.200 €), ¿es preceptiva la intervención de abogado y procurador?",
        referenciaLegal: "Arts. 23.2.1º y 31.2.1º LEC",
        explicacion: "Al superar los 2.000 euros por razón de la cuantía, es preceptiva la intervención de ambos profesionales.",
        opciones: [
          { orden: 1, texto: "Sí, es preceptiva la intervención de abogado y procurador.", esCorrecta: true },
          { orden: 2, texto: "No, en ningún juicio verbal es preceptiva.", esCorrecta: false },
          { orden: 3, texto: "Solo es preceptivo abogado, pero no procurador.", esCorrecta: false },
          { orden: 4, texto: "Solo a partir de 6.000 euros.", esCorrecta: false },
        ],
      },
    ];

    for (const q of seedQuestions) {
      await db
        .insert(preguntas)
        .values({
          evaluacionId: q.evaluacionId,
          orden: q.orden,
          enunciado: q.enunciado,
          referenciaLegal: q.referenciaLegal,
          explicacion: q.explicacion,
        })
        .onConflictDoNothing({ target: [preguntas.evaluacionId, preguntas.orden] });

      const [preguntaRow] = await db
        .select()
        .from(preguntas)
        .where(and(eq(preguntas.evaluacionId, q.evaluacionId), eq(preguntas.orden, q.orden)))
        .limit(1);

      for (const opt of q.opciones) {
        await db
          .insert(opcionesRespuesta)
          .values({
            preguntaId: preguntaRow!.id,
            orden: opt.orden,
            texto: opt.texto,
            esCorrecta: opt.esCorrecta,
          })
          .onConflictDoNothing({
            target: [opcionesRespuesta.preguntaId, opcionesRespuesta.orden],
          });
      }
    }

    // 4. Flashcards
    await db
      .insert(flashcards)
      .values([
        {
          subtemaId: subtema1!.id,
          orden: 1,
          anverso: "Valores superiores del ordenamiento jurídico (Art. 1.1 CE)",
          reverso: "Libertad, justicia, igualdad y pluralismo político.",
          referenciaLegal: "Art. 1.1 CE",
          estadoVisibilidad: "publicado",
          fechaPublicacion: publishedDate,
        },
        {
          subtemaId: subtema1!.id,
          orden: 2,
          anverso: "Forma política del Estado español (Art. 1.3 CE)",
          reverso: "Monarquía parlamentaria.",
          referenciaLegal: "Art. 1.3 CE",
          estadoVisibilidad: "publicado",
          fechaPublicacion: publishedDate,
        },
      ])
      .onConflictDoNothing({ target: [flashcards.subtemaId, flashcards.orden] });

    // 5. Historical study session, PDF request & tutoring message (idempotent)
    await db
      .insert(sesionesEstudio)
      .values({
        perfilId: anaId,
        tokenHash: "demo-session-ana-completed-01",
        estado: "cerrada",
        inicioEn: new Date("2026-02-01T17:00:00+01:00"),
        ultimoLatidoEn: new Date("2026-02-01T18:30:00+01:00"),
        finEfectivoEn: new Date("2026-02-01T18:30:00+01:00"),
        ipHash: "demo-ip-hash",
        uaHash: "demo-ua-hash",
      })
      .onConflictDoNothing({ target: sesionesEstudio.tokenHash });

    const existingPdfReq = await db
      .select()
      .from(solicitudesCopiaPdf)
      .where(
        and(
          eq(solicitudesCopiaPdf.alumnoId, anaId),
          eq(solicitudesCopiaPdf.materialId, demoPdf!.id),
        ),
      )
      .limit(1);

    if (existingPdfReq.length === 0) {
      await db.insert(solicitudesCopiaPdf).values({
        alumnoId: anaId,
        materialId: demoPdf!.id,
        estado: "pendiente",
      });
    }

    const existingMessages = await db
      .select()
      .from(mensajesTutoria)
      .where(eq(mensajesTutoria.alumnoId, anaId))
      .limit(1);

    if (existingMessages.length === 0) {
      await db.insert(mensajesTutoria).values([
        {
          alumnoId: anaId,
          emisorId: anaId,
          receptorId: teacherId,
          cuerpo: "Hola profesor, ¿entra la Disposición Final en el primer simulacro?",
        },
        {
          alumnoId: anaId,
          emisorId: teacherId,
          receptorId: anaId,
          cuerpo: "Sí, Ana. Recuerda bien la diferencia entre sanción (27 dic) y entrada en vigor (29 dic).",
        },
      ]);
    }

    const [allPerfiles, allBloques, allMateriales, allEvaluaciones, allFlashcards] =
      await Promise.all([
        db.select().from(perfiles),
        db.select().from(bloques),
        db.select().from(materiales),
        db.select().from(evaluaciones),
        db.select().from(flashcards),
      ]);

    return {
      perfiles: allPerfiles.length,
      bloques: allBloques.length,
      materiales: allMateriales.length,
      evaluaciones: allEvaluaciones.length,
      flashcards: allFlashcards.length,
    };
  } finally {
    await pool.end();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  seedDemo()
    .then((summary) => {
      console.log("[seed:demo] Synthetic dataset ready:", summary);
    })
    .catch((error: unknown) => {
      console.error("[seed:demo] Failed:", error);
      process.exitCode = 1;
    });
}
