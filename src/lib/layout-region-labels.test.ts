import { describe, expect, it } from "vitest";

import { createTranslator } from "@/i18n";
import {
  defaultLayoutRegionTypeDisplayName,
  layoutRegionTypeDisplayName,
} from "@/lib/layout-region-labels";
import { patchRegionElementFromSwimlane, swimlaneToElement } from "@/lib/region-elements";

describe("layout-region-labels", () => {
  const t = createTranslator("de");

  it("uses custom type display name when set", () => {
    expect(
      layoutRegionTypeDisplayName(
        t,
        "swimlane",
        { typeDisplayName: "Sprint" },
        "eventStorming",
      ),
    ).toBe("Sprint");
  });

  it("defaults to Phase and Context outside DDD", () => {
    expect(
      layoutRegionTypeDisplayName(t, "swimlane", {}, "eventStorming"),
    ).toBe("Phase");
    expect(
      layoutRegionTypeDisplayName(t, "boundedContext", {}, "c4"),
    ).toBe("Context");
  });

  it("defaults to Swimlane and Bounded Context in DDD", () => {
    expect(
      defaultLayoutRegionTypeDisplayName(t, "swimlane", "domainDrivenDesign"),
    ).toBe("Swimlane");
    expect(
      defaultLayoutRegionTypeDisplayName(t, "boundedContext", "domainDrivenDesign"),
    ).toBe("Bounded Context");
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