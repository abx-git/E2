import { describe, expect, it } from "vitest";

import {
  extractClipboardPayload,
  mergeClipboardCustomTypesIntoView,
  remapClipboardForPaste,
  selectionCentroid,
  takeIdsFromClipboard,
} from "@/lib/board-clipboard";
import type { CustomCardType } from "@/lib/custom-card-types";
import type { BoundedContext, StormElement, Swimlane } from "@/types/storm-element";
import type { ContextRelation, StormRelation } from "@/types/storm-relation";

const elements: StormElement[] = [
  {
    id: "a",
    type: "domainEvent",
    label: "A",
    x: 10,
    y: 10,
    width: 100,
    height: 50,
    boundedContextId: "bc1",
  },
  { id: "b", type: "command", label: "B", x: 200, y: 0, width: 100, height: 50 },
  { id: "c", type: "actor", label: "C", x: 400, y: 0, width: 80, height: 40 },
];

const relations: StormRelation[] = [
  { id: "r1", type: "triggers", sourceId: "b", targetId: "a" },
  { id: "r2", type: "executedBy", sourceId: "b", targetId: "c" },
];

const swimlanes: Swimlane[] = [
  { id: "l1", label: "Lane", x: 0, y: 0, width: 400, height: 120 },
];

const boundedContexts: BoundedContext[] = [
  { id: "bc1", label: "BC", x: 0, y: 0, width: 180, height: 120 },
  { id: "bc2", label: "BC2", x: 300, y: 0, width: 160, height: 100 },
];

const contextRelations: ContextRelation[] = [
  { id: "cr1", sourceContextId: "bc1", targetContextId: "bc2", type: "sharedKernel" },
];

describe("board-clipboard", () => {
  it("extracts selection and only internal relations", () => {
    const payload = extractClipboardPayload(elements, relations, ["a", "b"]);
    expect(payload).not.toBeNull();
    expect(payload!.elements.map((e) => e.id).sort()).toEqual(["a", "b"]);
    expect(payload!.relations).toHaveLength(1);
    expect(payload!.relations[0]!.id).toBe("r1");
    expect(payload!.elements.every((e) => e.swimlaneId === undefined)).toBe(true);
    expect(payload!.elements.find((e) => e.id === "a")!.boundedContextId).toBeUndefined();
    expect(payload!.swimlanes).toEqual([]);
    expect(payload!.boundedContexts).toEqual([]);
  });

  it("keeps region refs when the region is also copied", () => {
    const payload = extractClipboardPayload(
      elements,
      relations,
      { elementIds: ["a"], boundedContextIds: ["bc1"] },
      swimlanes,
      boundedContexts,
      contextRelations,
    );
    expect(payload).not.toBeNull();
    expect(payload!.boundedContexts.map((b) => b.id)).toEqual(["bc1"]);
    expect(payload!.elements[0]!.boundedContextId).toBe("bc1");
    expect(payload!.contextRelations).toHaveLength(0);
  });

  it("copies swimlanes and context relations with both BCs", () => {
    const payload = extractClipboardPayload(
      elements,
      relations,
      { swimlaneIds: ["l1"], boundedContextIds: ["bc1", "bc2"] },
      swimlanes,
      boundedContexts,
      contextRelations,
    );
    expect(payload).not.toBeNull();
    expect(payload!.swimlanes.map((l) => l.id)).toEqual(["l1"]);
    expect(payload!.boundedContexts.map((b) => b.id).sort()).toEqual(["bc1", "bc2"]);
    expect(payload!.contextRelations).toHaveLength(1);
    expect(payload!.elements).toHaveLength(0);
  });

  it("remaps ids and offsets to paste target", () => {
    const payload = extractClipboardPayload(elements, relations, ["a", "b"])!;
    const remapped = remapClipboardForPaste(payload, 1000, 500);
    expect(remapped.elements).toHaveLength(2);
    expect(remapped.newIds).toHaveLength(2);
    expect(remapped.newIds.every((id) => !["a", "b"].includes(id))).toBe(true);
    expect(remapped.relations).toHaveLength(1);
    expect(remapped.relations[0]!.sourceId).toBe(remapped.elements.find((e) => e.label === "B")!.id);
    expect(remapped.relations[0]!.targetId).toBe(remapped.elements.find((e) => e.label === "A")!.id);

    const c = selectionCentroid(remapped.elements);
    expect(c.x).toBeCloseTo(1000, 5);
    expect(c.y).toBeCloseTo(500, 5);
  });

  it("remaps region ids and preserves element containment refs", () => {
    const payload = extractClipboardPayload(
      elements,
      relations,
      { elementIds: ["a"], boundedContextIds: ["bc1"] },
      swimlanes,
      boundedContexts,
    )!;
    const remapped = remapClipboardForPaste(payload, payload.originX + 50, payload.originY + 20);
    expect(remapped.boundedContexts).toHaveLength(1);
    expect(remapped.newBoundedContextIds[0]).not.toBe("bc1");
    expect(remapped.elements[0]!.boundedContextId).toBe(remapped.newBoundedContextIds[0]);
    expect(remapped.boundedContexts[0]!.x).toBe(boundedContexts[0]!.x + 50);
  });

  it("keeps aggregateId when Aggregate Root is also copied and remaps it", () => {
    const withAgg: StormElement[] = [
      {
        id: "agg",
        type: "aggregate",
        label: "Order",
        x: 0,
        y: 0,
        width: 280,
        height: 200,
      },
      {
        id: "ent",
        type: "entity",
        label: "LineItem",
        x: 40,
        y: 40,
        width: 100,
        height: 50,
        aggregateId: "agg",
      },
    ];
    const alone = extractClipboardPayload(withAgg, [], ["ent"]);
    expect(alone!.elements[0]!.aggregateId).toBeUndefined();

    const together = extractClipboardPayload(withAgg, [], ["agg", "ent"])!;
    expect(together.elements.find((e) => e.id === "ent")!.aggregateId).toBe("agg");

    const remapped = remapClipboardForPaste(together, together.originX + 10, together.originY + 10);
    const newAgg = remapped.elements.find((e) => e.type === "aggregate")!;
    const newEnt = remapped.elements.find((e) => e.type === "entity")!;
    expect(newAgg.id).not.toBe("agg");
    expect(newEnt.aggregateId).toBe(newAgg.id);
  });

  it("carries freeform custom card stereotypes on copy", () => {
    const types: CustomCardType[] = [
      { id: "ct1", name: "Port", fill: "#e0f2fe", stroke: "#7dd3fc", ink: "#0c4a6e" },
      { id: "ct2", name: "Unused", fill: "#fff", stroke: "#000", ink: "#111" },
    ];
    const freeformEls: StormElement[] = [
      {
        id: "card",
        type: "customCard",
        label: "API",
        x: 0,
        y: 0,
        width: 120,
        height: 64,
        metadata: { customTypeId: "ct1" },
      },
    ];
    const payload = extractClipboardPayload(
      freeformEls,
      [],
      ["card"],
      [],
      [],
      [],
      types,
    );
    expect(payload!.customCardTypes).toHaveLength(1);
    expect(payload!.customCardTypes![0]!.id).toBe("ct1");

    const targetTypes: CustomCardType[] = [
      { id: "other", name: "Local", fill: "#eee", stroke: "#000", ink: "#111" },
    ];
    const merged = mergeClipboardCustomTypesIntoView(targetTypes, payload!);
    expect(merged.map((t) => t.id).sort()).toEqual(["ct1", "other"]);
  });

  it("keeps subdomainId when Subdomain is also copied and remaps it", () => {
    const withSub: StormElement[] = [
      {
        id: "sub",
        type: "subdomain",
        label: "Sales",
        x: 0,
        y: 0,
        width: 320,
        height: 240,
        metadata: { subdomainKind: "core" },
      },
      {
        id: "agg",
        type: "aggregate",
        label: "Order",
        x: 40,
        y: 40,
        width: 140,
        height: 100,
        subdomainId: "sub",
      },
    ];
    const alone = extractClipboardPayload(withSub, [], ["agg"]);
    expect(alone!.elements[0]!.subdomainId).toBeUndefined();

    const together = extractClipboardPayload(withSub, [], ["sub", "agg"])!;
    expect(together.elements.find((e) => e.id === "agg")!.subdomainId).toBe("sub");

    const remapped = remapClipboardForPaste(together, together.originX + 5, together.originY + 5);
    const newSub = remapped.elements.find((e) => e.type === "subdomain")!;
    const newAgg = remapped.elements.find((e) => e.type === "aggregate")!;
    expect(newSub.id).not.toBe("sub");
    expect(newAgg.subdomainId).toBe(newSub.id);
  });
});
