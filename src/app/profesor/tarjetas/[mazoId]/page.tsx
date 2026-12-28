import Link from "next/link";
import { notFound } from "next/navigation";
import { TeacherFlashcardDeckDetailClient } from "@/components/profesor/TeacherFlashcardDeckDetailClient";
import { getDb } from "@/db/singleton";
import { getTeacherFlashcardDeckAnalytics } from "@/lib/admin/flashcard-results-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorTarjetaDeckDetailPage({
  params,
}: {
  params: Promise<{ mazoId: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") return null;

  const { mazoId } = await params;
  const analytics = await getTeacherFlashcardDeckAnalytics(
    getDb(),
    {
      perfilId: guard.perfil.id,
      rol: guard.perfil.rol,
      activo: guard.perfil.activo,
      politicaAceptada: guard.perfil.politicaAceptada,
    },
    mazoId,
  );

  if (!analytics) {
    notFound();
  }

  return (
    <main className="space-y-6">
      <nav aria-label="Ruta de navegación" className="text-xs text-slate-500">
        <Link
          href="/profesor"
          className="hover:text-iudex-primary hover:underline"
        >
          Torre de Control
        </Link>{" "}
        /{" "}
        <Link
          href="/profesor/tarjetas"
          className="hover:text-iudex-primary hover:underline"
        >
          Tarjetas dinámicas
        </Link>{" "}
        /{" "}
        <span className="font-semibold text-slate-800">
          {analytics.mazo.temaTitulo}
        </span>
      </nav>

      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          {analytics.mazo.bloqueTitulo} · Analítica por Tema
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          {analytics.mazo.tituloVisible}
        </h1>
      </header>

      <TeacherFlashcardDeckDetailClient
        mazo={analytics.mazo}
        resumen={analytics.resumen}
        sesiones={analytics.sesiones.map((s) => ({
          ...s,
          inicioEn: s.inicioEn.toISOString(),
          finEn: s.finEn ? s.finEn.toISOString() : null,
        }))}
        tarjetasAnalisis={analytics.tarjetasAnalisis}
      />
    </main>
  );
}
