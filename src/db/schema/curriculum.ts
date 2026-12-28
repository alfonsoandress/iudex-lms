import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { perfiles } from "./identity";

export const tipoMaterialEnum = pgEnum("tipo_material", [
  "pdf",
  "video_hls",
  "esquema",
  "presentacion",
  "preguntas_respuestas",
]);

export const estadoVisibilidadEnum = pgEnum("estado_visibilidad", [
  "borrador",
  "programado",
  "publicado",
  "bloqueado",
]);

export const bloques = pgTable(
  "bloques",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(),
    tituloVisible: text("titulo_visible").notNull(),
    descripcion: text("descripcion"),
    orden: integer("orden").notNull(),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("bloques_slug_unique_idx").on(table.slug),
    uniqueIndex("bloques_orden_unique_idx").on(table.orden),
  ],
);

export const temas = pgTable(
  "temas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bloqueId: uuid("bloque_id")
      .notNull()
      .references(() => bloques.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    numeroTema: integer("numero_tema"),
    tituloVisible: text("titulo_visible").notNull(),
    orden: integer("orden").notNull(),
    estadoVisibilidad: estadoVisibilidadEnum("estado_visibilidad")
      .notNull()
      .default("borrador"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("temas_bloque_slug_unique_idx").on(table.bloqueId, table.slug),
    uniqueIndex("temas_bloque_orden_unique_idx").on(table.bloqueId, table.orden),
  ],
);

export const subtemas = pgTable(
  "subtemas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    temaId: uuid("tema_id")
      .notNull()
      .references(() => temas.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    tituloVisible: text("titulo_visible").notNull(),
    orden: integer("orden").notNull(),
    estadoVisibilidad: estadoVisibilidadEnum("estado_visibilidad")
      .notNull()
      .default("borrador"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("subtemas_tema_slug_unique_idx").on(table.temaId, table.slug),
    uniqueIndex("subtemas_tema_orden_unique_idx").on(table.temaId, table.orden),
  ],
);

export const materiales = pgTable(
  "materiales",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subtemaId: uuid("subtema_id")
      .notNull()
      .references(() => subtemas.id, { onDelete: "cascade" }),
    tipo: tipoMaterialEnum("tipo").notNull(),
    // Single canonical path under /data/media (no duplicated shared/ folder on server).
    claveAlmacenamiento: text("clave_almacenamiento").notNull(),
    tituloVisible: text("titulo_visible").notNull(),
    nombreDescarga: text("nombre_descarga").notNull(),
    checksumSha256: text("checksum_sha256"),
    duracionSegundos: integer("duracion_segundos"),
    tamanoBytes: integer("tamano_bytes"),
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
    uniqueIndex("materiales_clave_almacenamiento_unique_idx").on(
      table.claveAlmacenamiento,
    ),
    index("materiales_subtema_tipo_idx").on(table.subtemaId, table.tipo),
    index("materiales_visibilidad_fecha_idx").on(
      table.estadoVisibilidad,
      table.fechaPublicacion,
    ),
  ],
);

export const matriculasBloques = pgTable(
  "matriculas_bloques",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    perfilId: uuid("perfil_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    bloqueId: uuid("bloque_id")
      .notNull()
      .references(() => bloques.id, { onDelete: "cascade" }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("matriculas_bloques_perfil_bloque_unique_idx").on(
      table.perfilId,
      table.bloqueId,
    ),
    index("matriculas_bloques_perfil_idx").on(table.perfilId),
  ],
);
