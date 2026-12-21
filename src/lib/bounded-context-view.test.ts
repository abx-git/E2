import { describe, expect, it } from "vitest";

import {
  applyOverviewAfterBoundedContextDetailCreate,
  buildBoardViewFromBoundedContextPayload,
  buildDetailViewFromBoundedContextSlice,
  extractBoundedContextInternalForDetailView,
  extractBoundedContextViewPayload,
  resolveBoundedContextDetailView,
  resolveBoundedContextViewNavigation,
  boundedContextDetailMovePendingOnView,
  sliceBoundedContextForDetailView,
  stripParentViewAfterBoundedContextMove,
} from "@/lib/bounded-context-view";
import { createEmptyBoardView, normalizeBoardView, type CanvasBoardView } from "@/lib/storm-json";
import type { BoardConnector } from "@/types/board-connector";
import type { BoundedContext, StormElement } from "@/types/storm-element";
import type { ContextRelation, StormRelation } from "@/types/storm-relation";

const elements: StormElement[] = [
  {
    id: "bc1",
    type: "boundedContext",
    label: "Orders",
    x: 0,
    y: 0,
    width: 180,
    height: 120,
  },
  {
    id: "bc2",
    type: "boundedContext",
    label: "Billing",
    x: 300,
    y: 0,
    width: 200,
    height: 120,
    detailViewId: "v-existing",
  },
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
  { id: "c", type: "actor", label: "C", x: 400, y: 0, width: 80, height: 40, boundedContextId: "bc2" },
];

const relations: StormRelation[] = [
  { id: "r1", type: "triggers", sourceId: "b", targetId: "a" },
  { id: "r2", type: "executedBy", sourceId: "b", targetId: "c" },
];

const boundedContexts: BoundedContext[] = [
  { id: "bc1", label: "Orders", x: 0, y: 0, width: 180, height: 120 },
  { id: "bc2", label: "Billing", x: 300, y: 0, width: 200, height: 120, detailViewId: "v-existing" },
];

const contextRelations: ContextRelation[] = [
  { id: "cr1", sourceContextId: "bc1", targetContextId: "bc2", type: "customerSupplier" },
];

describe("bounded-context-view", () => {
  it("includes internal elements, direct external refs, and linked BCs", () => {
    const payload = extractBoundedContextViewPayload(
      "bc1",
      elements,
      relations,
      boundedContexts,
      contextRelations,
    );
    expect(payload).not.toBeNull();
    expect(payload!.elements.map((e) => e.id).sort()).toEqual(["a", "b", "c"]);
    expect(payload!.relations.map((r) => r.id).sort()).toEqual(["r1", "r2"]);
    expect(payload!.boundedContexts.map((b) => b.id).sort()).toEqual(["bc1", "bc2"]);
    expect(payload!.contextRelations).toHaveLength(1);
    expect(payload!.boundedContexts.find((b) => b.id === "bc2")!.detailViewId).toBeUndefined();
  });

  it("internal extract works when view.boundedContexts is empty (flushed canvas)", () => {
    const bcEl: StormElement = {
      id: "bc1",
      type: "boundedContext",
      label: "Orders",
      x: 0,
      y: 0,
      width: 400,
      height: 300,
    };
    const inner: StormElement = {
      id: "a",
      type: "domainEvent",
      label: "A",
      x: 20,
      y: 20,
      width: 100,
      height: 50,
      boundedContextId: "bc1",
    };
    const view = normalizeBoardView({
      id: "v0",
      name: "Overview",
      elements: [bcEl, inner],
    });
    expect(view.boundedContexts).toEqual([]);
    const internal = extractBoundedContextInternalForDetailView(
      "bc1",
      view.elements,
      [],
      view.boundedContexts,
      [],
    );
    expect(internal?.payload.elements.map((e) => e.id)).toEqual(["a"]);
  });

  it("internal detail extract moves only elements inside the BC", () => {
    const internal = extractBoundedContextInternalForDetailView(
      "bc1",
      elements,
      relations,
      boundedContexts,
      contextRelations,
    );
    expect(internal).not.toBeNull();
    expect(internal!.payload.elements.map((e) => e.id)).toEqual(["a"]);
    expect(internal!.payload.relations).toHaveLength(0);
    expect(internal!.payload.boundedContexts.map((b) => b.id)).toEqual(["bc1"]);
    expect(internal!.movedElementIds).toEqual(new Set(["a"]));
  });

  it("detects pending move when parent still holds slice contents", () => {
    const bcEl: StormElement = {
      id: "bc1",
      type: "boundedContext",
      label: "Orders",
      x: 0,
      y: 0,
      width: 400,
      height: 300,
      detailViewId: "v-stale",
    };
    const innerA: StormElement = {
      id: "a",
      type: "domainEvent",
      label: "A",
      x: 20,
      y: 20,
      width: 100,
      height: 50,
      boundedContextId: "bc1",
    };
    const view = normalizeBoardView({
      id: "v0",
      name: "Overview",
      elements: [bcEl, innerA],
    });
    expect(boundedContextDetailMovePendingOnView(view, "bc1")).toBe(true);
    const slice = sliceBoundedContextForDetailView(view, "bc1")!;
    const stripped = stripParentViewAfterBoundedContextMove(view, slice, "bc1");
    expect(boundedContextDetailMovePendingOnView(stripped, "bc1")).toBe(false);
  });

  it("slice move places internal connectors in the child and rehomes external ones on parent", () => {
    const bcEl: StormElement = {
      id: "bc1",
      type: "boundedContext",
      label: "Orders",
      x: 0,
      y: 0,
      width: 400,
      height: 300,
    };
    const innerA: StormElement = {
      id: "a",
      type: "domainEvent",
      label: "A",
      x: 20,
      y: 20,
      width: 100,
      height: 50,
      boundedContextId: "bc1",
    };
    const innerB: StormElement = {
      id: "b",
      type: "command",
      label: "B",
      x: 120,
      y: 20,
      width: 100,
      height: 50,
      boundedContextId: "bc1",
    };
    const outside: StormElement = {
      id: "c",
      type: "actor",
      label: "C",
      x: 500,
      y: 0,
      width: 80,
      height: 40,
    };
    const internalConnector: BoardConnector = {
      id: "c-internal",
      source: { attach: "element", id: "a" },
      target: { attach: "element", id: "b" },
    };
    const externalConnector: BoardConnector = {
      id: "c-external",
      source: { attach: "element", id: "c" },
      target: { attach: "element", id: "a" },
    };
    const view = normalizeBoardView({
      id: "v0",
      name: "Overview",
      elements: [bcEl, innerA, innerB, outside],
      connectors: [internalConnector, externalConnector],
    });
    const slice = sliceBoundedContextForDetailView(view, "bc1");
    expect(slice).not.toBeNull();
    expect(slice!.connectors.map((c) => c.id)).toEqual(["c-internal"]);
    expect(slice!.elements.map((e) => e.id).sort()).toEqual(["a", "b"]);

    const child = buildDetailViewFromBoundedContextSlice(slice!, {
      id: "v-child",
      name: "Orders",
      modelingMode: "domainDrivenDesign",
      workshopFormat: "free",
    });
    expect(child.connectors).toHaveLength(1);
    expect(child.elements.filter((e) => e.type !== "boundedContext")).toHaveLength(2);

    const parent = stripParentViewAfterBoundedContextMove(view, slice!, "bc1");
    expect(parent.elements.map((e) => e.id).sort()).toEqual(["bc1", "c"]);
    expect(parent.connectors).toHaveLength(1);
    expect(parent.connectors[0]!.target).toEqual({ attach: "boundedContext", id: "bc1" });
  });

  it("rehomes external connectors and relations onto the BC on the overview", () => {
    const internal = extractBoundedContextInternalForDetailView(
      "bc1",
      elements,
      relations,
      boundedContexts,
      contextRelations,
    )!;
    const connector: BoardConnector = {
      id: "c1",
      source: { attach: "element", id: "b" },
      target: { attach: "element", id: "a" },
    };
    const view: CanvasBoardView = createEmptyBoardView({
      id: "v0",
      name: "Overview",
      elements,
      relations,
      boundedContexts,
      contextRelations,
      connectors: [connector],
    });
    const next = applyOverviewAfterBoundedContextDetailCreate(view, "bc1", internal);
    expect(next.elements.map((e) => e.id).sort()).toEqual(["b", "bc1", "bc2", "c"]);
    expect(next.relations.find((r) => r.id === "r1")!.targetId).toBe("bc1");
    expect(next.relations.find((r) => r.id === "r2")).toBeDefined();
    expect(next.connectors[0]!.target).toEqual({ attach: "boundedContext", id: "bc1" });
    expect(next.elements.some((e) => e.id === "bc1" && e.type === "boundedContext")).toBe(true);
    expect(next.elements.some((e) => e.id === "bc2")).toBe(true);
  });

  it("builds a board view with remapped ids", () => {
    const payload = extractBoundedContextViewPayload(
      "bc1",
      elements,
      relations,
      boundedContexts,
      contextRelations,
    )!;
    const view = buildBoardViewFromBoundedContextPayload(payload, {
      id: "v-new",
      name: "Orders",
      modelingMode: "domainDrivenDesign",
      workshopFormat: "free",
    });
    expect(view.id).toBe("v-new");
    expect(view.elements).toHaveLength(3);
    expect(view.elements.every((e) => !["a", "b", "c"].includes(e.id))).toBe(true);
    expect(view.boundedContexts).toHaveLength(2);
    expect(view.relations).toHaveLength(2);
  });

  it("resolves linked detail views", () => {
    const views = [
      createEmptyBoardView({ id: "v-existing", name: "Billing Detail" }),
      createEmptyBoardView({ id: "v-other", name: "Other" }),
    ];
    const linked = resolveBoundedContextDetailView(boundedContexts[1]!, views);
    expect(linked?.name).toBe("Billing Detail");
    expect(resolveBoundedContextDetailView(boundedContexts[0]!, views)).toBeNull();
  });

  it("resolves drill-down navigation from overview BCs", () => {
    const views = [
      createEmptyBoardView({ id: "v-overview", name: "Overview" }),
      createEmptyBoardView({ id: "v-existing", name: "Billing Detail" }),
    ];
    const nav = resolveBoundedContextViewNavigation(
      boundedContexts[1]!,
      "v-overview",
      views,
    );
    expect(nav).toEqual({
      direction: "down",
      targetViewId: "v-existing",
      targetViewName: "Billing Detail",
    });
  });

  it("resolves drill-up navigation from detail BC copies", () => {
    const views = [
      createEmptyBoardView({
        id: "v-overview",
        name: "Overview",
        boundedContexts: [
          {
            id: "bc-parent",
            label: "Orders",
            x: 0,
            y: 0,
            width: 200,
            height: 120,
            detailViewId: "v-detail",
          },
        ],
      }),
      createEmptyBoardView({
        id: "v-detail",
        name: "Orders",
        boundedContexts: [
          { id: "bc-copy", label: "Orders", x: 0, y: 0, width: 200, height: 120 },
          { id: "bc-neighbor", label: "Billing", x: 300, y: 0, width: 200, height: 120 },
        ],
      }),
    ];

    const up = resolveBoundedContextViewNavigation(
      views[1]!.boundedContexts[0]!,
      "v-detail",
      views,
    );
    expect(up).toEqual({
      direction: "up",
      targetViewId: "v-overview",
      targetViewName: "Overview",
      parentBoundedContextId: "bc-parent",
    });

    expect(
      resolveBoundedContextViewNavigation(
        views[1]!.boundedContexts[1]!,
        "v-detail",
        views,
      ),
    ).toBeNull();
  });
});
