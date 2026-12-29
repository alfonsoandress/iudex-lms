import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const rolUsuarioEnum = pgEnum("rol_usuario", ["alumno", "profesor"]);

export const cuerpoOposicionEnum = pgEnum("cuerpo_oposicion", [
  "auxilio_judicial",
  "tramitacion_procesal",
]);

export const estadoAutorizacionEnum = pgEnum("estado_autorizacion", [
  "invitado",
  "activo",
  "revocado",
]);

export const estadoSesionEnum = pgEnum("estado_sesion", [
  "activa",
  "cerrada",
  "sustituida",
  "inactiva",
]);

export const perfiles = pgTable(
  "perfiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    nombre: text("nombre").notNull(),
    dni: text("dni"),
    rol: rolUsuarioEnum("rol").notNull().default("alumno"),
    activo: boolean("activo").notNull().default(true),
    politicaAceptada: boolean("politica_aceptada").notNull().default(false),
    politicaVersionAceptada: text("politica_version_aceptada"),
    accesoCursosRestringido: boolean("acceso_cursos_restringido")
      .notNull()
      .default(false),
    cuerpoOposicion: cuerpoOposicionEnum("cuerpo_oposicion")
      .notNull()
      .default("auxilio_judicial"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("perfiles_email_unique_idx").on(table.email),
    uniqueIndex("perfiles_dni_unique_idx")
      .on(table.dni)
      .where(sql`${table.dni} IS NOT NULL`),
  ],
);

export const autorizacionesAcceso = pgTable(
  "autorizaciones_acceso",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    rolAsignado: rolUsuarioEnum("rol_asignado").notNull().default("alumno"),
    estado: estadoAutorizacionEnum("estado").notNull().default("invitado"),
    perfilId: uuid("perfil_id").references(() => perfiles.id, {
      onDelete: "set null",
    }),
    creadoPor: uuid("creado_por").references(() => perfiles.id, {
      onDelete: "set null",
    }),
    revocadoEn: timestamp("revocado_en", { withTimezone: true }),
    motivoRevocacion: text("motivo_revocacion"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("autorizaciones_acceso_email_unique_idx").on(table.email),
    uniqueIndex("autorizaciones_acceso_perfil_unique_idx")
      .on(table.perfilId)
      .where(sql`${table.perfilId} IS NOT NULL`),
    index("autorizaciones_acceso_estado_idx").on(table.estado),
  ],
);

export const consentimientosPrivacidad = pgTable(
  "consentimientos_privacidad",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    perfilId: uuid("perfil_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    versionPolitica: text("version_politica").notNull(),
    finalidad: text("finalidad").notNull(),
    huellaEvidencia: text("huella_evidencia").notNull(),
    aceptadoEn: timestamp("aceptado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("consentimientos_perfil_version_unique_idx").on(
      table.perfilId,
      table.versionPolitica,
    ),
  ],
);

export const sesionesEstudio = pgTable(
  "sesiones_estudio",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    perfilId: uuid("perfil_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    estado: estadoSesionEnum("estado").notNull().default("activa"),
    inicioEn: timestamp("inicio_en", { withTimezone: true }).notNull().defaultNow(),
    ultimoLatidoEn: timestamp("ultimo_latido_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finEfectivoEn: timestamp("fin_efectivo_en", { withTimezone: true }),
    ipHash: text("ip_hash").notNull(),
    uaHash: text("ua_hash").notNull(),
    dispositivoHash: text("dispositivo_hash"),
  },
  (table) => [
    uniqueIndex("sesiones_estudio_token_hash_unique_idx").on(table.tokenHash),
    // Enforces single active study session per user directly in PostgreSQL.
    uniqueIndex("sesiones_estudio_unica_activa_idx")
      .on(table.perfilId)
      .where(sql`${table.estado} = 'activa'`),
    index("sesiones_estudio_latido_activas_idx")
      .on(table.ultimoLatidoEn)
      .where(sql`${table.estado} = 'activa'`),
    index("sesiones_estudio_perfil_inicio_idx").on(table.perfilId, table.inicioEn),
  ],
);

export const eventosAuditoria = pgTable(
  "eventos_auditoria",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    perfilId: uuid("perfil_id").references(() => perfiles.id, {
      onDelete: "set null",
    }),
    tipoEvento: text("tipo_evento").notNull(),
    recurso: text("recurso"),
    ipHash: text("ip_hash"),
    uaHash: text("ua_hash"),
    metadatos: jsonb("metadatos").$type<Record<string, unknown>>(),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("eventos_auditoria_perfil_fecha_idx").on(table.perfilId, table.creadoEn),
    index("eventos_auditoria_tipo_fecha_idx").on(table.tipoEvento, table.creadoEn),
  ],
);
