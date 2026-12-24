export type CardArrowShortcutAction =
  | "z-forward"
  | "z-back"
  | "size-larger"
  | "size-smaller";

/** Shift + arrow keys (avoids browser scroll / focus on plain arrows). */
export function cardArrowShortcutAction(
  e: Pick<KeyboardEvent, "key" | "shiftKey" | "metaKey" | "ctrlKey" | "altKey">,
): CardArrowShortcutAction | null {
  if (!e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return null;
  switch (e.key) {
    case "ArrowUp":
      return "z-forward";
    case "ArrowDown":
      return "z-back";
    case "ArrowRight":
      return "size-larger";
    case "ArrowLeft":
      return "size-smaller";
    default:
      return null;
  }
}