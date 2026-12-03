import { useEffect } from "react";

import { isTypingTarget } from "@/lib/keyboard-input-guard";
import { progressMarkFromDigit } from "@/lib/progress-mark";
import { useStormBoardStore } from "@/store/storm-board-store";

/**
 * Ctrl/Cmd+1…5 — Fortschritts-Icons auf ausgewählte Karte/Konnektor setzen.
 * Haupt-App: `StormBoard` (mit Undo usw.); Embed/fsidx: `BoardEmbedShell`.
 */
export function useProgressMarkKeyboardShortcuts(enabled = true): void {
  const applyProgressMark = useStormBoardStore((s) => s.applyProgressMark);

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.metaKey && !e.ctrlKey) return;
      if (e.shiftKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;

      const progressMark = progressMarkFromDigit(e.key);
      if (!progressMark) return;

      const s = useStormBoardStore.getState();
      const hasTarget =
        s.selectedElementIds.length > 0 ||
        Boolean(s.selectedRelationId) ||
        Boolean(s.selectedConnectorId);
      if (!hasTarget) return;

      e.preventDefault();
      applyProgressMark(progressMark);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, applyProgressMark]);
}