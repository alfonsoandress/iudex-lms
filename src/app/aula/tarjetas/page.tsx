import Link from "next/link";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { listAuthorizedFlashcardDecks } from "@/lib/flashcards/flashcard-service";

export default async function AulaTarjetasPage() {
  const guard = await requirePortalSession({ requiredRole: "alumno" });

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
      <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Active Recall · Estudio Activo por Rondas
            </p>
            <h1 className="mt-1 text-xl font-bold text-iudex-primary sm:text-3xl">
              Tarjetas dinámicas
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Practica cualquier tema completo o apartado concreto con pistas,
              autoevaluación ágil y rondas sucesivas sobre tus fallos.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-3">
            <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-center sm:px-4">
              <p className="text-[11px] font-medium text-slate-500">Temas</p>
              <p className="text-lg font-bold text-iudex-primary sm:text-xl">
                {decks.length}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-center sm:px-4">
              <p className="text-[11px] font-medium text-slate-500">Tarjetas</p>
              <p className="text-lg font-bold text-slate-900 sm:text-xl">
                {totalCards.toLocaleString("es-ES")}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-center sm:px-4">
              <p className="text-[11px] font-medium text-slate-500">
                Sesiones
              </p>
              <p className="text-lg font-bold text-emerald-700 sm:text-xl">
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
              <div className="space-y-3">
                {group.items.map((deck) => (
                  <details
                    key={deck.id}
                    className="group rounded-2xl border border-slate-200 bg-white shadow-2xs open:border-iudex-primary/40"
                  >
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2.5 px-4 py-3.5 sm:gap-3 sm:px-5 sm:py-4">
                      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                        <span className="shrink-0 rounded-full bg-iudex-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-iudex-primary">
                          {deck.temaNumero !== null
                            ? `Tema ${deck.temaNumero}`
                            : "Mazo"}
                        </span>
                        <h3 className="line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-iudex-primary sm:truncate">
                          {deck.tituloVisible.replace(
                            /^Tarjetas dinámicas\s*-\s*/i,
                            "",
                          )}
                        </h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 text-xs">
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
                        ) : null}
                        <span className="font-semibold text-slate-500">
                          {deck.apartados.length} ap. · {deck.totalTarjetas}{" "}
                          tarj.
                        </span>
                        <span className="text-slate-400 transition group-open:rotate-180">
                          ▾
                        </span>
                      </div>
                    </summary>

                    <div className="border-t border-slate-100 px-5 py-4">
                      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                        {deck.apartados.map((ap) => (
                          <Link
                            key={ap.numero}
                            href={`/aula/tarjetas/${deck.id}?apartado=${ap.numero}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition hover:border-iudex-primary hover:bg-white"
                          >
                            <div className="min-w-0">
                              <p className="text-[11px] font-bold text-iudex-primary">
                                Apartado {ap.numero}
                              </p>
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {ap.titulo}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700">
                              {ap.totalTarjetas} tarj. →
                            </span>
                          </Link>
                        ))}

                        <Link
                          href={`/aula/tarjetas/${deck.id}`}
                          className="flex items-center justify-between gap-3 rounded-xl border border-iudex-primary/30 bg-iudex-primary/5 px-4 py-3 text-left transition hover:border-iudex-primary hover:bg-iudex-primary/10 md:col-span-2"
                        >
                          <div>
                            <p className="text-xs font-bold text-iudex-primary">
                              Tarjetas - Tema Completo
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Incluye los {deck.apartados.length} apartados del
                              tema en una única sesión por rondas.
                            </p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-iudex-primary px-3 py-1 text-[11px] font-bold text-white">
                            {deck.totalTarjetas} tarj. →
                          </span>
                        </Link>
                      </div>
                    </div>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
