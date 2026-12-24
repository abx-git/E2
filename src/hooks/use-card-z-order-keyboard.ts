import { useEffect } from "react";

import { cardArrowShortcutAction } from "@/lib/card-arrow-keyboard";
import {
  elementSupportsCardDisplaySize,
  resolveCardDisplaySize,
  stepCardDisplaySize,
} from "@/lib/card-display-size";
import { isTypingTarget } from "@/lib/keyboard-input-guard";
import { useStormBoardStore } from "@/store/storm-board-store";

/**
 * Shift + Pfeiltasten auf ausgewählten Karten (plain arrows scroll the page):
 * Shift+↑/↓ — Z-Ebene; Shift+←/→ — Darstellungsgröße.
 */
export function useCardZOrderKeyboardShortcuts(enabled = true): void {
  const bringElementsForward = useStormBoardStore((s) => s.bringElementsForward);
  const sendElementsBackward = useStormBoardStore((s) => s.sendElementsBackward);
  const setCardDisplaySize = useStormBoardStore((s) => s.setCardDisplaySize);

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const action = cardArrowShortcutAction(e);
      if (!action) return;
      if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return;

      const s = useStormBoardStore.getState();
      if (s.interactionMode !== "edit") return;
      if (s.relationMode) return;
      if (s.selectedElementIds.length === 0) return;

      if (action === "z-forward" || action === "z-back") {
        e.preventDefault();
        e.stopPropagation();
        if (action === "z-forward") bringElementsForward(s.selectedElementIds);
        else sendElementsBackward(s.selectedElementIds);
        return;
      }

      const targets = s.selectedElementIds
        .map((id) => s.elements.find((el) => el.id === id))
        .filter((el): el is NonNullable<typeof el> => Boolean(el))
        .filter((el) => elementSupportsCardDisplaySize(el.type));
      if (targets.length === 0) return;

      e.preventDefault();
      e.stopPropagation();
      const direction = action === "size-larger" ? 1 : -1;
      for (const el of targets) {
        const next = stepCardDisplaySize(resolveCardDisplaySize(el), direction);
        setCardDisplaySize(el.id, next);
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled, bringElementsForward, sendElementsBackward, setCardDisplaySize]);
}