import { elementTypeLabel } from "@/i18n";
import type { MessageKey } from "@/i18n/types";
import type { TranslateFn } from "@/i18n/translate";
import type { LayoutRegionElementType } from "@/lib/region-elements";
import type { ModelingMode } from "@/types/storm-element";
import { normalizeModelingMode } from "@/types/storm-element";

export type LayoutRegionLabelSource = {
  typeDisplayName?: string;
};

export function isDddModelingMode(mode: ModelingMode): boolean {
  return normalizeModelingMode(mode) === "domainDrivenDesign";
}

const NON_DDD_DEFAULT_KEY: Record<
  LayoutRegionElementType,
  MessageKey
> = {
  swimlane: "layoutRegion.defaultTypeDisplayName.swimlane",
  boundedContext: "layoutRegion.defaultTypeDisplayName.boundedContext",
};

/** Default type caption when the user has not set `typeDisplayName`. */
export function defaultLayoutRegionTypeDisplayName(
  t: TranslateFn,
  kind: LayoutRegionElementType,
  modelingMode: ModelingMode,
): string {
  if (isDddModelingMode(modelingMode)) {
    return elementTypeLabel(t, kind);
  }
  return t(NON_DDD_DEFAULT_KEY[kind]);
}

/** User-visible type caption for a swimlane or bounded context (instance label is separate). */
export function layoutRegionTypeDisplayName(
  t: TranslateFn,
  kind: LayoutRegionElementType,
  region: LayoutRegionLabelSource | null | undefined,
  modelingMode: ModelingMode,
): string {
  const custom = region?.typeDisplayName?.trim();
  if (custom) return custom;
  return defaultLayoutRegionTypeDisplayName(t, kind, modelingMode);
}