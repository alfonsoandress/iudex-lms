import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { materiales } from "./curriculum";
import { perfiles } from "./identity";

export const estadoSolicitudPdfEnum = pgEnum("estado_solicitud_pdf", [
  "pendiente",
  "aprobada",
  "generando",
  "lista",
  "descargada",
  "rechazada",
  "expirada",
]);

export const estadoNotificacionEnum = pgEnum("estado_notificacion", [
  "pendiente",
  "enviada",
  "fallida",
  "descartada",
]);

export const canalNotificacionEnum = pgEnum("canal_notificacion", [
  "telegram_grupo",
  "telegram_profesor",
]);

export const tipoArchivoAvisoEnum = pgEnum("tipo_archivo_aviso", [
  "imagen_inline",
  "adjunto",
]);

export const solicitudesCopiaPdf = pgTable(
  "solicitudes_copia_pdf",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    alumnoId: uuid("alumno_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    materialId: uuid("material_id")
      .notNull()
      .references(() => materiales.id, { onDelete: "cascade" }),
    estado: estadoSolicitudPdfEnum("estado").notNull().default("pendiente"),
    revisadoPor: uuid("revisado_por").references(() => perfiles.id, {
      onDelete: "set null",
    }),
    motivoRechazo: text("motivo_rechazo"),
    solicitadoEn: timestamp("solicitado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revisadoEn: timestamp("revisado_en", { withTimezone: true }),
  },
  (table) => [
    // Prevents duplicate in-flight PDF requests for the same student and material.
    uniqueIndex("solicitudes_pdf_activa_unica_idx")
      .on(table.alumnoId, table.materialId)
      .where(
        sql`${table.estado} IN ('pendiente', 'aprobada', 'generando', 'lista')`,
      ),
    index("solicitudes_pdf_estado_fecha_idx").on(
      table.estado,
      table.solicitadoEn,
    ),
  ],
);

export const entregasPdf = pgTable(
  "entregas_pdf",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    solicitudId: uuid("solicitud_id")
      .notNull()
      .references(() => solicitudesCopiaPdf.id, { onDelete: "cascade" }),
    rutaTemporal: text("ruta_temporal").notNull(),
    tokenCanjeHash: text("token_canje_hash").notNull(),
    expiraEn: timestamp("expira_en", { withTimezone: true }).notNull(),
    canjeadoEn: timestamp("canjeado_en", { withTimezone: true }),
    limpiadoEn: timestamp("limpiado_en", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("entregas_pdf_solicitud_unique_idx").on(table.solicitudId),
    uniqueIndex("entregas_pdf_token_hash_unique_idx").on(table.tokenCanjeHash),
    index("entregas_pdf_pendientes_limpieza_idx")
      .on(table.expiraEn)
      .where(sql`${table.limpiadoEn} IS NULL`),
  ],
);

export const mensajesTutoria = pgTable(
  "mensajes_tutoria",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // Every asymmetric thread belongs to a single student (student <-> teacher).
    alumnoId: uuid("alumno_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    emisorId: uuid("emisor_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    receptorId: uuid("receptor_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    cuerpo: text("cuerpo").notNull(),
    leidoEn: timestamp("leido_en", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("mensajes_tutoria_conversacion_cursor_idx").on(
      table.alumnoId,
      table.creadoEn,
      table.id,
    ),
    index("mensajes_tutoria_no_leidos_idx")
      .on(table.receptorId, table.alumnoId)
      .where(sql`${table.leidoEn} IS NULL`),
  ],
);

export const outboxNotificaciones = pgTable(
  "outbox_notificaciones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    canal: canalNotificacionEnum("canal").notNull(),
    tipoEvento: text("tipo_evento").notNull(),
    claveIdempotencia: text("clave_idempotencia").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    estado: estadoNotificacionEnum("estado").notNull().default("pendiente"),
    intentos: integer("intentos").notNull().default(0),
    maxIntentos: integer("max_intentos").notNull().default(5),
    siguienteIntentoEn: timestamp("siguiente_intento_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ultimoError: text("ultimo_error"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    enviadoEn: timestamp("enviado_en", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("outbox_clave_idempotencia_unique_idx").on(
      table.claveIdempotencia,
    ),
    index("outbox_pendientes_idx")
      .on(table.siguienteIntentoEn)
      .where(sql`${table.estado} = 'pendiente'`),
  ],
);

export const entregasNotificacion = pgTable(
  "entregas_notificacion",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    outboxId: uuid("outbox_id")
      .notNull()
      .references(() => outboxNotificaciones.id, { onDelete: "cascade" }),
    proveedorMensajeId: text("proveedor_mensaje_id"),
    codigoHttp: integer("codigo_http"),
    exitoso: boolean("exitoso").notNull(),
    detalleError: text("detalle_error"),
    intentadoEn: timestamp("intentado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("entregas_notif_outbox_fecha_idx").on(table.outboxId, table.intentadoEn),
  ],
);

export const eventosCalendario = pgTable(
  "eventos_calendario",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    titulo: text("titulo").notNull(),
    descripcion: text("descripcion"),
    curso: text("curso").notNull().default("General"),
    fechaInicio: timestamp("fecha_inicio", { withTimezone: true }).notNull(),
    fechaFin: timestamp("fecha_fin", { withTimezone: true }),
    enlace: text("enlace"),
    creadoPor: uuid("creado_por")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("eventos_calendario_fecha_inicio_idx").on(table.fechaInicio),
  ],
);

export const avisosTablon = pgTable(
  "avisos_tablon",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    titulo: text("titulo").notNull(),
    contenidoHtml: text("contenido_html").notNull(),
    autorId: uuid("autor_id")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("avisos_tablon_creado_en_idx").on(table.creadoEn)],
);

export const archivosAviso = pgTable(
  "archivos_aviso",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    avisoId: uuid("aviso_id").references(() => avisosTablon.id, {
      onDelete: "cascade",
    }),
    subidoPor: uuid("subido_por")
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    tipoUso: tipoArchivoAvisoEnum("tipo_uso").notNull(),
    nombreOriginal: text("nombre_original").notNull(),
    mimeType: text("mime_type").notNull(),
    tamanoBytes: integer("tamano_bytes").notNull(),
    claveAlmacenamiento: text("clave_almacenamiento").notNull(),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("archivos_aviso_aviso_idx").on(table.avisoId),
    index("archivos_aviso_subido_por_idx").on(table.subidoPor, table.creadoEn),
  ],
);
