import type { CustomCardType } from "@/lib/custom-card-types";
import { findCustomCardType, stereotypeLabel } from "@/lib/custom-card-types";
import { elementTypeLabel } from "@/i18n";
import type { TranslateFn } from "@/i18n/translate";
import type { ElementType } from "@/types/storm-element";

export const CUSTOM_CARD_OPTION_PREFIX = "customCard:";

export type ElementTypeSelectOption = {
  value: string;
  label: string;
};

export function encodeElementTypeOption(
  type: ElementType,
  customTypeId?: string | null,
): string {
  if (type === "customCard" && customTypeId) {
    return `${CUSTOM_CARD_OPTION_PREFIX}${customTypeId}`;
  }
  return type;
}

export function decodeElementTypeOption(value: string): {
  type: ElementType;
  customTypeId?: string;
} | null {
  if (value.startsWith(CUSTOM_CARD_OPTION_PREFIX)) {
    const customTypeId = value.slice(CUSTOM_CARD_OPTION_PREFIX.length);
    if (!customTypeId) {
      return { type: "customCard" };
    }
    return { type: "customCard", customTypeId };
  }
  return { type: value as ElementType };
}

/** Freeform: one row per view stereotype plus non-custom palette types (notes, …). */
export function freeformElementTypeSelectOptions(
  t: TranslateFn,
  paletteTypes: readonly ElementType[],
  customCardTypes: readonly CustomCardType[],
): ElementTypeSelectOption[] {
  const base = paletteTypes.filter((type) => type !== "customCard");
  const options: ElementTypeSelectOption[] = base.map((type) => ({
    value: type,
    label: elementTypeLabel(t, type),
  }));
  for (const ct of customCardTypes) {
    options.push({
      value: encodeElementTypeOption("customCard", ct.id),
      label: stereotypeLabel(ct.name),
    });
  }
  if (customCardTypes.length === 0) {
    options.push({
      value: "customCard",
      label: elementTypeLabel(t, "customCard"),
    });
  }
  return options;
}

export function elementTypeSelectOptionsForElement(
  t: TranslateFn,
  modelingMode: string,
  paletteTypes: readonly ElementType[],
  customCardTypes: readonly CustomCardType[],
  elementType: ElementType,
  customTypeId: string | undefined,
): ElementTypeSelectOption[] {
  if (modelingMode === "freeform") {
    const options = freeformElementTypeSelectOptions(t, paletteTypes, customCardTypes);
    const current = encodeElementTypeOption(elementType, customTypeId);
    if (options.some((o) => o.value === current)) return options;
    if (elementType === "customCard" && customTypeId) {
      const def = findCustomCardType([...customCardTypes], customTypeId);
      return [
        {
          value: current,
          label: def ? stereotypeLabel(def.name) : elementTypeLabel(t, "customCard"),
        },
        ...options,
      ];
    }
    if (!options.some((o) => o.value === elementType)) {
      return [{ value: elementType, label: elementTypeLabel(t, elementType) }, ...options];
    }
    return options;
  }
  const typeOptions: ElementType[] = (paletteTypes as ElementType[]).includes(elementType)
    ? [...paletteTypes]
    : [elementType, ...paletteTypes];
  return typeOptions.map((type) => ({
    value: type,
    label: elementTypeLabel(t, type),
  }));
}

export function selectedElementTypeOptionValue(
  elementType: ElementType,
  customTypeId: string | undefined,
): string {
  return encodeElementTypeOption(elementType, customTypeId);
}