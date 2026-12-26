CREATE TYPE "public"."estado_visibilidad" AS ENUM('borrador', 'programado', 'publicado', 'bloqueado');--> statement-breakpoint
CREATE TYPE "public"."tipo_material" AS ENUM('pdf', 'video_hls', 'esquema');--> statement-breakpoint
CREATE TYPE "public"."estado_sesion_evaluacion" AS ENUM('en_curso', 'completada', 'congelada');--> statement-breakpoint
CREATE TYPE "public"."tipo_evaluacion" AS ENUM('test_apartado', 'test_tema', 'test_repaso', 'test_general', 'caso_practico');--> statement-breakpoint
CREATE TABLE "bloques" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"titulo_visible" text NOT NULL,
	"descripcion" text,
	"orden" integer NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "materiales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subtema_id" uuid NOT NULL,
	"tipo" "tipo_material" NOT NULL,
	"clave_almacenamiento" text NOT NULL,
	"titulo_visible" text NOT NULL,
	"nombre_descarga" text NOT NULL,
	"checksum_sha256" text,
	"duracion_segundos" integer,
	"tamano_bytes" integer,
	"estado_visibilidad" "estado_visibilidad" DEFAULT 'borrador' NOT NULL,
	"fecha_publicacion" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subtemas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tema_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"titulo_visible" text NOT NULL,
	"orden" integer NOT NULL,
	"estado_visibilidad" "estado_visibilidad" DEFAULT 'borrador' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "temas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bloque_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"numero_tema" integer,
	"titulo_visible" text NOT NULL,
	"orden" integer NOT NULL,
	"estado_visibilidad" "estado_visibilidad" DEFAULT 'borrador' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evaluaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subtema_id" uuid,
	"bloque_id" uuid,
	"slug" text NOT NULL,
	"tipo" "tipo_evaluacion" NOT NULL,
	"titulo_visible" text NOT NULL,
	"instrucciones" text,
	"enunciado_compartido" text,
	"estado_visibilidad" "estado_visibilidad" DEFAULT 'borrador' NOT NULL,
	"fecha_publicacion" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "flashcards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subtema_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"anverso" text NOT NULL,
	"reverso" text NOT NULL,
	"referencia_legal" text,
	"estado_visibilidad" "estado_visibilidad" DEFAULT 'borrador' NOT NULL,
	"fecha_publicacion" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "opciones_respuesta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pregunta_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"texto" text NOT NULL,
	"es_correcta" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "preguntas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"evaluacion_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"enunciado" text NOT NULL,
	"explicacion" text,
	"referencia_legal" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "respuestas_evaluacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sesion_id" uuid NOT NULL,
	"pregunta_id" uuid NOT NULL,
	"opcion_id" uuid,
	"es_correcta" boolean NOT NULL,
	"respondido_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "respuestas_flashcards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sesion_id" uuid NOT NULL,
	"flashcard_id" uuid NOT NULL,
	"acertada" boolean NOT NULL,
	"respondido_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sesiones_evaluacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"perfil_id" uuid NOT NULL,
	"evaluacion_id" uuid NOT NULL,
	"estado" "estado_sesion_evaluacion" DEFAULT 'en_curso' NOT NULL,
	"aciertos" integer DEFAULT 0 NOT NULL,
	"fallos" integer DEFAULT 0 NOT NULL,
	"blancas" integer DEFAULT 0 NOT NULL,
	"ip_hash_inicio" text NOT NULL,
	"ua_hash_inicio" text NOT NULL,
	"motivo_congelacion" text,
	"inicio_en" timestamp with time zone DEFAULT now() NOT NULL,
	"fin_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sesiones_flashcards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"perfil_id" uuid NOT NULL,
	"subtema_id" uuid NOT NULL,
	"estado" "estado_sesion_evaluacion" DEFAULT 'en_curso' NOT NULL,
	"aciertos" integer DEFAULT 0 NOT NULL,
	"fallos" integer DEFAULT 0 NOT NULL,
	"inicio_en" timestamp with time zone DEFAULT now() NOT NULL,
	"fin_en" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "materiales" ADD CONSTRAINT "materiales_subtema_id_subtemas_id_fk" FOREIGN KEY ("subtema_id") REFERENCES "public"."subtemas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtemas" ADD CONSTRAINT "subtemas_tema_id_temas_id_fk" FOREIGN KEY ("tema_id") REFERENCES "public"."temas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temas" ADD CONSTRAINT "temas_bloque_id_bloques_id_fk" FOREIGN KEY ("bloque_id") REFERENCES "public"."bloques"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluaciones" ADD CONSTRAINT "evaluaciones_subtema_id_subtemas_id_fk" FOREIGN KEY ("subtema_id") REFERENCES "public"."subtemas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluaciones" ADD CONSTRAINT "evaluaciones_bloque_id_bloques_id_fk" FOREIGN KEY ("bloque_id") REFERENCES "public"."bloques"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flashcards" ADD CONSTRAINT "flashcards_subtema_id_subtemas_id_fk" FOREIGN KEY ("subtema_id") REFERENCES "public"."subtemas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opciones_respuesta" ADD CONSTRAINT "opciones_respuesta_pregunta_id_preguntas_id_fk" FOREIGN KEY ("pregunta_id") REFERENCES "public"."preguntas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preguntas" ADD CONSTRAINT "preguntas_evaluacion_id_evaluaciones_id_fk" FOREIGN KEY ("evaluacion_id") REFERENCES "public"."evaluaciones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "respuestas_evaluacion" ADD CONSTRAINT "respuestas_evaluacion_sesion_id_sesiones_evaluacion_id_fk" FOREIGN KEY ("sesion_id") REFERENCES "public"."sesiones_evaluacion"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "respuestas_evaluacion" ADD CONSTRAINT "respuestas_evaluacion_pregunta_id_preguntas_id_fk" FOREIGN KEY ("pregunta_id") REFERENCES "public"."preguntas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "respuestas_evaluacion" ADD CONSTRAINT "respuestas_evaluacion_opcion_id_opciones_respuesta_id_fk" FOREIGN KEY ("opcion_id") REFERENCES "public"."opciones_respuesta"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "respuestas_flashcards" ADD CONSTRAINT "respuestas_flashcards_sesion_id_sesiones_flashcards_id_fk" FOREIGN KEY ("sesion_id") REFERENCES "public"."sesiones_flashcards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "respuestas_flashcards" ADD CONSTRAINT "respuestas_flashcards_flashcard_id_flashcards_id_fk" FOREIGN KEY ("flashcard_id") REFERENCES "public"."flashcards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones_evaluacion" ADD CONSTRAINT "sesiones_evaluacion_perfil_id_perfiles_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones_evaluacion" ADD CONSTRAINT "sesiones_evaluacion_evaluacion_id_evaluaciones_id_fk" FOREIGN KEY ("evaluacion_id") REFERENCES "public"."evaluaciones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones_flashcards" ADD CONSTRAINT "sesiones_flashcards_perfil_id_perfiles_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones_flashcards" ADD CONSTRAINT "sesiones_flashcards_subtema_id_subtemas_id_fk" FOREIGN KEY ("subtema_id") REFERENCES "public"."subtemas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bloques_slug_unique_idx" ON "bloques" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "bloques_orden_unique_idx" ON "bloques" USING btree ("orden");--> statement-breakpoint
CREATE UNIQUE INDEX "materiales_clave_almacenamiento_unique_idx" ON "materiales" USING btree ("clave_almacenamiento");--> statement-breakpoint
CREATE INDEX "materiales_subtema_tipo_idx" ON "materiales" USING btree ("subtema_id","tipo");--> statement-breakpoint
CREATE INDEX "materiales_visibilidad_fecha_idx" ON "materiales" USING btree ("estado_visibilidad","fecha_publicacion");--> statement-breakpoint
CREATE UNIQUE INDEX "subtemas_tema_slug_unique_idx" ON "subtemas" USING btree ("tema_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "subtemas_tema_orden_unique_idx" ON "subtemas" USING btree ("tema_id","orden");--> statement-breakpoint
CREATE UNIQUE INDEX "temas_bloque_slug_unique_idx" ON "temas" USING btree ("bloque_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "temas_bloque_orden_unique_idx" ON "temas" USING btree ("bloque_id","orden");--> statement-breakpoint
CREATE UNIQUE INDEX "evaluaciones_slug_unique_idx" ON "evaluaciones" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "evaluaciones_visibilidad_fecha_idx" ON "evaluaciones" USING btree ("estado_visibilidad","fecha_publicacion");--> statement-breakpoint
CREATE INDEX "evaluaciones_subtema_idx" ON "evaluaciones" USING btree ("subtema_id");--> statement-breakpoint
CREATE INDEX "evaluaciones_bloque_tipo_idx" ON "evaluaciones" USING btree ("bloque_id","tipo");--> statement-breakpoint
CREATE UNIQUE INDEX "flashcards_subtema_orden_unique_idx" ON "flashcards" USING btree ("subtema_id","orden");--> statement-breakpoint
CREATE INDEX "flashcards_visibilidad_fecha_idx" ON "flashcards" USING btree ("estado_visibilidad","fecha_publicacion");--> statement-breakpoint
CREATE UNIQUE INDEX "opciones_pregunta_orden_unique_idx" ON "opciones_respuesta" USING btree ("pregunta_id","orden");--> statement-breakpoint
CREATE UNIQUE INDEX "opciones_unica_correcta_idx" ON "opciones_respuesta" USING btree ("pregunta_id") WHERE "opciones_respuesta"."es_correcta" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "preguntas_evaluacion_orden_unique_idx" ON "preguntas" USING btree ("evaluacion_id","orden");--> statement-breakpoint
CREATE UNIQUE INDEX "respuestas_eval_sesion_pregunta_unique_idx" ON "respuestas_evaluacion" USING btree ("sesion_id","pregunta_id");--> statement-breakpoint
CREATE INDEX "respuestas_eval_fallos_idx" ON "respuestas_evaluacion" USING btree ("pregunta_id") WHERE "respuestas_evaluacion"."es_correcta" = false;--> statement-breakpoint
CREATE UNIQUE INDEX "respuestas_fc_sesion_tarjeta_unique_idx" ON "respuestas_flashcards" USING btree ("sesion_id","flashcard_id");--> statement-breakpoint
CREATE INDEX "sesiones_eval_perfil_inicio_idx" ON "sesiones_evaluacion" USING btree ("perfil_id","inicio_en");--> statement-breakpoint
CREATE INDEX "sesiones_eval_evaluacion_idx" ON "sesiones_evaluacion" USING btree ("evaluacion_id");--> statement-breakpoint
CREATE INDEX "sesiones_fc_perfil_inicio_idx" ON "sesiones_flashcards" USING btree ("perfil_id","inicio_en");