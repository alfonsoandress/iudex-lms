import Link from "next/link";
import { notFound } from "next/navigation";
import {
  TeacherFlashcardDeckDetailClient,
  type TeacherFlashcardTab,
} from "@/components/profesor/TeacherFlashcardDeckDetailClient";
import { getDb } from "@/db/singleton";
import { getTeacherFlashcardDeckAnalytics } from "@/lib/admin/flashcard-results-service";
import { requirePortalSession } from "@/lib/auth/route-guard";
import {
  getFlashcardDeckDetail,
  getFlashcardSessionState,
} from "@/lib/flashcards/flashcard-service";

function parseInitialTab(
  tab?: string,
  hasSesionParam?: boolean,
): TeacherFlashcardTab {
  if (tab === "hacer" || tab === "preguntas" || tab === "sesiones") {
    return tab;
  }
  return hasSesionParam ? "hacer" : "sesiones";
}

export default async function ProfesorTarjetaDeckDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ mazoId: string }>;
  searchParams: Promise<{ apartado?: string; tab?: string; sesion?: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") return null;

  const [{ mazoId }, sp] = await Promise.all([params, searchParams]);
  const actor = {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  };

  const db = getDb();
  const [analytics, teacherDeckDetail, rawSession] = await Promise.all([
    getTeacherFlashcardDeckAnalytics(db, actor, mazoId),
    getFlashcardDeckDetail(db, actor, mazoId),
    sp.sesion
      ? getFlashcardSessionState(db, actor, sp.sesion)
      : Promise.resolve(null),
  ]);

  if (!analytics || !teacherDeckDetail) {
    notFound();
  }

  const initialSession =
    rawSession && rawSession.mazoId === mazoId
      ? {
          ...rawSession,
          inicioEn: rawSession.inicioEn.toISOString(),
          finEn: rawSession.finEn ? rawSession.finEn.toISOString() : null,
          rondas: rawSession.rondas.map((r) => ({
            ...r,
            inicioEn: r.inicioEn.toISOString(),
            finEn: r.finEn ? r.finEn.toISOString() : null,
          })),
        }
      : null;

  let fixedApartadoNumero: number | null = null;
  if (sp.apartado !== undefined) {
    const parsed = Number(sp.apartado);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      notFound();
    }
    fixedApartadoNumero = parsed;
  } else if (initialSession) {
    fixedApartadoNumero = initialSession.apartadoNumero;
  }

  const matchedApartado =
    fixedApartadoNumero !== null
      ? (analytics.mazo.apartados.find(
          (a) => a.numero === fixedApartadoNumero,
        ) ?? null)
      : null;

  if (fixedApartadoNumero !== null && !matchedApartado) {
    notFound();
  }

  const teacherScopedHistory = teacherDeckDetail.historialSesiones.filter(
    (h) => h.apartadoNumero === fixedApartadoNumero,
  );
  const teacherScopedActiveSessionId =
    teacherScopedHistory.find((h) => h.estado === "en_progreso")?.sesionId ??
    null;

  const initialTab = parseInitialTab(sp.tab, Boolean(initialSession));
  const scopeTitle = matchedApartado
    ? `Apartado ${matchedApartado.numero}. ${matchedApartado.titulo}`
    : "Tema Completo";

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
          {analytics.mazo.temaTitulo} · {scopeTitle}
        </span>
      </nav>

      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          {analytics.mazo.bloqueTitulo} · {analytics.mazo.temaTitulo} · Docente
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          {matchedApartado
            ? `Tarjetas - Apartado ${matchedApartado.numero}. ${matchedApartado.titulo}`
            : `${analytics.mazo.tituloVisible} — Tema Completo`}
        </h1>
      </header>

      <TeacherFlashcardDeckDetailClient
        initialTab={initialTab}
        fixedApartadoNumero={fixedApartadoNumero}
        fixedApartadoTitulo={matchedApartado?.titulo ?? null}
        fixedTotalTarjetas={
          matchedApartado?.totalTarjetas ?? analytics.mazo.totalTarjetas
        }
        mazo={analytics.mazo}
        resumen={analytics.resumen}
        sesiones={analytics.sesiones.map((s) => ({
          ...s,
          inicioEn: s.inicioEn.toISOString(),
          finEn: s.finEn ? s.finEn.toISOString() : null,
        }))}
        tarjetasAnalisis={analytics.tarjetasAnalisis}
        teacherDeck={teacherDeckDetail.deck}
        teacherActiveSessionId={teacherScopedActiveSessionId}
        teacherHistory={teacherScopedHistory.map((h) => ({
          ...h,
          inicioEn: h.inicioEn.toISOString(),
          finEn: h.finEn ? h.finEn.toISOString() : null,
        }))}
        teacherInitialSession={initialSession}
      />
    </main>
  );
}
