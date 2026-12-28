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
import { bloques, estadoVisibilidadEnum, subtemas, temas } from "./curriculum";
import { perfiles } from "./identity";

export const estadoSesionTarjetasEnum = pgEnum("estado_sesion_tarjetas", [
  "en_progreso",
  "completada_100",
  "finalizada_con_fallos",
]);

export const mazosTarjetas = pgTable(
  "mazos_tarjetas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    temaId: uuid("tema_id")
      .notNull()
      .references(() => temas.id, { onDelete: "cascade" }),
    subtemaId: uuid("subtema_id").references(() => subtemas.id, {
      onDelete: "set null",
    }),
    bloqueId: uuid("bloque_id").references(() => bloques.id, {
      onDelete: "set null",
    }),
    slug: text("slug").notNull(),
    tituloVisible: text("titulo_visible").notNull(),
    estadoVisibilidad: estadoVisibilidadEnum("estado_visibilidad")
      .notNull()
      .default("bloqueado"),
    fechaPublicacion: timestamp("fecha_publicacion", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("mazos_tarjetas_slug_unique_idx").on(table.slug),
    uniqueIndex("mazos_tarjetas_tema_unique_idx").on(table.temaId),
    index("mazos_tarjetas_subtema_idx").on(table.subtemaId),
    index("mazos_tarjetas_bloque_idx").on(table.bloqueId),
    index("mazos_tarjetas_visibilidad_fecha_idx").on(
      table.estadoVisibilidad,
      table.fechaPublicacion,
    ),
  ],
);

export const tarjetasDinamicas = pgTable(
  "tarjetas_dinamicas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    mazoId: uuid("mazo_id")
      .notNull()
      .references(() => mazosTarjetas.id, { onDelete: "cascade" }),
    orden: integer("orden").notNull(),
    apartadoNumero: integer("apartado_numero").notNull(),
    apartadoTitulo: text("apartado_titulo").notNull(),
    subapartadoRuta: text("subapartado_ruta"),
    pregunta: text("pregunta").notNull(),
    respuesta: text("respuesta").notNull(),
    pista: text("pista").notNull(),
    creadoEn: timestamp("creado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("tarjetas_dinamicas_mazo_orden_unique_idx").on(
      table.mazoId,
      table.orden,
    ),
    index("tarjetas_dinamicas_mazo_apartado_idx").on(
      table.mazoId,
      table.apartadoNumero,
    ),
  ],
);

export const sesionesTarjetas = pgTable(
  "sesiones_tarjetas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    perfilId: uuid("perfil_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    mazoId: uuid("mazo_id")
      .notNull()
      .references(() => mazosTarjetas.id, { onDelete: "cascade" }),
    apartadoNumero: integer("apartado_numero"),
    apartadoTitulo: text("apartado_titulo"),
    ordenAleatorio: boolean("orden_aleatorio").notNull().default(false),
    estado: estadoSesionTarjetasEnum("estado").notNull().default("en_progreso"),
    totalTarjetasIniciales: integer("total_tarjetas_iniciales").notNull(),
    rondaActual: integer("ronda_actual").notNull().default(1),
    totalRondas: integer("total_rondas").notNull().default(1),
    tarjetasPendientesAlCerrar: integer("tarjetas_pendientes_al_cerrar")
      .notNull()
      .default(0),
    inicioEn: timestamp("inicio_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finEn: timestamp("fin_en", { withTimezone: true }),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("sesiones_tarjetas_perfil_inicio_idx").on(
      table.perfilId,
      table.inicioEn,
    ),
    index("sesiones_tarjetas_mazo_inicio_idx").on(table.mazoId, table.inicioEn),
    index("sesiones_tarjetas_estado_idx").on(table.estado),
  ],
);

export const rondasTarjetas = pgTable(
  "rondas_tarjetas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sesionId: uuid("sesion_id")
      .notNull()
      .references(() => sesionesTarjetas.id, { onDelete: "cascade" }),
    numeroRonda: integer("numero_ronda").notNull(),
    tarjetasIdsOrden: text("tarjetas_ids_orden").notNull(),
    totalTarjetas: integer("total_tarjetas").notNull(),
    aciertos: integer("aciertos").notNull().default(0),
    fallos: integer("fallos").notNull().default(0),
    pistasUsadas: integer("pistas_usadas").notNull().default(0),
    completada: boolean("completada").notNull().default(false),
    inicioEn: timestamp("inicio_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finEn: timestamp("fin_en", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("rondas_tarjetas_sesion_numero_unique_idx").on(
      table.sesionId,
      table.numeroRonda,
    ),
  ],
);

export const respuestasTarjetas = pgTable(
  "respuestas_tarjetas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sesionId: uuid("sesion_id")
      .notNull()
      .references(() => sesionesTarjetas.id, { onDelete: "cascade" }),
    rondaId: uuid("ronda_id")
      .notNull()
      .references(() => rondasTarjetas.id, { onDelete: "cascade" }),
    tarjetaId: uuid("tarjeta_id")
      .notNull()
      .references(() => tarjetasDinamicas.id, { onDelete: "cascade" }),
    numeroRonda: integer("numero_ronda").notNull(),
    acertada: boolean("acertada").notNull(),
    pistaUsada: boolean("pista_usada").notNull().default(false),
    respondidoEn: timestamp("respondido_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("respuestas_tarjetas_ronda_tarjeta_unique_idx").on(
      table.rondaId,
      table.tarjetaId,
    ),
    index("respuestas_tarjetas_sesion_ronda_idx").on(
      table.sesionId,
      table.numeroRonda,
    ),
    index("respuestas_tarjetas_tarjeta_idx").on(table.tarjetaId),
    index("respuestas_tarjetas_fallos_idx")
      .on(table.tarjetaId)
      .where(sql`${table.acertada} = false`),
    index("respuestas_tarjetas_pistas_idx")
      .on(table.tarjetaId)
      .where(sql`${table.pistaUsada} = true`),
  ],
);
