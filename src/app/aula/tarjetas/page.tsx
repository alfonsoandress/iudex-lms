import Link from "next/link";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { listAuthorizedFlashcardDecks } from "@/lib/flashcards/flashcard-service";

export default async function AulaTarjetasPage() {
  const guard = await requirePortalSession({ requiredRole: "alumno" });
  if (guard.status === "blocked_device") return null;

  const decks = await listAuthorizedFlashcardDecks(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  const grouped = new Map<
    string,
    { bloqueTitulo: string; orden: number; items: typeof decks }
  >();
  for (const deck of decks) {
    const existing = grouped.get(deck.bloqueTitulo);
    if (existing) {
      existing.items.push(deck);
    } else {
      grouped.set(deck.bloqueTitulo, {
        bloqueTitulo: deck.bloqueTitulo,
        orden: deck.bloqueOrden,
        items: [deck],
      });
    }
  }
  const orderedGroups = [...grouped.values()].sort((a, b) => a.orden - b.orden);

  const totalCards = decks.reduce((s, d) => s + d.totalTarjetas, 0);
  const totalSessions = decks.reduce((s, d) => s + d.totalSesionesAlumno, 0);
  const activeDeck = decks.find((d) => d.sesionActivaId !== null) ?? null;

  return (
    <main className="space-y-8">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Active Recall · Estudio Activo por Rondas
            </p>
            <h1 className="mt-1 text-2xl font-bold text-iudex-primary sm:text-3xl">
              Tarjetas dinámicas
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Practica cualquier tema completo o apartado concreto con pistas,
              autoevaluación por teclado y rondas sucesivas sobre tus fallos.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-center">
              <p className="text-[11px] font-medium text-slate-500">Temas</p>
              <p className="text-xl font-bold text-iudex-primary">
                {decks.length}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-center">
              <p className="text-[11px] font-medium text-slate-500">Tarjetas</p>
              <p className="text-xl font-bold text-slate-900">
                {totalCards.toLocaleString("es-ES")}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-center">
              <p className="text-[11px] font-medium text-slate-500">
                Tus sesiones
              </p>
              <p className="text-xl font-bold text-emerald-700">
                {totalSessions}
              </p>
            </div>
          </div>
        </div>
      </header>

      {activeDeck && activeDeck.sesionActivaId ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-200 bg-sky-50/80 px-5 py-4 dark:border-sky-800/60 dark:bg-sky-950/40">
          <div>
            <p className="text-sm font-bold text-sky-950 dark:text-sky-100">
              Sesión en curso: {activeDeck.temaTitulo}
            </p>
            <p className="text-xs text-sky-800 dark:text-sky-300">
              Continúa exactamente donde lo dejaste en tu última ronda.
            </p>
          </div>
          <Link
            href={`/aula/tarjetas/${activeDeck.id}?sesion=${activeDeck.sesionActivaId}`}
            className="rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-sky-800"
          >
            Reanudar ahora →
          </Link>
        </div>
      ) : null}

      {orderedGroups.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No tienes mazos de tarjetas dinámicas habilitados todavía.
        </div>
      ) : (
        <div className="space-y-8">
          {orderedGroups.map((group) => (
            <section key={group.bloqueTitulo} className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900">
                {group.bloqueTitulo}
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {group.items.map((deck) => (
                  <Link
                    key={deck.id}
                    href={`/aula/tarjetas/${deck.id}`}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-iudex-primary/50 hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-iudex-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-iudex-primary">
                          {deck.temaNumero !== null
                            ? `Tema ${deck.temaNumero}`
                            : "Mazo"}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          {deck.totalTarjetas} tarjetas · {deck.apartados.length}{" "}
                          ap.
                        </span>
                      </div>
                      <h3 className="mt-2.5 text-sm font-bold text-slate-900 group-hover:text-iudex-primary">
                        {deck.tituloVisible.replace(
                          /^Tarjetas dinámicas\s*-\s*/i,
                          "",
                        )}
                      </h3>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                      {deck.ultimaSesion ? (
                        <span
                          className={
                            deck.ultimaSesion.estado === "completada_100"
                              ? "font-semibold text-emerald-700"
                              : deck.ultimaSesion.estado === "en_progreso"
                                ? "font-semibold text-sky-700"
                                : "font-semibold text-amber-700"
                          }
                        >
                          {deck.ultimaSesion.estado === "completada_100"
                            ? `✓ 100 % (${deck.ultimaSesion.totalRondas} R)`
                            : deck.ultimaSesion.estado === "en_progreso"
                              ? "En curso"
                              : `Con fallos (${deck.ultimaSesion.totalRondas} R)`}
                        </span>
                      ) : (
                        <span className="text-slate-400">Sin iniciar</span>
                      )}
                      <span className="font-semibold text-iudex-primary">
                        Estudiar →
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
