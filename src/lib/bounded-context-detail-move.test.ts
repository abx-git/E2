import { beforeEach, describe, expect, it } from "vitest";

import { createEmbedHostBridge } from "@/lib/embed-host-bridge";
import { EMBED_LOAD_MESSAGE } from "@/lib/embed-messages";
import {
  boundedContextDetailMovePendingOnView,
  sliceBoundedContextForDetailView,
  stripParentViewAfterBoundedContextMove,
} from "@/lib/bounded-context-view";
import { boardJsonFromStoreState } from "@/lib/file-board-reconcile";
import {
  buildBoardSnapshot,
  createDefaultBoardDocument,
  createEmptyBoardView,
  normalizeBoardView,
  stringifyExportedDocument,
  type BoardImportPayload,
} from "@/lib/storm-json";
import { generateStormId } from "@/lib/storm-id";
import { boardImportPayloadFromStore, useStormBoardStore } from "@/store/storm-board-store";
import type { BoardConnector } from "@/types/board-connector";

const parentOrigin = "https://fsidx.example";

function loadPayload(payload: BoardImportPayload) {
  useStormBoardStore.getState().replaceBoardFromImport(payload);
}

function buildOverviewDoc() {
  const viewId = generateStormId();
  const bcId = "bc-fixture";
  const innerA = "inner-a";
  const innerB = "inner-b";
  const outside = "outside-c";
  const view = normalizeBoardView({
    id: viewId,
    name: "Overview",
    modelingMode: "domainDrivenDesign",
    elements: [
      {
        id: bcId,
        type: "boundedContext",
        label: "Orders",
        x: 0,
        y: 0,
        width: 400,
        height: 300,
      },
      {
        id: innerA,
        type: "domainEvent",
        label: "Placed",
        x: 40,
        y: 40,
        width: 120,
        height: 60,
        boundedContextId: bcId,
      },
      {
        id: innerB,
        type: "command",
        label: "Place",
        x: 180,
        y: 40,
        width: 120,
        height: 60,
        boundedContextId: bcId,
      },
      {
        id: outside,
        type: "actor",
        label: "Customer",
        x: 500,
        y: 0,
        width: 80,
        height: 40,
      },
    ],
    connectors: [
      {
        id: "conn-internal",
        source: { attach: "element", id: innerA },
        target: { attach: "element", id: innerB },
      } satisfies BoardConnector,
      {
        id: "conn-external",
        source: { attach: "element", id: outside },
        target: { attach: "element", id: innerA },
      } satisfies BoardConnector,
    ],
  });
  const doc = createDefaultBoardDocument({
    title: "BC move test",
    activeViewId: viewId,
    views: [view],
  });
  return { doc, viewId, bcId, innerA, innerB, outside, view };
}

describe("bounded-context detail move (store)", () => {
  const fx = buildOverviewDoc();

  beforeEach(() => {
    loadPayload(JSON.parse(stringifyExportedDocument(buildBoardSnapshot(fx.doc))));
  });

  it("moves internal elements to child and rehomes external connectors on parent", () => {
    const detailId = useStormBoardStore.getState().openBoundedContextView(fx.bcId);
    expect(detailId).toBeTruthy();

    const state = useStormBoardStore.getState();
    const parent = state.views.find((v) => v.id === fx.viewId)!;
    expect(parent.elements.map((e) => e.id).sort()).toEqual([fx.bcId, fx.outside].sort());
    expect(parent.connectors).toHaveLength(1);
    expect(parent.connectors[0]!.target).toEqual({ attach: "boundedContext", id: fx.bcId });

    const child = state.views.find((v) => v.id === detailId)!;
    expect(child.elements.filter((e) => e.type !== "boundedContext")).toHaveLength(2);
    expect(child.connectors).toHaveLength(1);
    expect(state.activeViewId).toBe(detailId);

    const exportedParent = boardImportPayloadFromStore().views.find((v) => v.id === fx.viewId)!;
    expect(exportedParent.elements.some((e) => e.id === fx.innerA)).toBe(false);
  });

  it("materializes when detailViewId exists but parent still holds BC contents", () => {
    const staleDetailId = generateStormId();
    const parentView = normalizeBoardView({
      ...fx.view,
      elements: fx.view.elements.map((e) =>
        e.id === fx.bcId && e.type === "boundedContext"
          ? { ...e, detailViewId: staleDetailId }
          : e,
      ),
    });
    expect(boundedContextDetailMovePendingOnView(parentView, fx.bcId)).toBe(true);

    const staleChild = createEmptyBoardView({
      id: staleDetailId,
      name: "Orders (empty)",
      modelingMode: "domainDrivenDesign",
    });
    loadPayload(
      createDefaultBoardDocument({
        title: fx.doc.title,
        activeViewId: fx.viewId,
        views: [parentView, staleChild],
      }),
    );

    const detailId = useStormBoardStore.getState().openBoundedContextView(fx.bcId);
    expect(detailId).toBe(staleDetailId);

    const parent = useStormBoardStore.getState().views.find((v) => v.id === fx.viewId)!;
    expect(parent.elements.some((e) => e.id === fx.innerA)).toBe(false);
    const child = useStormBoardStore.getState().views.find((v) => v.id === staleDetailId)!;
    expect(child.elements.filter((e) => e.type !== "boundedContext").length).toBe(2);
  });

  it("navigates only when link is already materialized", () => {
    const detailId = useStormBoardStore.getState().openBoundedContextView(fx.bcId)!;
    useStormBoardStore.getState().setActiveView(fx.viewId);

    const again = useStormBoardStore.getState().openBoundedContextView(fx.bcId);
    expect(again).toBe(detailId);
    const parent = useStormBoardStore.getState().views.find((v) => v.id === fx.viewId)!;
    expect(parent.elements.some((e) => e.id === fx.innerA)).toBe(false);
  });
});

describe("bounded-context detail move (embed host)", () => {
  it("persists move through boardJsonFromStoreState after embed load", () => {
    const fx = buildOverviewDoc();
    const json = stringifyExportedDocument(buildBoardSnapshot(fx.doc));
    const bridge = createEmbedHostBridge({ allowedParentOrigins: [parentOrigin] });
    bridge.handleMessage({
      origin: parentOrigin,
      data: { type: EMBED_LOAD_MESSAGE, json, hostFileId: "board.e2.json", editable: true },
    } as MessageEvent);

    useStormBoardStore.getState().openBoundedContextView(fx.bcId);
    const exported = boardImportPayloadFromStore();
    const parent = exported.views.find((v) => v.id === fx.viewId)!;
    expect(parent.elements.some((e) => e.id === fx.innerA)).toBe(false);
    expect(boardJsonFromStoreState().length).toBeGreaterThan(100);
  });

  it("slice + strip helpers rehome external connectors onto BC", () => {
    const fx = buildOverviewDoc();
    const slice = sliceBoundedContextForDetailView(fx.view, fx.bcId)!;
    const parent = stripParentViewAfterBoundedContextMove(fx.view, slice, fx.bcId);
    expect(parent.connectors[0]!.target).toEqual({ attach: "boundedContext", id: fx.bcId });
  });
});