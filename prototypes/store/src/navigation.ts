import { useLayoutEffect, useRef, useState } from "react";

export const pages = ["home", "kph", "history", "shelf", "date", "attention", "reports"] as const;
export type Page = typeof pages[number];
export type Overlay = { kind: "shelf" | "review" } | { kind: "record" | "lot" | "report"; id: string };
export type Route = { page: Page; overlay?: Overlay };

type Visit = { key: string; route: Route; canPopOverlay: boolean };
type Position = { y: number; focus?: string };

function readRoute(): Route {
  const [page, kind, id] = window.location.hash.slice(1).split("/");
  if (!pages.includes(page as Page)) return { page: "home" };
  if (page === "kph" && (kind === "shelf" || kind === "review")) return { page, overlay: { kind } };
  if (page === "history" && kind === "record" && id) return { page, overlay: { kind, id } };
  if ((page === "date" || page === "attention") && kind === "lot" && id) return { page, overlay: { kind, id } };
  if (page === "reports" && kind === "report" && id) return { page, overlay: { kind, id } };
  return { page: page as Page };
}

export function href(route: Route) {
  const overlay = route.overlay;
  return "#" + route.page + (overlay ? "/" + overlay.kind + ("id" in overlay ? "/" + overlay.id : "") : "");
}

export function useNavigation() {
  const [current, setCurrent] = useState<Visit>(() => ({ key: crypto.randomUUID(), route: readRoute(), canPopOverlay: false }));
  const visit = useRef(current);
  const positions = useRef(new Map<string, Position>());
  const editFocus = useRef<string | undefined>(undefined);

  function capture(from: Visit, focus?: string) {
    if (from.route.overlay) return;
    const id = focus || document.activeElement?.id;
    positions.current.set(from.key, { y: window.scrollY, focus: id || undefined });
  }

  function publish(next: Visit) {
    visit.current = next;
    setCurrent(next);
  }

  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    window.history.replaceState(visit.current, "");
    function pop(event: PopStateEvent) {
      capture(visit.current);
      const route = readRoute();
      const state = event.state as Visit | undefined;
      if (state?.key && state.route && href(state.route) === href(route)) publish(state);
      else publish({ key: crypto.randomUUID(), route, canPopOverlay: false });
    }
    window.addEventListener("popstate", pop);
    return () => {
      window.history.scrollRestoration = previousRestoration;
      window.removeEventListener("popstate", pop);
    };
  }, []);

  useLayoutEffect(() => {
    if (current.route.overlay) return;
    const frame = requestAnimationFrame(() => {
      const saved = positions.current.get(current.key);
      const requested = editFocus.current;
      editFocus.current = undefined;
      const targetId = requested || saved?.focus;
      const preferred = targetId ? document.getElementById(targetId) : null;
      const usable = preferred && preferred.getClientRects().length > 0 && !preferred.matches(":disabled");
      const fallback = document.getElementById(current.route.page === "history" && targetId ? "history-filter" : "page-" + current.route.page);
      window.scrollTo(0, saved?.y || 0);
      (usable ? preferred : fallback)?.focus({ preventScroll: true });
      if ((requested || (targetId && !usable)) && (usable ? preferred : fallback)) {
        (usable ? preferred : fallback)?.scrollIntoView({ block: "nearest" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [current]);

  function navigate(route: Route, op: { replace?: boolean; opener?: string; focus?: string } = {}) {
    if (href(visit.current.route) === href(route)) return;
    capture(visit.current, op.opener);
    const next: Visit = { route, key: crypto.randomUUID(), canPopOverlay: Boolean(route.overlay) && !op.replace };
    if (op.replace) window.history.replaceState(next, "", href(route));
    else window.history.pushState(next, "", href(route));
    if (op.focus) positions.current.set(next.key, { y: 0, focus: op.focus });
    publish(next);
  }

  function close(focus?: string, replacementFocus?: string) {
    const { route, canPopOverlay } = visit.current;
    editFocus.current = focus;
    if (canPopOverlay) window.history.back();
    else navigate({ page: route.page }, { replace: true, focus: replacementFocus || focus });
  }

  return { route: current.route, navigate, close };
}
