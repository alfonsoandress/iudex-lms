CREATE TYPE "public"."estado_sesion_tarjetas" AS ENUM('en_progreso', 'completada_100', 'finalizada_con_fallos');--> statement-breakpoint
CREATE TABLE "mazos_tarjetas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tema_id" uuid NOT NULL,
	"subtema_id" uuid,
	"bloque_id" uuid,
	"slug" text NOT NULL,
	"titulo_visible" text NOT NULL,
	"estado_visibilidad" "estado_visibilidad" DEFAULT 'bloqueado' NOT NULL,
	"fecha_publicacion" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "respuestas_tarjetas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sesion_id" uuid NOT NULL,
	"ronda_id" uuid NOT NULL,
	"tarjeta_id" uuid NOT NULL,
	"numero_ronda" integer NOT NULL,
	"acertada" boolean NOT NULL,
	"pista_usada" boolean DEFAULT false NOT NULL,
	"respondido_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rondas_tarjetas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sesion_id" uuid NOT NULL,
	"numero_ronda" integer NOT NULL,
	"tarjetas_ids_orden" text NOT NULL,
	"total_tarjetas" integer NOT NULL,
	"aciertos" integer DEFAULT 0 NOT NULL,
	"fallos" integer DEFAULT 0 NOT NULL,
	"pistas_usadas" integer DEFAULT 0 NOT NULL,
	"completada" boolean DEFAULT false NOT NULL,
	"inicio_en" timestamp with time zone DEFAULT now() NOT NULL,
	"fin_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sesiones_tarjetas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"perfil_id" uuid NOT NULL,
	"mazo_id" uuid NOT NULL,
	"apartado_numero" integer,
	"apartado_titulo" text,
	"orden_aleatorio" boolean DEFAULT false NOT NULL,
	"estado" "estado_sesion_tarjetas" DEFAULT 'en_progreso' NOT NULL,
	"total_tarjetas_iniciales" integer NOT NULL,
	"ronda_actual" integer DEFAULT 1 NOT NULL,
	"total_rondas" integer DEFAULT 1 NOT NULL,
	"tarjetas_pendientes_al_cerrar" integer DEFAULT 0 NOT NULL,
	"inicio_en" timestamp with time zone DEFAULT now() NOT NULL,
	"fin_en" timestamp with time zone,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tarjetas_dinamicas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mazo_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"apartado_numero" integer NOT NULL,
	"apartado_titulo" text NOT NULL,
	"subapartado_ruta" text,
	"pregunta" text NOT NULL,
	"respuesta" text NOT NULL,
	"pista" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mazos_tarjetas" ADD CONSTRAINT "mazos_tarjetas_tema_id_temas_id_fk" FOREIGN KEY ("tema_id") REFERENCES "public"."temas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mazos_tarjetas" ADD CONSTRAINT "mazos_tarjetas_subtema_id_subtemas_id_fk" FOREIGN KEY ("subtema_id") REFERENCES "public"."subtemas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mazos_tarjetas" ADD CONSTRAINT "mazos_tarjetas_bloque_id_bloques_id_fk" FOREIGN KEY ("bloque_id") REFERENCES "public"."bloques"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "respuestas_tarjetas" ADD CONSTRAINT "respuestas_tarjetas_sesion_id_sesiones_tarjetas_id_fk" FOREIGN KEY ("sesion_id") REFERENCES "public"."sesiones_tarjetas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "respuestas_tarjetas" ADD CONSTRAINT "respuestas_tarjetas_ronda_id_rondas_tarjetas_id_fk" FOREIGN KEY ("ronda_id") REFERENCES "public"."rondas_tarjetas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "respuestas_tarjetas" ADD CONSTRAINT "respuestas_tarjetas_tarjeta_id_tarjetas_dinamicas_id_fk" FOREIGN KEY ("tarjeta_id") REFERENCES "public"."tarjetas_dinamicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rondas_tarjetas" ADD CONSTRAINT "rondas_tarjetas_sesion_id_sesiones_tarjetas_id_fk" FOREIGN KEY ("sesion_id") REFERENCES "public"."sesiones_tarjetas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones_tarjetas" ADD CONSTRAINT "sesiones_tarjetas_perfil_id_perfiles_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones_tarjetas" ADD CONSTRAINT "sesiones_tarjetas_mazo_id_mazos_tarjetas_id_fk" FOREIGN KEY ("mazo_id") REFERENCES "public"."mazos_tarjetas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarjetas_dinamicas" ADD CONSTRAINT "tarjetas_dinamicas_mazo_id_mazos_tarjetas_id_fk" FOREIGN KEY ("mazo_id") REFERENCES "public"."mazos_tarjetas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "mazos_tarjetas_slug_unique_idx" ON "mazos_tarjetas" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "mazos_tarjetas_tema_unique_idx" ON "mazos_tarjetas" USING btree ("tema_id");--> statement-breakpoint
CREATE INDEX "mazos_tarjetas_subtema_idx" ON "mazos_tarjetas" USING btree ("subtema_id");--> statement-breakpoint
CREATE INDEX "mazos_tarjetas_bloque_idx" ON "mazos_tarjetas" USING btree ("bloque_id");--> statement-breakpoint
CREATE INDEX "mazos_tarjetas_visibilidad_fecha_idx" ON "mazos_tarjetas" USING btree ("estado_visibilidad","fecha_publicacion");--> statement-breakpoint
CREATE UNIQUE INDEX "respuestas_tarjetas_ronda_tarjeta_unique_idx" ON "respuestas_tarjetas" USING btree ("ronda_id","tarjeta_id");--> statement-breakpoint
CREATE INDEX "respuestas_tarjetas_sesion_ronda_idx" ON "respuestas_tarjetas" USING btree ("sesion_id","numero_ronda");--> statement-breakpoint
CREATE INDEX "respuestas_tarjetas_tarjeta_idx" ON "respuestas_tarjetas" USING btree ("tarjeta_id");--> statement-breakpoint
CREATE INDEX "respuestas_tarjetas_fallos_idx" ON "respuestas_tarjetas" USING btree ("tarjeta_id") WHERE "respuestas_tarjetas"."acertada" = false;--> statement-breakpoint
CREATE INDEX "respuestas_tarjetas_pistas_idx" ON "respuestas_tarjetas" USING btree ("tarjeta_id") WHERE "respuestas_tarjetas"."pista_usada" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "rondas_tarjetas_sesion_numero_unique_idx" ON "rondas_tarjetas" USING btree ("sesion_id","numero_ronda");--> statement-breakpoint
CREATE INDEX "sesiones_tarjetas_perfil_inicio_idx" ON "sesiones_tarjetas" USING btree ("perfil_id","inicio_en");--> statement-breakpoint
CREATE INDEX "sesiones_tarjetas_mazo_inicio_idx" ON "sesiones_tarjetas" USING btree ("mazo_id","inicio_en");--> statement-breakpoint
CREATE INDEX "sesiones_tarjetas_estado_idx" ON "sesiones_tarjetas" USING btree ("estado");--> statement-breakpoint
CREATE UNIQUE INDEX "tarjetas_dinamicas_mazo_orden_unique_idx" ON "tarjetas_dinamicas" USING btree ("mazo_id","orden");--> statement-breakpoint
CREATE INDEX "tarjetas_dinamicas_mazo_apartado_idx" ON "tarjetas_dinamicas" USING btree ("mazo_id","apartado_numero");