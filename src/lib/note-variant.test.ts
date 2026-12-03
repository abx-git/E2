import { describe, expect, it } from "vitest";
import {
  isDraftNote,
  isLegacyDefaultNote,
  patchNoteVariantMetadata,
} from "@/lib/note-variant";
import type { StormElement } from "@/types/storm-element";

const base: Pick<StormElement, "type" | "metadata"> = {
  type: "note",
  metadata: { noteColor: "cream" },
};

describe("note-variant", () => {
  it("erkennt Entwurfs-Notizen", () => {
    expect(isDraftNote({ ...base, metadata: { noteVariant: "draft" } })).toBe(true);
    expect(isDraftNote(base)).toBe(false);
  });

  it("lässt bestehende Notizen ohne Feld unverändert", () => {
    expect(isLegacyDefaultNote(base)).toBe(true);
    expect(isLegacyDefaultNote({ ...base, metadata: { noteVariant: "draft" } })).toBe(false);
  });

  it("setzt und löscht noteVariant in Metadaten", () => {
    expect(patchNoteVariantMetadata(base.metadata, "draft").noteVariant).toBe("draft");
    expect(patchNoteVariantMetadata({ noteVariant: "draft" }, "standard").noteVariant).toBeUndefined();
  });
});