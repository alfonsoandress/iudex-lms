CREATE TABLE "matriculas_bloques" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"perfil_id" uuid NOT NULL,
	"bloque_id" uuid NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "perfiles" ADD COLUMN "acceso_cursos_restringido" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "matriculas_bloques" ADD CONSTRAINT "matriculas_bloques_perfil_id_perfiles_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matriculas_bloques" ADD CONSTRAINT "matriculas_bloques_bloque_id_bloques_id_fk" FOREIGN KEY ("bloque_id") REFERENCES "public"."bloques"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "matriculas_bloques_perfil_bloque_unique_idx" ON "matriculas_bloques" USING btree ("perfil_id","bloque_id");--> statement-breakpoint
CREATE INDEX "matriculas_bloques_perfil_idx" ON "matriculas_bloques" USING btree ("perfil_id");