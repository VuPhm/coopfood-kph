import { useCallback, useEffect, useRef, useState } from "react";
import type { Screen } from "./store-app-routes";

type LotSource = {
  id: string;
  scope: string;
  screen: "home" | "notifications";
  trigger: HTMLButtonElement;
  historyKey: number;
};

const historyField = "storeLotOverlay";

export function useStoreLotOverlay(screen: Screen, scope: string | undefined, suspended: boolean) {
  const [source, setSource] = useState<LotSource>();
  const restore = useRef<LotSource | undefined>(undefined);
  const historySequence = useRef(0);
  const leaving = useRef(false);
  const active = source?.scope === scope && source?.screen === screen ? source : undefined;

  const dismiss = useCallback((target: LotSource) => {
    leaving.current = false;
    restore.current = target;
    setSource(undefined);
  }, []);

  useEffect(() => {
    if (!active) return;
    function onPopState() {
      if (active && window.history.state?.[historyField] !== active.historyKey) dismiss(active);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [active, dismiss]);

  useEffect(() => {
    if (!source || active) return;
    if (window.history.state?.[historyField] === source.historyKey) {
      const state = { ...window.history.state };
      delete state[historyField];
      window.history.replaceState(state, "");
    }
    leaving.current = false;
    setSource(undefined);
  }, [active, source]);

  useEffect(() => {
    const target = restore.current;
    if (!target) return;
    if (target.scope !== scope || target.screen !== screen) {
      restore.current = undefined;
      return;
    }
    if (suspended || active) return;
    // Let the modal finish restoring its focus scope before focusing the source.
    const timer = window.setTimeout(() => {
      const rowSelector = target.screen === "home" ? "[data-home-date-lot]" : "[data-notification-lot]";
      const row = target.trigger.isConnected ? target.trigger :
        [...document.querySelectorAll<HTMLButtonElement>(rowSelector)].find(button =>
          (button.dataset.homeDateLot ?? button.dataset.notificationLot) === target.id);
      const inCollapsedGroup = row?.closest("details:not([open])");
      const fallback = document.querySelector<HTMLElement>("[data-lot-source-heading]");
      (row && !row.disabled && !inCollapsedGroup ? row : fallback)?.focus();
      restore.current = undefined;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [active, scope, screen, source, suspended]);

  function open(id: string, trigger: HTMLButtonElement) {
    if (!scope || suspended || active || (screen !== "home" && screen !== "notifications")) return;
    const historyKey = ++historySequence.current;
    window.history.pushState({ ...window.history.state, [historyField]: historyKey }, "");
    setSource({ id, scope, screen, trigger, historyKey });
  }

  function close() {
    if (!active || leaving.current) return;
    if (window.history.state?.[historyField] === active.historyKey) {
      leaving.current = true;
      window.history.back();
    } else {
      dismiss(active);
    }
  }

  return { activeId: active?.id, open, close };
}
