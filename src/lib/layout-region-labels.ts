import { elementTypeLabel, type TranslateFn } from "@/i18n";
import type { LayoutRegionElementType } from "@/lib/region-elements";

export type LayoutRegionLabelSource = {
  typeDisplayName?: string;
};

/** User-visible type caption for a swimlane or bounded context (instance label is separate). */
export function layoutRegionTypeDisplayName(
  t: TranslateFn,
  kind: LayoutRegionElementType,
  region?: LayoutRegionLabelSource | null,
): string {
  const custom = region?.typeDisplayName?.trim();
  if (custom) return custom;
  return elementTypeLabel(t, kind);
}