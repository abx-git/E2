import type { ElementMetadata, StormElement } from "@/types/storm-element";

/** `standard` = bisherige Notiz (voller Rand). `draft` = Entwurfs-Notiz (gestrichelt). */
export type NoteVariant = "standard" | "draft";

export function resolveNoteVariant(
  metadata: ElementMetadata | undefined,
): NoteVariant {
  return metadata?.noteVariant === "draft" ? "draft" : "standard";
}

export function isDraftNote(
  element: Pick<StormElement, "type" | "metadata">,
): boolean {
  return element.type === "note" && element.metadata?.noteVariant === "draft";
}

/** Notiz ohne gespeicherte Variante — bisheriges Erscheinungsbild (gestrichelter Rand). */
export function isLegacyDefaultNote(
  element: Pick<StormElement, "type" | "metadata">,
): boolean {
  return element.type === "note" && element.metadata?.noteVariant === undefined;
}

export function patchNoteVariantMetadata(
  metadata: ElementMetadata | undefined,
  noteVariant: NoteVariant,
): ElementMetadata {
  if (noteVariant === "standard") {
    if (metadata?.noteVariant === undefined) return metadata ?? {};
    const next = { ...metadata };
    delete next.noteVariant;
    return Object.keys(next).length > 0 ? next : {};
  }
  return { ...metadata, noteVariant: "draft" };
}