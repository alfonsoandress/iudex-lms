CREATE TYPE "public"."canal_notificacion" AS ENUM('telegram_grupo', 'telegram_profesor');--> statement-breakpoint
CREATE TYPE "public"."estado_notificacion" AS ENUM('pendiente', 'enviada', 'fallida', 'descartada');--> statement-breakpoint
CREATE TYPE "public"."estado_solicitud_pdf" AS ENUM('pendiente', 'aprobada', 'generando', 'lista', 'descargada', 'rechazada', 'expirada');--> statement-breakpoint
CREATE TABLE "entregas_notificacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"outbox_id" uuid NOT NULL,
	"proveedor_mensaje_id" text,
	"codigo_http" integer,
	"exitoso" boolean NOT NULL,
	"detalle_error" text,
	"intentado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entregas_pdf" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"solicitud_id" uuid NOT NULL,
	"ruta_temporal" text NOT NULL,
	"token_canje_hash" text NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"canjeado_en" timestamp with time zone,
	"limpiado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mensajes_tutoria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"alumno_id" uuid NOT NULL,
	"emisor_id" uuid NOT NULL,
	"receptor_id" uuid NOT NULL,
	"cuerpo" text NOT NULL,
	"leido_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outbox_notificaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"canal" "canal_notificacion" NOT NULL,
	"tipo_evento" text NOT NULL,
	"clave_idempotencia" text NOT NULL,
	"payload" jsonb NOT NULL,
	"estado" "estado_notificacion" DEFAULT 'pendiente' NOT NULL,
	"intentos" integer DEFAULT 0 NOT NULL,
	"max_intentos" integer DEFAULT 5 NOT NULL,
	"siguiente_intento_en" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_error" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"enviado_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "solicitudes_copia_pdf" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"alumno_id" uuid NOT NULL,
	"material_id" uuid NOT NULL,
	"estado" "estado_solicitud_pdf" DEFAULT 'pendiente' NOT NULL,
	"revisado_por" uuid,
	"motivo_rechazo" text,
	"solicitado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"revisado_en" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "entregas_notificacion" ADD CONSTRAINT "entregas_notificacion_outbox_id_outbox_notificaciones_id_fk" FOREIGN KEY ("outbox_id") REFERENCES "public"."outbox_notificaciones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entregas_pdf" ADD CONSTRAINT "entregas_pdf_solicitud_id_solicitudes_copia_pdf_id_fk" FOREIGN KEY ("solicitud_id") REFERENCES "public"."solicitudes_copia_pdf"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensajes_tutoria" ADD CONSTRAINT "mensajes_tutoria_alumno_id_perfiles_id_fk" FOREIGN KEY ("alumno_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensajes_tutoria" ADD CONSTRAINT "mensajes_tutoria_emisor_id_perfiles_id_fk" FOREIGN KEY ("emisor_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensajes_tutoria" ADD CONSTRAINT "mensajes_tutoria_receptor_id_perfiles_id_fk" FOREIGN KEY ("receptor_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_copia_pdf" ADD CONSTRAINT "solicitudes_copia_pdf_alumno_id_perfiles_id_fk" FOREIGN KEY ("alumno_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_copia_pdf" ADD CONSTRAINT "solicitudes_copia_pdf_material_id_materiales_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materiales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_copia_pdf" ADD CONSTRAINT "solicitudes_copia_pdf_revisado_por_perfiles_id_fk" FOREIGN KEY ("revisado_por") REFERENCES "public"."perfiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entregas_notif_outbox_fecha_idx" ON "entregas_notificacion" USING btree ("outbox_id","intentado_en");--> statement-breakpoint
CREATE UNIQUE INDEX "entregas_pdf_solicitud_unique_idx" ON "entregas_pdf" USING btree ("solicitud_id");--> statement-breakpoint
CREATE UNIQUE INDEX "entregas_pdf_token_hash_unique_idx" ON "entregas_pdf" USING btree ("token_canje_hash");--> statement-breakpoint
CREATE INDEX "entregas_pdf_pendientes_limpieza_idx" ON "entregas_pdf" USING btree ("expira_en") WHERE "entregas_pdf"."limpiado_en" IS NULL;--> statement-breakpoint
CREATE INDEX "mensajes_tutoria_conversacion_cursor_idx" ON "mensajes_tutoria" USING btree ("alumno_id","creado_en","id");--> statement-breakpoint
CREATE INDEX "mensajes_tutoria_no_leidos_idx" ON "mensajes_tutoria" USING btree ("receptor_id","alumno_id") WHERE "mensajes_tutoria"."leido_en" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "outbox_clave_idempotencia_unique_idx" ON "outbox_notificaciones" USING btree ("clave_idempotencia");--> statement-breakpoint
CREATE INDEX "outbox_pendientes_idx" ON "outbox_notificaciones" USING btree ("siguiente_intento_en") WHERE "outbox_notificaciones"."estado" = 'pendiente';--> statement-breakpoint
CREATE UNIQUE INDEX "solicitudes_pdf_activa_unica_idx" ON "solicitudes_copia_pdf" USING btree ("alumno_id","material_id") WHERE "solicitudes_copia_pdf"."estado" IN ('pendiente', 'aprobada', 'generando', 'lista');--> statement-breakpoint
CREATE INDEX "solicitudes_pdf_estado_fecha_idx" ON "solicitudes_copia_pdf" USING btree ("estado","solicitado_en");