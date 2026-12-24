import type { ElementType, StormElement } from "@/types/storm-element";
import { cardShowsDescription, cardShowsTypeCaption } from "@/lib/card-preview";

export type CardDisplaySize = "full" | "compact" | "titleOnly";

/** Smallest → largest on-canvas density. */
export const CARD_DISPLAY_SIZE_STEPS: readonly CardDisplaySize[] = [
  "titleOnly",
  "compact",
  "full",
] as const;

const LAYOUT_REGION_TYPES = new Set<ElementType>(["swimlane", "boundedContext"]);

/** Step density toward larger (+1) or smaller (−1) display. `full` patches as `undefined`. */
export function stepCardDisplaySize(
  current: CardDisplaySize,
  direction: -1 | 1,
): CardDisplaySize | undefined {
  const index = CARD_DISPLAY_SIZE_STEPS.indexOf(current);
  const nextIndex = Math.min(
    CARD_DISPLAY_SIZE_STEPS.length - 1,
    Math.max(0, index + direction),
  );
  const next = CARD_DISPLAY_SIZE_STEPS[nextIndex] ?? "full";
  return next === "full" ? undefined : next;
}

export function elementSupportsCardDisplaySize(type: ElementType): boolean {
  return !LAYOUT_REGION_TYPES.has(type);
}

export function resolveCardDisplaySize(
  element: Pick<StormElement, "type" | "metadata">,
): CardDisplaySize {
  if (!elementSupportsCardDisplaySize(element.type)) return "full";
  const raw = element.metadata?.cardDisplaySize;
  if (raw === "compact" || raw === "titleOnly") return raw;
  return "full";
}

export function cardDisplaySizeEffective(
  element: StormElement,
  opts?: { noteCompactCollapsed?: boolean },
): CardDisplaySize {
  if (opts?.noteCompactCollapsed) return "titleOnly";
  return resolveCardDisplaySize(element);
}

export function cardShowsTypeCaptionForDisplay(
  el: StormElement,
  size: CardDisplaySize,
): boolean {
  if (size === "titleOnly") return false;
  return cardShowsTypeCaption(el);
}

export function cardShowsDescriptionForDisplay(
  el: StormElement,
  size: CardDisplaySize,
): boolean {
  if (size === "titleOnly") return false;
  return cardShowsDescription(el);
}

export function cardShowsOnCardDetailsForDisplay(
  el: StormElement,
  size: CardDisplaySize,
): boolean {
  if (size === "titleOnly") return false;
  const m = el.metadata;
  return Boolean(
    cardShowsDescription(el) ||
      m?.showAttributesOnCard ||
      m?.showMethodsOnCard ||
      m?.showWebLinksOnCard,
  );
}

export function patchCardDisplaySizeMetadata(
  metadata: StormElement["metadata"],
  cardDisplaySize: CardDisplaySize | undefined,
): StormElement["metadata"] {
  if (cardDisplaySize === undefined || cardDisplaySize === "full") {
    if (metadata?.cardDisplaySize === undefined) return metadata;
    const next = { ...metadata };
    delete next.cardDisplaySize;
    return Object.keys(next).length > 0 ? next : undefined;
  }
  return { ...metadata, cardDisplaySize };
}