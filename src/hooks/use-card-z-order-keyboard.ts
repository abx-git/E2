import { useEffect } from "react";

import { isTypingTarget } from "@/lib/keyboard-input-guard";
import { useStormBoardStore } from "@/store/storm-board-store";

/**
 * ArrowUp / ArrowDown — eine Ebene vor/hinter bei ausgewählten Karten.
 * Entspricht Kontextmenü „Eine Ebene nach vorn/hinten“.
 */
export function useCardZOrderKeyboardShortcuts(enabled = true): void {
  const bringElementsForward = useStormBoardStore((s) => s.bringElementsForward);
  const sendElementsBackward = useStormBoardStore((s) => s.sendElementsBackward);

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (isTypingTarget(e.target)) return;

      const s = useStormBoardStore.getState();
      if (s.interactionMode !== "edit") return;
      if (s.relationMode) return;
      if (s.selectedElementIds.length === 0) return;

      e.preventDefault();
      if (e.key === "ArrowUp") bringElementsForward(s.selectedElementIds);
      else sendElementsBackward(s.selectedElementIds);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, bringElementsForward, sendElementsBackward]);
}