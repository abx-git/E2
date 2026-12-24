import { describe, expect, it } from "vitest";

import {
  cardShowsOnCardDetailsForDisplay,
  elementSupportsCardDisplaySize,
  patchCardDisplaySizeMetadata,
  resolveCardDisplaySize,
  stepCardDisplaySize,
} from "@/lib/card-display-size";
import type { StormElement } from "@/types/storm-element";

const base: StormElement = {
  id: "e1",
  type: "aggregate",
  label: "Order",
  x: 0,
  y: 0,
  metadata: { showAttributesOnCard: true, attributes: ["id"] },
};

describe("card-display-size", () => {
  it("excludes layout regions", () => {
    expect(elementSupportsCardDisplaySize("swimlane")).toBe(false);
    expect(elementSupportsCardDisplaySize("aggregate")).toBe(true);
  });

  it("defaults to full", () => {
    expect(resolveCardDisplaySize(base)).toBe("full");
    expect(resolveCardDisplaySize({ ...base, metadata: { cardDisplaySize: "compact" } })).toBe(
      "compact",
    );
  });

  it("titleOnly hides on-card detail blocks", () => {
    expect(cardShowsOnCardDetailsForDisplay(base, "titleOnly")).toBe(false);
    expect(cardShowsOnCardDetailsForDisplay(base, "compact")).toBe(true);
  });

  it("steps display size", () => {
    expect(stepCardDisplaySize("full", -1)).toBe("compact");
    expect(stepCardDisplaySize("compact", 1)).toBeUndefined();
    expect(stepCardDisplaySize("titleOnly", -1)).toBe("titleOnly");
  });

  it("patches metadata", () => {
    expect(patchCardDisplaySizeMetadata({ cardDisplaySize: "compact" }, undefined)).toBeUndefined();
    expect(patchCardDisplaySizeMetadata(undefined, "titleOnly")).toEqual({
      cardDisplaySize: "titleOnly",
    });
    expect(patchCardDisplaySizeMetadata({ noteColor: "cream" }, "full")).toEqual({
      noteColor: "cream",
    });
  });
});