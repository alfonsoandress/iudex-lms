"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { BrandLogo } from "./BrandLogo";
import { ThemeToggle } from "./ThemeToggle";

export interface TopNavItem {
  href: string;
  label: string;
}

export type MobileNavIconKind =
  | "home"
  | "folder"
  | "cards"
  | "calendar"
  | "chat"
  | "megaphone"
  | "chart"
  | "users"
  | "pdf";

export interface MobileBottomNavItem {
  href: string;
  label: string;
  icon: MobileNavIconKind;
  matchPrefix?: string;
}

export interface MoodleTopShellProps {
  portalTitle: string;
  homeHref: string;
  userName: string;
  navItems: TopNavItem[];
  drawerExtraLinks?: TopNavItem[];
  mobileQuickNav?: MobileBottomNavItem[];
  academyEmail: string;
  telegramContactUrl: string;
  rightExtra?: ReactNode;
  floatingAction?: ReactNode;
  children: ReactNode;
}

function MobileNavIcon({ kind }: { kind: MobileNavIconKind }) {
  const cls = "h-5 w-5 shrink-0";
  switch (kind) {
    case "home":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5.25 9.75V20a1 1 0 0 0 1 1h4.25v-6h3v6h4.25a1 1 0 0 0 1-1V9.75" />
        </svg>
      );
    case "folder":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <path d="M3 6.75A2.25 2.25 0 0 1 5.25 4.5h4.34a2.25 2.25 0 0 1 1.76.85l1.05 1.3a2.25 2.25 0 0 0 1.76.85h4.59A2.25 2.25 0 0 1 21 9.75v7.5A2.25 2.25 0 0 1 18.75 19.5H5.25A2.25 2.25 0 0 1 3 17.25v-10.5Z" />
        </svg>
      );
    case "cards":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <rect x="3" y="7" width="15" height="12" rx="2" />
          <path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1" />
          <path d="M7.5 12h6" />
          <path d="M7.5 15h3.5" />
        </svg>
      );
    case "calendar":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <rect x="3" y="4.5" width="18" height="16.5" rx="2.25" />
          <path d="M8 2.5v4M16 2.5v4M3 9.5h18" />
        </svg>
      );
    case "chat":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <path d="M4.5 6.75A2.25 2.25 0 0 1 6.75 4.5h10.5a2.25 2.25 0 0 1 2.25 2.25v7.5a2.25 2.25 0 0 1-2.25 2.25H10l-4.25 3v-3H6.75a2.25 2.25 0 0 1-2.25-2.25v-7.5Z" />
        </svg>
      );
    case "megaphone":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <path d="m3 11 18-5v12L3 13v-2Z" />
          <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
        </svg>
      );
    case "chart":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <path d="M4 19.5h16" />
          <path d="M7 16v-5" />
          <path d="M12 16V7" />
          <path d="M17 16v-8" />
        </svg>
      );
    case "users":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <path d="M16 20v-1.5a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V20" />
          <circle cx="9" cy="7.5" r="3.5" />
          <path d="M22 20v-1.5a4 4 0 0 0-3-3.85" />
          <path d="M16 4.15a3.5 3.5 0 0 1 0 6.7" />
        </svg>
      );
    case "pdf":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <path d="M14 2.75H6.75A2.25 2.25 0 0 0 4.5 5v14a2.25 2.25 0 0 0 2.25 2.25h10.5A2.25 2.25 0 0 0 19.5 19V8.25L14 2.75Z" />
          <path d="M14 2.75V8.25h5.5" />
        </svg>
      );
  }
}

/**
 * Active-responsive institutional portal shell used across student and teacher portals.
 * - Desktop (lg+): Clean top navigation bar + 3-column institutional footer.
 * - Mobile / Tablet (< lg): Compact sticky header + swipeable native <dialog>
 *   navigation drawer + persistent thumb-friendly mobile bottom navigation bar.
 */
export function MoodleTopShell({
  portalTitle,
  homeHref,
  userName,
  navItems,
  drawerExtraLinks = [],
  mobileQuickNav = [],
  academyEmail,
  telegramContactUrl,
  rightExtra,
  floatingAction,
  children,
}: MoodleTopShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerId = useId();

  const drawerRef = useRef<HTMLDialogElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const hasOpenedOnceRef = useRef(false);

  const isNavItemActive = useCallback(
    (href: string, matchPrefix?: string) => {
      if (href.includes("#")) return false;
      if (matchPrefix) {
        return pathname.startsWith(matchPrefix);
      }
      const baseHref = href.split("#")[0] || homeHref;
      return href === homeHref
        ? pathname === homeHref
        : pathname.startsWith(baseHref);
    },
    [homeHref, pathname],
  );

  const openDrawer = useCallback(async () => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    if (!drawer || !scroller) return;

    hasOpenedOnceRef.current = false;

    if (!drawer.open) {
      drawer.showModal();
    }

    const supportsInitialTarget =
      typeof CSS !== "undefined" &&
      CSS.supports("scroll-initial-target", "nearest");

    if (!supportsInitialTarget) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: "instant" });
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    }

    setDrawerOpen(true);
    scroller.scrollTo({ left: 0, behavior: "auto" });
  }, []);

  const closeDrawer = useCallback((instant = false) => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    if (!drawer || !drawer.open) return;

    if (instant || !scroller || !hasOpenedOnceRef.current) {
      hasOpenedOnceRef.current = false;
      drawer.close();
      setDrawerOpen(false);
      return;
    }

    scroller.scrollTo({ left: scroller.offsetWidth, behavior: "auto" });
  }, []);

  // Wire up native IntersectionObserver + scroll-driven backdrop fallback
  // for the swipeable mobile navigation drawer (Modern Web Guidance).
  useEffect(() => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!drawer || !scroller || !sheet) return;

    const visibleThreshold = 1 / Math.max(window.innerWidth, 320);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry || !drawer.open) return;
        if (entry.intersectionRatio >= 0.9) {
          hasOpenedOnceRef.current = true;
          setDrawerOpen(true);
        } else if (
          entry.intersectionRatio < visibleThreshold &&
          hasOpenedOnceRef.current
        ) {
          hasOpenedOnceRef.current = false;
          drawer.close();
          setDrawerOpen(false);
        }
      },
      { root: drawer, threshold: [visibleThreshold, 0.9, 1] },
    );
    observer.observe(sheet);

    const handleCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeDrawer();
      } else {
        setDrawerOpen(false);
      }
    };
    drawer.addEventListener("cancel", handleCancel);

    const supportsScrollTimeline =
      typeof CSS !== "undefined" && CSS.supports("animation-timeline: scroll()");

    let removeScrollListener: (() => void) | undefined;
    if (!supportsScrollTimeline) {
      const syncBackdrop = () => {
        const sheetWidth = sheet.offsetWidth || 1;
        const ratio = Math.max(
          0,
          Math.min(1, 1 - scroller.scrollLeft / sheetWidth),
        );
        drawer.style.setProperty("--drawer-backdrop", String(ratio));
      };
      scroller.addEventListener("scroll", syncBackdrop, { passive: true });
      removeScrollListener = () =>
        scroller.removeEventListener("scroll", syncBackdrop);
    }

    return () => {
      observer.disconnect();
      drawer.removeEventListener("cancel", handleCancel);
      removeScrollListener?.();
    };
  }, [closeDrawer]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    closeDrawer(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/");
    }
  }

  const hasBottomNav = mobileQuickNav.length > 0;

  return (
    <div className="flex min-h-dvh flex-col bg-iudex-surface text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-iudex-sidebar pt-[env(safe-area-inset-top,0px)] text-slate-100 shadow-sm print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:py-3">
          <div className="flex min-w-0 items-center gap-3 lg:gap-6">
            {/* Mobile & tablet drawer trigger */}
            <button
              type="button"
              onClick={() => void openDrawer()}
              aria-label="Abrir menú de navegación"
              aria-expanded={drawerOpen}
              aria-controls={drawerId}
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-800/70 text-slate-100 transition hover:bg-slate-800 hover:text-white lg:hidden"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
              >
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
            </button>

            <Link
              href={homeHref}
              className="flex min-w-0 items-center gap-2.5"
            >
              <BrandLogo size="md" />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-bold text-white">
                  IUDEX Academia
                </p>
                <p className="truncate text-[11px] text-iudex-accent">
                  {portalTitle}
                </p>
              </div>
            </Link>

            {/* Desktop inline navigation */}
            <nav
              aria-label={`Menú de ${portalTitle}`}
              className="hidden flex-wrap items-center gap-1 lg:flex"
            >
              {navItems.map((item) => {
                const isActive = isNavItemActive(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-iudex-primary text-white"
                        : "text-slate-200 hover:bg-slate-800 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            {rightExtra}

            <ThemeToggle />

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="hidden h-8 cursor-pointer items-center justify-center rounded-lg border border-slate-700 px-3 text-xs font-medium leading-none text-slate-200 transition-colors hover:bg-slate-800 hover:text-white disabled:opacity-50 lg:inline-flex"
            >
              {loggingOut ? "Saliendo..." : "Cerrar sesión"}
            </button>
          </div>
        </div>
      </header>

      {/* Swipeable native <dialog> mobile navigation drawer */}
      <dialog
        ref={drawerRef}
        id={drawerId}
        aria-label={`Navegación de ${portalTitle}`}
        onClick={(event) => {
          if (
            sheetRef.current &&
            !sheetRef.current.contains(event.target as Node)
          ) {
            closeDrawer();
          }
        }}
        className="iudex-nav-drawer print:hidden"
      >
        <div ref={scrollerRef} className="iudex-nav-drawer-scroller">
          <nav ref={sheetRef} className="iudex-nav-drawer-sheet">
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
              <Link
                href={homeHref}
                onClick={() => closeDrawer(true)}
                className="flex min-w-0 items-center gap-2.5"
              >
                <BrandLogo size="sm" />
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-sm font-bold text-white">
                    IUDEX Academia
                  </p>
                  <p className="truncate text-[11px] text-iudex-accent">
                    {portalTitle}
                  </p>
                </div>
              </Link>

              <button
                type="button"
                autoFocus
                onClick={() => closeDrawer()}
                aria-label="Cerrar menú de navegación"
                className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-700 text-slate-200 transition hover:bg-slate-800 hover:text-white"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-5 w-5"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="border-b border-slate-800/80 bg-slate-900/50 px-5 py-3">
              <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Sesión activa
              </p>
              <p className="mt-0.5 truncate text-xs font-semibold text-white">
                {userName}
              </p>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
              <div>
                <p className="px-3 text-[10px] font-semibold tracking-wider text-iudex-accent uppercase">
                  Secciones principales
                </p>
                <ul className="mt-2 space-y-1">
                  {navItems.map((item) => {
                    const isActive = isNavItemActive(item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={isActive ? "page" : undefined}
                          onClick={() => closeDrawer(true)}
                          className={`flex min-h-11 items-center rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                            isActive
                              ? "bg-iudex-primary font-semibold text-white"
                              : "text-slate-200 hover:bg-slate-800 hover:text-white"
                          }`}
                        >
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {drawerExtraLinks.length > 0 ? (
                <div>
                  <p className="px-3 text-[10px] font-semibold tracking-wider text-iudex-accent uppercase">
                    Accesos directos
                  </p>
                  <ul className="mt-2 space-y-1">
                    {drawerExtraLinks.map((item) => {
                      const isActive = isNavItemActive(item.href);
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            aria-current={isActive ? "page" : undefined}
                            onClick={() => closeDrawer(true)}
                            className={`flex min-h-11 items-center rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                              isActive
                                ? "bg-iudex-primary font-semibold text-white"
                                : "text-slate-200 hover:bg-slate-800 hover:text-white"
                            }`}
                          >
                            {item.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>

            <div className="border-t border-slate-800 px-4 pt-3">
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
              >
                {loggingOut ? "Saliendo..." : "Cerrar sesión"}
              </button>
            </div>
          </nav>
        </div>
      </dialog>

      <div className="flex flex-1 flex-col">
        <div
          className={`mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-8 ${
            hasBottomNav ? "pb-24 md:pb-8" : ""
          }`}
        >
          {children}
        </div>
        {floatingAction ? (
          <div className="pointer-events-none sticky bottom-6 z-40 mr-6 mb-6 ml-auto hidden w-fit md:block print:hidden">
            {floatingAction}
          </div>
        ) : null}
      </div>

      <footer
        className={`${floatingAction ? "" : "mt-8 sm:mt-10"} border-t border-slate-800 bg-iudex-sidebar text-slate-300 ${
          hasBottomNav ? "pb-20 md:pb-0" : ""
        } print:hidden`}
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-7 sm:px-6 md:flex-row md:items-start md:justify-between">
          <div className="md:max-w-xs">
            <div className="flex h-7 items-center gap-2.5">
              <BrandLogo size="sm" />
              <p className="text-sm font-bold text-white">IUDEX Academia</p>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Preparación cerrada y personalizada para Auxilio Judicial y
              Tramitación Procesal.
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-iudex-accent">
              {portalTitle}
            </p>
          </div>

          <div>
            <div className="flex h-7 items-center">
              <h2 className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Navegación
              </h2>
            </div>
            <ul
              className={
                navItems.length > 3
                  ? "mt-3 grid grid-cols-2 gap-x-10 gap-y-2 text-xs"
                  : "mt-3 space-y-2 text-xs"
              }
            >
              {navItems.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-slate-300 transition hover:text-white hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="flex h-7 items-center">
              <h2 className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Contacto y legal
              </h2>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <a
                  href={`mailto:${academyEmail}`}
                  className="text-slate-300 transition hover:text-white hover:underline"
                >
                  {academyEmail}
                </a>
              </li>
              <li>
                <a
                  href={telegramContactUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-300 transition hover:text-white hover:underline"
                >
                  Canal / Contacto Telegram
                </a>
              </li>
              <li>
                <Link
                  href="/privacidad"
                  className="text-slate-300 transition hover:text-white hover:underline"
                >
                  Política de Privacidad y RGPD
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800/80 px-4 py-3.5 sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <p>
              © {new Date().getFullYear()} IUDEX Academia · Material protegido ·
              Sesión activa como{" "}
              <strong className="text-slate-200">{userName}</strong>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Desarrollado por{" "}
                <strong className="font-semibold text-slate-200">
                  @alfonsoandress_
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <a
                href="https://www.linkedin.com/in/alfonso-andr%C3%A9s-gim%C3%A9nez-s%C3%A1nchez"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-300 transition hover:text-white hover:underline"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
                </svg>
                LinkedIn
              </a>
              <a
                href="https://github.com/alfonsoandress/iudex-lms"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-300 transition hover:text-white hover:underline"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                >
                  <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2Z" />
                </svg>
                GitHub
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile bottom quick-navigation dock (active responsive, safe-area aware) */}
      {hasBottomNav ? (
        <nav
          aria-label={`Acceso rápido móvil de ${portalTitle}`}
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-iudex-sidebar/95 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom,0px))] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] text-slate-200 shadow-lg backdrop-blur-md md:hidden print:hidden"
        >
          <ul
            className="mx-auto grid max-w-lg"
            style={{
              gridTemplateColumns: `repeat(${mobileQuickNav.length}, minmax(0, 1fr))`,
            }}
          >
            {mobileQuickNav.map((item) => {
              const active = isNavItemActive(item.href, item.matchPrefix);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] font-semibold transition-colors ${
                      active
                        ? "text-iudex-accent"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-iudex-accent"
                      />
                    ) : null}
                    <MobileNavIcon kind={item.icon} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
