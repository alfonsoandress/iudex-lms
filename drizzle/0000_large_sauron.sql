CREATE TYPE "public"."estado_autorizacion" AS ENUM('invitado', 'activo', 'revocado');--> statement-breakpoint
CREATE TYPE "public"."estado_sesion" AS ENUM('activa', 'cerrada', 'sustituida', 'inactiva');--> statement-breakpoint
CREATE TYPE "public"."rol_usuario" AS ENUM('alumno', 'profesor');--> statement-breakpoint
CREATE TABLE "autorizaciones_acceso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"rol_asignado" "rol_usuario" DEFAULT 'alumno' NOT NULL,
	"estado" "estado_autorizacion" DEFAULT 'invitado' NOT NULL,
	"perfil_id" uuid,
	"creado_por" uuid,
	"revocado_en" timestamp with time zone,
	"motivo_revocacion" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consentimientos_privacidad" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"perfil_id" uuid NOT NULL,
	"version_politica" text NOT NULL,
	"finalidad" text NOT NULL,
	"huella_evidencia" text NOT NULL,
	"aceptado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eventos_auditoria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"perfil_id" uuid,
	"tipo_evento" text NOT NULL,
	"recurso" text,
	"ip_hash" text,
	"ua_hash" text,
	"metadatos" jsonb,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "perfiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"nombre" text NOT NULL,
	"dni" text,
	"rol" "rol_usuario" DEFAULT 'alumno' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"politica_aceptada" boolean DEFAULT false NOT NULL,
	"politica_version_aceptada" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sesiones_estudio" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"perfil_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"estado" "estado_sesion" DEFAULT 'activa' NOT NULL,
	"inicio_en" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_latido_en" timestamp with time zone DEFAULT now() NOT NULL,
	"fin_efectivo_en" timestamp with time zone,
	"ip_hash" text NOT NULL,
	"ua_hash" text NOT NULL,
	"dispositivo_hash" text
);
--> statement-breakpoint
ALTER TABLE "autorizaciones_acceso" ADD CONSTRAINT "autorizaciones_acceso_perfil_id_perfiles_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "autorizaciones_acceso" ADD CONSTRAINT "autorizaciones_acceso_creado_por_perfiles_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."perfiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimientos_privacidad" ADD CONSTRAINT "consentimientos_privacidad_perfil_id_perfiles_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventos_auditoria" ADD CONSTRAINT "eventos_auditoria_perfil_id_perfiles_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones_estudio" ADD CONSTRAINT "sesiones_estudio_perfil_id_perfiles_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "autorizaciones_acceso_email_unique_idx" ON "autorizaciones_acceso" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "autorizaciones_acceso_perfil_unique_idx" ON "autorizaciones_acceso" USING btree ("perfil_id") WHERE "autorizaciones_acceso"."perfil_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "autorizaciones_acceso_estado_idx" ON "autorizaciones_acceso" USING btree ("estado");--> statement-breakpoint
CREATE UNIQUE INDEX "consentimientos_perfil_version_unique_idx" ON "consentimientos_privacidad" USING btree ("perfil_id","version_politica");--> statement-breakpoint
CREATE INDEX "eventos_auditoria_perfil_fecha_idx" ON "eventos_auditoria" USING btree ("perfil_id","creado_en");--> statement-breakpoint
CREATE INDEX "eventos_auditoria_tipo_fecha_idx" ON "eventos_auditoria" USING btree ("tipo_evento","creado_en");--> statement-breakpoint
CREATE UNIQUE INDEX "perfiles_email_unique_idx" ON "perfiles" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "perfiles_dni_unique_idx" ON "perfiles" USING btree ("dni") WHERE "perfiles"."dni" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "sesiones_estudio_token_hash_unique_idx" ON "sesiones_estudio" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "sesiones_estudio_unica_activa_idx" ON "sesiones_estudio" USING btree ("perfil_id") WHERE "sesiones_estudio"."estado" = 'activa';--> statement-breakpoint
CREATE INDEX "sesiones_estudio_latido_activas_idx" ON "sesiones_estudio" USING btree ("ultimo_latido_en") WHERE "sesiones_estudio"."estado" = 'activa';--> statement-breakpoint
CREATE INDEX "sesiones_estudio_perfil_inicio_idx" ON "sesiones_estudio" USING btree ("perfil_id","inicio_en");