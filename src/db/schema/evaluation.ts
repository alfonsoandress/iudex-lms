import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { bloques, estadoVisibilidadEnum, subtemas } from "./curriculum";
import { perfiles } from "./identity";

export const tipoEvaluacionEnum = pgEnum("tipo_evaluacion", [
  "test_apartado",
  "test_tema",
  "test_repaso",
  "test_general",
  "caso_practico",
]);

export const estadoSesionEvaluacionEnum = pgEnum("estado_sesion_evaluacion", [
  "en_curso",
  "completada",
  "congelada",
]);

export const evaluaciones = pgTable(
  "evaluaciones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subtemaId: uuid("subtema_id").references(() => subtemas.id, {
      onDelete: "set null",
    }),
    bloqueId: uuid("bloque_id").references(() => bloques.id, {
      onDelete: "set null",
    }),
    slug: text("slug").notNull(),
    tipo: tipoEvaluacionEnum("tipo").notNull(),
    tituloVisible: text("titulo_visible").notNull(),
    instrucciones: text("instrucciones"),
    // Shared legal scenario displayed alongside all questions for Casos Practicos.
    enunciadoCompartido: text("enunciado_compartido"),
    estadoVisibilidad: estadoVisibilidadEnum("estado_visibilidad")
      .notNull()
      .default("borrador"),
    fechaPublicacion: timestamp("fecha_publicacion", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("evaluaciones_slug_unique_idx").on(table.slug),
    index("evaluaciones_visibilidad_fecha_idx").on(
      table.estadoVisibilidad,
      table.fechaPublicacion,
    ),
    index("evaluaciones_subtema_idx").on(table.subtemaId),
    index("evaluaciones_bloque_tipo_idx").on(table.bloqueId, table.tipo),
  ],
);

export const preguntas = pgTable(
  "preguntas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    evaluacionId: uuid("evaluacion_id")
      .notNull()
      .references(() => evaluaciones.id, { onDelete: "cascade" }),
    orden: integer("orden").notNull(),
    enunciado: text("enunciado").notNull(),
    explicacion: text("explicacion"),
    referenciaLegal: text("referencia_legal"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("preguntas_evaluacion_orden_unique_idx").on(
      table.evaluacionId,
      table.orden,
    ),
  ],
);

export const opcionesRespuesta = pgTable(
  "opciones_respuesta",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    preguntaId: uuid("pregunta_id")
      .notNull()
      .references(() => preguntas.id, { onDelete: "cascade" }),
    orden: integer("orden").notNull(),
    texto: text("texto").notNull(),
    esCorrecta: boolean("es_correcta").notNull().default(false),
  },
  (table) => [
    uniqueIndex("opciones_pregunta_orden_unique_idx").on(
      table.preguntaId,
      table.orden,
    ),
    // Guarantees at most one correct option per question at the database level.
    uniqueIndex("opciones_unica_correcta_idx")
      .on(table.preguntaId)
      .where(sql`${table.esCorrecta} = true`),
  ],
);

export const sesionesEvaluacion = pgTable(
  "sesiones_evaluacion",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    perfilId: uuid("perfil_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    evaluacionId: uuid("evaluacion_id")
      .notNull()
      .references(() => evaluaciones.id, { onDelete: "cascade" }),
    estado: estadoSesionEvaluacionEnum("estado").notNull().default("en_curso"),
    aciertos: integer("aciertos").notNull().default(0),
    fallos: integer("fallos").notNull().default(0),
    blancas: integer("blancas").notNull().default(0),
    ipHashInicio: text("ip_hash_inicio").notNull(),
    uaHashInicio: text("ua_hash_inicio").notNull(),
    motivoCongelacion: text("motivo_congelacion"),
    inicioEn: timestamp("inicio_en", { withTimezone: true }).notNull().defaultNow(),
    finEn: timestamp("fin_en", { withTimezone: true }),
  },
  (table) => [
    index("sesiones_eval_perfil_inicio_idx").on(table.perfilId, table.inicioEn),
    index("sesiones_eval_evaluacion_idx").on(table.evaluacionId),
  ],
);

export const respuestasEvaluacion = pgTable(
  "respuestas_evaluacion",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sesionId: uuid("sesion_id")
      .notNull()
      .references(() => sesionesEvaluacion.id, { onDelete: "cascade" }),
    preguntaId: uuid("pregunta_id")
      .notNull()
      .references(() => preguntas.id, { onDelete: "cascade" }),
    opcionId: uuid("opcion_id").references(() => opcionesRespuesta.id, {
      onDelete: "set null",
    }),
    esCorrecta: boolean("es_correcta").notNull(),
    respondidoEn: timestamp("respondido_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // Idempotency: a question can only be answered once per evaluation session.
    uniqueIndex("respuestas_eval_sesion_pregunta_unique_idx").on(
      table.sesionId,
      table.preguntaId,
    ),
    index("respuestas_eval_fallos_idx")
      .on(table.preguntaId)
      .where(sql`${table.esCorrecta} = false`),
  ],
);

export const flashcards = pgTable(
  "flashcards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subtemaId: uuid("subtema_id")
      .notNull()
      .references(() => subtemas.id, { onDelete: "cascade" }),
    orden: integer("orden").notNull(),
    anverso: text("anverso").notNull(),
    reverso: text("reverso").notNull(),
    referenciaLegal: text("referencia_legal"),
    estadoVisibilidad: estadoVisibilidadEnum("estado_visibilidad")
      .notNull()
      .default("borrador"),
    fechaPublicacion: timestamp("fecha_publicacion", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("flashcards_subtema_orden_unique_idx").on(
      table.subtemaId,
      table.orden,
    ),
    index("flashcards_visibilidad_fecha_idx").on(
      table.estadoVisibilidad,
      table.fechaPublicacion,
    ),
  ],
);

export const sesionesFlashcards = pgTable(
  "sesiones_flashcards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    perfilId: uuid("perfil_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    subtemaId: uuid("subtema_id")
      .notNull()
      .references(() => subtemas.id, { onDelete: "cascade" }),
    estado: estadoSesionEvaluacionEnum("estado").notNull().default("en_curso"),
    aciertos: integer("aciertos").notNull().default(0),
    fallos: integer("fallos").notNull().default(0),
    inicioEn: timestamp("inicio_en", { withTimezone: true }).notNull().defaultNow(),
    finEn: timestamp("fin_en", { withTimezone: true }),
  },
  (table) => [
    index("sesiones_fc_perfil_inicio_idx").on(table.perfilId, table.inicioEn),
  ],
);

export const respuestasFlashcards = pgTable(
  "respuestas_flashcards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sesionId: uuid("sesion_id")
      .notNull()
      .references(() => sesionesFlashcards.id, { onDelete: "cascade" }),
    flashcardId: uuid("flashcard_id")
      .notNull()
      .references(() => flashcards.id, { onDelete: "cascade" }),
    acertada: boolean("acertada").notNull(),
    respondidoEn: timestamp("respondido_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("respuestas_fc_sesion_tarjeta_unique_idx").on(
      table.sesionId,
      table.flashcardId,
    ),
  ],
);
