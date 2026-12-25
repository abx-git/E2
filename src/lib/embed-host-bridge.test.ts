import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

import { createEmbedHostBridge } from "@/lib/embed-host-bridge";
import { resetEmbedHostSession } from "@/lib/embed-host-session";
import {
  EMBED_DIRTY_MESSAGE,
  EMBED_DOCUMENT_MESSAGE,
  EMBED_LOAD_MESSAGE,
  EMBED_READY_MESSAGE,
  EMBED_REQUEST_SAVE_MESSAGE,
  EMBED_SAVE_ACK_MESSAGE,
} from "@/lib/embed-messages";
import {
  buildBoardSnapshot,
  createDefaultBoardDocument,
  createEmptyBoardView,
  normalizeBoardView,
  stringifyExportedDocument,
} from "@/lib/storm-json";
import { generateStormId } from "@/lib/storm-id";
import { useStormBoardStore } from "@/store/storm-board-store";

describe("embed-host-bridge", () => {
  const parentOrigin = "https://fsidx.example";
  const posted: unknown[] = [];

  beforeEach(() => {
    resetEmbedHostSession();
    posted.length = 0;
    const parent = { postMessage: (data: unknown) => posted.push(data) };
    vi.stubGlobal("window", {
      ...globalThis.window,
      parent,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts ready with host protocol", () => {
    const bridge = createEmbedHostBridge({ allowedParentOrigins: [parentOrigin] });
    bridge.postReady();
    expect(posted.some((m) => (m as { type?: string }).type === EMBED_READY_MESSAGE)).toBe(true);
  });

  it("loads board and exports on request-save", () => {
    const doc = createDefaultBoardDocument({ title: "Host test" });
    const json = stringifyExportedDocument(buildBoardSnapshot(doc));
    const bridge = createEmbedHostBridge({ allowedParentOrigins: [parentOrigin] });

    bridge.handleMessage({
      origin: parentOrigin,
      data: {
        type: EMBED_LOAD_MESSAGE,
        json,
        hostFileId: "proj/board.e2.json",
        editable: true,
      },
    } as MessageEvent);

    expect(useStormBoardStore.getState().title).toBe("Host test");

    bridge.handleMessage({
      origin: parentOrigin,
      data: { type: EMBED_REQUEST_SAVE_MESSAGE, hostFileId: "proj/board.e2.json" },
    } as MessageEvent);

    const docMsg = posted.find(
      (m) => (m as { type?: string }).type === EMBED_DOCUMENT_MESSAGE,
    ) as { reason?: string; hostFileId?: string } | undefined;
    expect(docMsg?.reason).toBe("flush");
    expect(docMsg?.hostFileId).toBe("proj/board.e2.json");
  });

  it("keeps dirty until save-ack", () => {
    const doc = createDefaultBoardDocument({ title: "Host test" });
    const json = stringifyExportedDocument(buildBoardSnapshot(doc));
    const bridge = createEmbedHostBridge({ allowedParentOrigins: [parentOrigin] });

    bridge.handleMessage({
      origin: parentOrigin,
      data: {
        type: EMBED_LOAD_MESSAGE,
        json,
        hostFileId: "proj/board.e2.json",
        editable: true,
      },
    } as MessageEvent);

    useStormBoardStore.getState().setTitle("Changed");
    posted.length = 0;
    bridge.handleMessage({
      origin: parentOrigin,
      data: { type: EMBED_REQUEST_SAVE_MESSAGE, hostFileId: "proj/board.e2.json" },
    } as MessageEvent);

    const dirtyBeforeAck = posted.filter((m) => (m as { type?: string }).type === EMBED_DIRTY_MESSAGE);
    expect(dirtyBeforeAck.some((m) => (m as { dirty?: boolean }).dirty === true)).toBe(true);
    expect(dirtyBeforeAck.some((m) => (m as { dirty?: boolean }).dirty === false)).toBe(false);

    const flushed = posted.find(
      (m) => (m as { type?: string }).type === EMBED_DOCUMENT_MESSAGE,
    ) as { revision?: number } | undefined;
    expect(flushed?.revision).toBeDefined();

    bridge.handleMessage({
      origin: parentOrigin,
      data: {
        type: EMBED_SAVE_ACK_MESSAGE,
        hostFileId: "proj/board.e2.json",
        ok: true,
        revision: flushed!.revision,
      },
    } as MessageEvent);

    const dirtyAfterAck = posted.filter((m) => (m as { type?: string }).type === EMBED_DIRTY_MESSAGE);
    expect(dirtyAfterAck.some((m) => (m as { dirty?: boolean }).dirty === false)).toBe(true);
  });

  it("moves BC contents into a new detail view after host load", () => {
    const viewId = generateStormId();
    const bcId = "bc-host-1";
    const innerId = "card-in-bc";
    const outerId = "card-out";
    const doc = createDefaultBoardDocument({
      title: "BC embed test",
      activeViewId: viewId,
      views: [
        normalizeBoardView({
          id: viewId,
          name: "Overview",
          modelingMode: "eventStorming",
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
              id: innerId,
              type: "domainEvent",
              label: "Placed",
              x: 40,
              y: 40,
              width: 120,
              height: 60,
              boundedContextId: bcId,
            },
            {
              id: outerId,
              type: "actor",
              label: "User",
              x: 500,
              y: 0,
              width: 80,
              height: 40,
            },
          ],
          connectors: [
            {
              id: "c-ext",
              source: { attach: "element", id: outerId },
              target: { attach: "element", id: innerId },
            },
          ],
        }),
      ],
    });
    const json = stringifyExportedDocument(buildBoardSnapshot(doc));
    const bridge = createEmbedHostBridge({ allowedParentOrigins: [parentOrigin] });
    bridge.handleMessage({
      origin: parentOrigin,
      data: { type: EMBED_LOAD_MESSAGE, json, hostFileId: "x.e2.json", editable: true },
    } as MessageEvent);

    const detailId = useStormBoardStore.getState().openBoundedContextView(bcId);
    expect(detailId).toBeTruthy();

    const state = useStormBoardStore.getState();
    const parent = state.views.find((v) => v.id === viewId);
    expect(parent?.elements.some((e) => e.id === innerId)).toBe(false);
    expect(parent?.connectors?.[0]?.target).toEqual({ attach: "boundedContext", id: bcId });
    const child = state.views.find((v) => v.id === detailId);
    expect(child?.elements.filter((e) => e.type !== "boundedContext").length).toBeGreaterThan(0);
    expect(state.activeViewId).toBe(detailId);
  });

  it("ignores older embed-load while editor is clean (stale tab)", () => {
    const olderAt = "2026-12-24T08:00:00.000Z";
    const newerAt = "2026-12-24T12:00:00.000Z";
    const olderDoc = createDefaultBoardDocument({ title: "Older disk" });
    const newerDoc = createDefaultBoardDocument({ title: "Newer disk" });
    const olderSnap = buildBoardSnapshot(olderDoc);
    olderSnap.exportedAt = olderAt;
    const newerSnap = buildBoardSnapshot(newerDoc);
    newerSnap.exportedAt = newerAt;
    const olderJson = stringifyExportedDocument(olderSnap);
    const newerJson = stringifyExportedDocument(newerSnap);
    const hostFileId = "proj/stale-tab.e2.json";
    const bridge = createEmbedHostBridge({ allowedParentOrigins: [parentOrigin] });

    bridge.handleMessage({
      origin: parentOrigin,
      data: { type: EMBED_LOAD_MESSAGE, json: newerJson, hostFileId, editable: true },
    } as MessageEvent);
    expect(useStormBoardStore.getState().title).toBe("Newer disk");

    bridge.handleMessage({
      origin: parentOrigin,
      data: { type: EMBED_LOAD_MESSAGE, json: olderJson, hostFileId, editable: true },
    } as MessageEvent);
    expect(useStormBoardStore.getState().title).toBe("Newer disk");
  });

  it("ignores older embed-load after bridge dispose (session restore)", () => {
    const olderAt = "2026-12-24T08:00:00.000Z";
    const newerAt = "2026-12-24T12:00:00.000Z";
    const olderDoc = createDefaultBoardDocument({ title: "Older disk" });
    const newerDoc = createDefaultBoardDocument({ title: "Newer disk" });
    const olderSnap = buildBoardSnapshot(olderDoc);
    olderSnap.exportedAt = olderAt;
    const newerSnap = buildBoardSnapshot(newerDoc);
    newerSnap.exportedAt = newerAt;
    const olderJson = stringifyExportedDocument(olderSnap);
    const newerJson = stringifyExportedDocument(newerSnap);
    const hostFileId = "proj/remount.e2.json";

    const bridge = createEmbedHostBridge({ allowedParentOrigins: [parentOrigin] });
    bridge.handleMessage({
      origin: parentOrigin,
      data: { type: EMBED_LOAD_MESSAGE, json: newerJson, hostFileId, editable: true },
    } as MessageEvent);
    expect(useStormBoardStore.getState().title).toBe("Newer disk");

    bridge.dispose();
    const bridge2 = createEmbedHostBridge({ allowedParentOrigins: [parentOrigin] });
    bridge2.handleMessage({
      origin: parentOrigin,
      data: { type: EMBED_LOAD_MESSAGE, json: olderJson, hostFileId, editable: true },
    } as MessageEvent);
    expect(useStormBoardStore.getState().title).toBe("Newer disk");
    bridge2.dispose();
  });

  it("does not apply stale same-file embed-load after dirty flush", () => {
    const viewId = generateStormId();
    const systemId = generateStormId();
    const doc = createDefaultBoardDocument({
      title: "Host test",
      activeViewId: viewId,
      views: [
        createEmptyBoardView({
          id: viewId,
          name: "Board",
          modelingMode: "architecture",
          elements: [
            {
              id: systemId,
              type: "c4SoftwareSystem",
              label: "Shop",
              x: 120,
              y: 80,
              width: 200,
              height: 120,
            },
          ],
        }),
      ],
    });
    const json = stringifyExportedDocument(buildBoardSnapshot(doc));
    const hostFileId = "proj/board.e2.json";
    const bridge = createEmbedHostBridge({ allowedParentOrigins: [parentOrigin] });

    bridge.handleMessage({
      origin: parentOrigin,
      data: {
        type: EMBED_LOAD_MESSAGE,
        json,
        hostFileId,
        editable: true,
      },
    } as MessageEvent);

    const sys = useStormBoardStore.getState().elements.find((e) => e.id === systemId);
    expect(sys).toBeTruthy();
    useStormBoardStore.getState().openBuildingBlockView(systemId);
    const viewsAfterCreate = useStormBoardStore.getState().views.length;
    expect(viewsAfterCreate).toBeGreaterThan(1);

    posted.length = 0;
    bridge.handleMessage({
      origin: parentOrigin,
      data: {
        type: EMBED_LOAD_MESSAGE,
        json,
        hostFileId,
        editable: true,
      },
    } as MessageEvent);

    const flushed = posted.find(
      (m) => (m as { type?: string }).type === EMBED_DOCUMENT_MESSAGE,
    ) as { revision?: number } | undefined;
    expect(flushed?.revision).toBeDefined();

    bridge.handleMessage({
      origin: parentOrigin,
      data: {
        type: EMBED_SAVE_ACK_MESSAGE,
        hostFileId,
        ok: true,
        revision: flushed!.revision,
      },
    } as MessageEvent);

    expect(useStormBoardStore.getState().views.length).toBe(viewsAfterCreate);
    expect(useStormBoardStore.getState().title).toBe("Host test");
  });
});