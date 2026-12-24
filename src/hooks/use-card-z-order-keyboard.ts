import { useEffect } from "react";

import {
  elementSupportsCardDisplaySize,
  resolveCardDisplaySize,
  stepCardDisplaySize,
} from "@/lib/card-display-size";
import { isTypingTarget } from "@/lib/keyboard-input-guard";
import { useStormBoardStore } from "@/store/storm-board-store";

/**
 * Pfeiltasten auf ausgewählten Karten:
 * ↑/↓ — Z-Ebene (wie Kontextmenü „Eine Ebene nach vorn/hinten“)
 * ←/→ — Darstellungsgröße kleiner / größer (nur Überschrift ↔ kompakt ↔ voll)
 */
export function useCardZOrderKeyboardShortcuts(enabled = true): void {
  const bringElementsForward = useStormBoardStore((s) => s.bringElementsForward);
  const sendElementsBackward = useStormBoardStore((s) => s.sendElementsBackward);
  const setCardDisplaySize = useStormBoardStore((s) => s.setCardDisplaySize);

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const vertical = e.key === "ArrowUp" || e.key === "ArrowDown";
      const horizontal = e.key === "ArrowLeft" || e.key === "ArrowRight";
      if (!vertical && !horizontal) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (isTypingTarget(e.target)) return;

      const s = useStormBoardStore.getState();
      if (s.interactionMode !== "edit") return;
      if (s.relationMode) return;
      if (s.selectedElementIds.length === 0) return;

      if (vertical) {
        e.preventDefault();
        if (e.key === "ArrowUp") bringElementsForward(s.selectedElementIds);
        else sendElementsBackward(s.selectedElementIds);
        return;
      }

      const targets = s.selectedElementIds
        .map((id) => s.elements.find((el) => el.id === id))
        .filter((el): el is NonNullable<typeof el> => Boolean(el))
        .filter((el) => elementSupportsCardDisplaySize(el.type));
      if (targets.length === 0) return;

      e.preventDefault();
      const direction = e.key === "ArrowRight" ? 1 : -1;
      for (const el of targets) {
        const next = stepCardDisplaySize(resolveCardDisplaySize(el), direction);
        setCardDisplaySize(el.id, next);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, bringElementsForward, sendElementsBackward, setCardDisplaySize]);
}