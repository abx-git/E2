import { describe, expect, it } from "vitest";

import {
  createDefaultCustomCardTypes,
  mergeCustomCardTypesMissing,
  normalizeCustomCardTypes,
  stereotypeLabel,
} from "@/lib/custom-card-types";
import { cardTypeCaption, resolveElementStyle, styleForCustomCardType } from "@/lib/element-styles";

describe("custom-card-types", () => {
  it("builds stereotype labels", () => {
    expect(stereotypeLabel("Interface")).toBe("Interface");
    expect(stereotypeLabel("  ")).toBe("Typ");
  });

  it("normalizes types and drops invalid entries", () => {
    const types = normalizeCustomCardTypes([
      { id: "a", name: " Interface ", fill: "#e0f2fe", stroke: "#7dd3fc", ink: "#0c4a6e" },
      { id: "a", name: "dup" },
      null,
      { name: "NoId", fill: "not-a-color" },
    ]);
    expect(types).toHaveLength(2);
    expect(types[0]).toMatchObject({ id: "a", name: "Interface", fill: "#e0f2fe" });
    expect(types[1]?.name).toBe("NoId");
    expect(types[1]?.fill).toMatch(/^#/);
  });

  it("merges missing custom types by id", () => {
    const base = [{ id: "a", name: "A", fill: "#fff", stroke: "#000", ink: "#111" }];
    const incoming = [
      { id: "a", name: "Other", fill: "#eee", stroke: "#000", ink: "#111" },
      { id: "b", name: "B", fill: "#ddd", stroke: "#000", ink: "#111" },
    ];
    const merged = mergeCustomCardTypesMissing(base, incoming);
    expect(merged.map((t) => t.id)).toEqual(["a", "b"]);
    expect(merged[0]?.name).toBe("A");
  });

  it("seeds default freeform types", () => {
    const seeded = createDefaultCustomCardTypes();
    expect(seeded.map((t) => t.name)).toEqual(["Concept", "Interface", "Class"]);
  });

  it("resolves element style from custom type", () => {
    const types = createDefaultCustomCardTypes();
    const iface = types.find((t) => t.name === "Interface")!;
    const style = resolveElementStyle(
      { type: "customCard", metadata: { customTypeId: iface.id } },
      types,
    );
    expect(style.fill).toBe(iface.fill);
    expect(style.shortLabel).toBe("Interface");
    expect(styleForCustomCardType(iface).label).toBe("Interface");
    expect(
      cardTypeCaption({ type: "customCard", metadata: { customTypeId: iface.id } }, types),
    ).toBe("Interface");
  });

  it("captions sticky types for the card header", () => {
    expect(cardTypeCaption({ type: "domainEvent" })).toBe("Domain Event");
    expect(cardTypeCaption({ type: "aggregate" })).toBe("Aggregate Root");
    expect(cardTypeCaption({ type: "subdomain", metadata: { subdomainKind: "supporting" } })).toBe(
      "Subdomain · Supporting",
    );
  });
});
