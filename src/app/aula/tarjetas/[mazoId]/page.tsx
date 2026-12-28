import Link from "next/link";
import { notFound } from "next/navigation";
import { FlashcardStudyClient } from "@/components/flashcards/FlashcardStudyClient";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";
import {
  getFlashcardDeckDetail,
  getFlashcardSessionState,
} from "@/lib/flashcards/flashcard-service";

export default async function AulaTarjetaDeckPage({
  params,
  searchParams,
}: {
  params: Promise<{ mazoId: string }>;
  searchParams: Promise<{ sesion?: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "alumno" });
  if (guard.status === "blocked_device") return null;

  const { mazoId } = await params;
  const sp = await searchParams;
  const actor = {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  };

  const db = getDb();
  const detail = await getFlashcardDeckDetail(db, actor, mazoId);
  if (!detail) {
    notFound();
  }

  let initialSession = null;
  if (sp.sesion) {
    const raw = await getFlashcardSessionState(db, actor, sp.sesion);
    if (raw && raw.mazoId === mazoId) {
      initialSession = {
        ...raw,
        inicioEn: raw.inicioEn.toISOString(),
        finEn: raw.finEn ? raw.finEn.toISOString() : null,
        rondas: raw.rondas.map((r) => ({
          ...r,
          inicioEn: r.inicioEn.toISOString(),
          finEn: r.finEn ? r.finEn.toISOString() : null,
        })),
      };
    }
  }

  return (
    <main className="space-y-6">
      <nav aria-label="Ruta de navegación" className="text-xs text-slate-500">
        <Link href="/aula" className="hover:text-iudex-primary hover:underline">
          Aula Virtual
        </Link>{" "}
        /{" "}
        <Link
          href="/aula/tarjetas"
          className="hover:text-iudex-primary hover:underline"
        >
          Tarjetas dinámicas
        </Link>{" "}
        /{" "}
        <span className="font-semibold text-slate-800">
          {detail.deck.temaTitulo}
        </span>
      </nav>

      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          {detail.deck.bloqueTitulo} · Tarjetas dinámicas
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          {detail.deck.tituloVisible}
        </h1>
      </header>

      <FlashcardStudyClient
        deck={detail.deck}
        initialActiveSessionId={detail.sesionActivaId}
        initialHistory={detail.historialSesiones.map((h) => ({
          ...h,
          inicioEn: h.inicioEn.toISOString(),
          finEn: h.finEn ? h.finEn.toISOString() : null,
        }))}
        initialSession={initialSession}
      />
    </main>
  );
}
