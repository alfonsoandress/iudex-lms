CREATE TYPE "public"."tipo_archivo_aviso" AS ENUM('imagen_inline', 'adjunto');--> statement-breakpoint
CREATE TABLE "archivos_aviso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aviso_id" uuid,
	"subido_por" uuid NOT NULL,
	"tipo_uso" "tipo_archivo_aviso" NOT NULL,
	"nombre_original" text NOT NULL,
	"mime_type" text NOT NULL,
	"tamano_bytes" integer NOT NULL,
	"clave_almacenamiento" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "avisos_tablon" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titulo" text NOT NULL,
	"contenido_html" text NOT NULL,
	"autor_id" uuid NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "archivos_aviso" ADD CONSTRAINT "archivos_aviso_aviso_id_avisos_tablon_id_fk" FOREIGN KEY ("aviso_id") REFERENCES "public"."avisos_tablon"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "archivos_aviso" ADD CONSTRAINT "archivos_aviso_subido_por_perfiles_id_fk" FOREIGN KEY ("subido_por") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avisos_tablon" ADD CONSTRAINT "avisos_tablon_autor_id_perfiles_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "archivos_aviso_aviso_idx" ON "archivos_aviso" USING btree ("aviso_id");--> statement-breakpoint
CREATE INDEX "archivos_aviso_subido_por_idx" ON "archivos_aviso" USING btree ("subido_por","creado_en");--> statement-breakpoint
CREATE INDEX "avisos_tablon_creado_en_idx" ON "avisos_tablon" USING btree ("creado_en");