import { describe, expect, it } from "vitest";

import { createTranslator } from "@/i18n";
import { layoutRegionTypeDisplayName } from "@/lib/layout-region-labels";
import { patchRegionElementFromSwimlane, swimlaneToElement } from "@/lib/region-elements";

describe("layout-region-labels", () => {
  const t = createTranslator("de");

  it("uses custom type display name when set", () => {
    expect(
      layoutRegionTypeDisplayName(t, "swimlane", { typeDisplayName: "Phase" }),
    ).toBe("Phase");
  });

  it("falls back to locale type label", () => {
    expect(layoutRegionTypeDisplayName(t, "boundedContext", {})).toBe("Bounded Context");
  });

  it("persists on swimlane element metadata", () => {
    const el = swimlaneToElement({
      id: "l1",
      label: "A",
      typeDisplayName: "Schritt",
      x: 0,
      y: 0,
      width: 100,
      height: 80,
    });
    expect(el.metadata?.regionTypeDisplayName).toBe("Schritt");
    const patched = patchRegionElementFromSwimlane(el, { typeDisplayName: "  Etappe  " });
    expect(patched.metadata?.regionTypeDisplayName).toBe("Etappe");
  });
});