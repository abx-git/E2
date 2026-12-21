import {
  type BoardClipboardPayload,
  remapClipboardForPaste,
  selectionCentroid,
} from "@/lib/board-clipboard";
import {
  boundsForClipboardPayload,
  buildLinkedDetailViewFromSlice,
  detailViewPasteTarget,
  initialViewportForDetailView,
} from "@/lib/selection-linked-view";
import { collectCustomCardTypesForElements } from "@/lib/custom-card-types";
import { createEmptyBoardView, normalizeBoardView, type BoardView, type CanvasBoardView } from "@/lib/storm-json";
import {
  applyContainmentAssignments,
  boundedContextBounds,
  elementIdsInBoundedContext,
  rectFullyContains,
  resolveBoundedContextId,
} from "@/lib/region-containment";
import {
  deriveBoundedContextsFromElements,
  deriveSwimlanesFromElements,
  isLayoutRegionElementType,
} from "@/lib/region-elements";
import { elementBounds } from "@/lib/selection-geometry";
import type { BoardConnector, ConnectorEndpoint } from "@/types/board-connector";
import type { BoundedContext, ModelingMode, StormElement, Swimlane, WorkshopFormat } from "@/types/storm-element";
import type { ContextRelation, StormRelation } from "@/types/storm-relation";

const DETAIL_VIEW_PADDING = 80;

export function resolveBoundedContextDetailView(
  bc: BoundedContext,
  views: BoardView[],
): BoardView | null {
  const viewId = bc.detailViewId?.trim();
  if (!viewId) return null;
  return views.find((v) => v.id === viewId) ?? null;
}

export interface BoundedContextViewNavigation {
  direction: "down" | "up";
  targetViewId: string;
  targetViewName: string;
  /** Parent BC id when navigating up to the overview. */
  parentBoundedContextId?: string;
}

/** Resolve drill-down (detail view) or drill-up (parent overview) navigation for a BC. */
export function resolveBoundedContextViewNavigation(
  bc: BoundedContext,
  activeViewId: string,
  views: BoardView[],
): BoundedContextViewNavigation | null {
  const detailView = resolveBoundedContextDetailView(bc, views);
  if (detailView) {
    return {
      direction: "down",
      targetViewId: detailView.id,
      targetViewName: detailView.name,
    };
  }

  const label = bc.label.trim();
  if (!label) return null;

  for (const view of views) {
    if (view.id === activeViewId || view.type === "actions") continue;
    for (const parentBc of view.boundedContexts) {
      if (parentBc.detailViewId?.trim() !== activeViewId) continue;
      if (parentBc.label.trim() === label) {
        return {
          direction: "up",
          targetViewId: view.id,
          targetViewName: view.name,
          parentBoundedContextId: parentBc.id,
        };
      }
    }
  }

  return null;
}

/**
 * Collect BC contents plus direct element/context-map references outside the BC.
 */
export function extractBoundedContextViewPayload(
  bcId: string,
  elements: StormElement[],
  relations: StormRelation[],
  boundedContexts: BoundedContext[],
  contextRelations: ContextRelation[],
  _swimlanes: Swimlane[] = [],
): BoardClipboardPayload | null {
  const contexts = boundedContextsOnCanvas(elements);
  const bc = resolveBoundedContextOnCanvas(bcId, elements, boundedContexts);
  if (!bc) return null;

  const internalElementIds = new Set(elementIdsInBoundedContext(elements, bc));
  const internalBcIds = new Set([bcId]);

  const externalElementIds = new Set<string>();
  for (const rel of relations) {
    const srcInternal = internalElementIds.has(rel.sourceId);
    const tgtInternal = internalElementIds.has(rel.targetId);
    if (srcInternal && !tgtInternal) externalElementIds.add(rel.targetId);
    if (!srcInternal && tgtInternal) externalElementIds.add(rel.sourceId);
  }

  const externalBcIds = new Set<string>();
  for (const cr of contextRelations) {
    const srcInternal = cr.sourceContextId === bcId;
    const tgtInternal = cr.targetContextId === bcId;
    if (srcInternal && !tgtInternal) externalBcIds.add(cr.targetContextId);
    if (!srcInternal && tgtInternal) externalBcIds.add(cr.sourceContextId);
  }

  for (const extBcId of externalBcIds) {
    const extBc = contexts.find((b) => b.id === extBcId);
    if (!extBc) continue;
    for (const id of elementIdsInBoundedContext(elements, extBc)) {
      externalElementIds.add(id);
    }
  }

  const allElementIds = new Set([...internalElementIds, ...externalElementIds]);
  const allBcIds = new Set([...internalBcIds, ...externalBcIds]);

  const selectedElements = elements.filter(
    (e) =>
      allElementIds.has(e.id) && e.type !== "boundedContext" && e.type !== "swimlane",
  );
  const selectedBcs = contexts.filter((b) => allBcIds.has(b.id));

  if (selectedElements.length === 0 && selectedBcs.length === 0) return null;

  const selectedRelations = relations.filter(
    (r) => allElementIds.has(r.sourceId) && allElementIds.has(r.targetId),
  );
  const selectedContextRelations = contextRelations.filter(
    (r) => allBcIds.has(r.sourceContextId) && allBcIds.has(r.targetContextId),
  );

  const cleanedElements = selectedElements.map((el) => {
    const next = structuredClone(el);
    next.swimlaneId = undefined;
    if (!next.boundedContextId || !allBcIds.has(next.boundedContextId)) {
      next.boundedContextId = undefined;
    }
    return next;
  });

  const cleanedBcs = selectedBcs.map((b) => {
    const next = structuredClone(b);
    delete next.detailViewId;
    return next;
  });

  const { x, y } = selectionCentroid(cleanedElements, [], cleanedBcs);
  return {
    elements: cleanedElements,
    relations: structuredClone(selectedRelations),
    swimlanes: [],
    boundedContexts: cleanedBcs,
    contextRelations: structuredClone(selectedContextRelations),
    originX: x,
    originY: y,
  };
}

export interface BoundedContextDetailExtract {
  payload: BoardClipboardPayload;
  movedElementIds: Set<string>;
  movedNestedBcIds: Set<string>;
  movedRelationIds: Set<string>;
  movedContextRelationIds: Set<string>;
}

/**
 * Elements and nested regions fully inside `bcId` for a new detail view (no external refs).
 */
/** BC metadata lives on region elements; persisted views often have empty `boundedContexts[]`. */
export function boundedContextsOnCanvas(elements: StormElement[]): BoundedContext[] {
  return deriveBoundedContextsFromElements(elements);
}

export function resolveBoundedContextOnCanvas(
  bcId: string,
  elements: StormElement[],
  boundedContexts: BoundedContext[] = [],
): BoundedContext | null {
  return (
    boundedContextsOnCanvas(elements).find((b) => b.id === bcId) ??
    boundedContexts.find((b) => b.id === bcId) ??
    null
  );
}

/**
 * Parent overview still holds BC contents that belong in the linked detail view
 * (e.g. link was set without a prior move, or embed host rewound state).
 */
export function boundedContextDetailMovePendingOnView(
  view: CanvasBoardView,
  bcId: string,
): boolean {
  const slice = sliceBoundedContextForDetailView(view, bcId);
  if (!slice) return false;
  const movingElementIds = new Set(
    slice.elements.filter((e) => e.type !== "boundedContext").map((e) => e.id),
  );
  if (movingElementIds.size === 0) return false;
  return view.elements.some((e) => movingElementIds.has(e.id));
}

function connectorBothEndsInMoveSet(
  c: BoardConnector,
  contentElementIds: Set<string>,
  nestedBcIds: Set<string>,
): boolean {
  const inSet = (ep: ConnectorEndpoint): boolean => {
    if (ep.attach === "element") {
      return contentElementIds.has(ep.id) || nestedBcIds.has(ep.id);
    }
    if (ep.attach === "boundedContext") return nestedBcIds.has(ep.id);
    return false;
  };
  if (c.source.attach === "point" || c.target.attach === "point") return false;
  return inSet(c.source) && inSet(c.target);
}

/**
 * Build a canvas slice to move from parent → child: content elements, nested BCs,
 * internal relations/connectors, and BC shells for the detail view (not the parent BC element).
 */
export function sliceBoundedContextForDetailView(
  view: CanvasBoardView,
  bcId: string,
): CanvasBoardView | null {
  const contexts = boundedContextsOnCanvas(view.elements);
  const swimlanes = deriveSwimlanesFromElements(view.elements);
  const bc = resolveBoundedContextOnCanvas(bcId, view.elements, view.boundedContexts);
  if (!bc) return null;

  const outer = boundedContextBounds(bc);
  const nestedBcs = contexts.filter(
    (b) => b.id !== bcId && rectFullyContains(outer, boundedContextBounds(b)),
  );
  const nestedBcIds = new Set(nestedBcs.map((b) => b.id));
  const moveBcIds = new Set([bcId, ...nestedBcIds]);

  const settled = applyContainmentAssignments(view.elements, swimlanes, contexts);
  const contentElementIds = new Set<string>();
  for (const el of settled) {
    if (isLayoutRegionElementType(el.type)) continue;
    if (el.id === bcId || nestedBcIds.has(el.id)) continue;
    if (el.boundedContextId === bcId || resolveBoundedContextId(el, contexts) === bcId) {
      contentElementIds.add(el.id);
      continue;
    }
    if (rectFullyContains(outer, elementBounds(el))) contentElementIds.add(el.id);
  }

  const sliceElementIds = new Set<string>([
    ...contentElementIds,
    ...nestedBcIds,
  ]);
  const selectedElements = view.elements.filter((e) => sliceElementIds.has(e.id));
  if (selectedElements.length === 0 && nestedBcs.length === 0) {
    // Allow empty detail (only BC shell in child).
  }

  const selectedRelations = view.relations.filter(
    (r) => contentElementIds.has(r.sourceId) && contentElementIds.has(r.targetId),
  );
  const selectedConnectors = view.connectors.filter((c) =>
    connectorBothEndsInMoveSet(c, contentElementIds, nestedBcIds),
  );
  const selectedContextRelations = view.contextRelations.filter(
    (r) => moveBcIds.has(r.sourceContextId) && moveBcIds.has(r.targetContextId),
  );

  const cleanedElements = selectedElements.map((el) => {
    const next = structuredClone(el);
    next.swimlaneId = undefined;
    if (next.boundedContextId && !moveBcIds.has(next.boundedContextId)) {
      next.boundedContextId = undefined;
    }
    if (next.aggregateId && !contentElementIds.has(next.aggregateId)) {
      next.aggregateId = undefined;
    }
    if (next.subdomainId && !contentElementIds.has(next.subdomainId)) {
      next.subdomainId = undefined;
    }
    if (next.cloudBoundaryId && !contentElementIds.has(next.cloudBoundaryId)) {
      next.cloudBoundaryId = undefined;
    }
    return next;
  });

  const detailBcs = [bc, ...nestedBcs].map((b) => {
    const next = structuredClone(b);
    delete next.detailViewId;
    return next;
  });

  const customCardTypes = collectCustomCardTypesForElements(
    view.customCardTypes ?? [],
    cleanedElements,
  );

  return {
    ...structuredClone(view),
    elements: cleanedElements,
    relations: structuredClone(selectedRelations),
    connectors: structuredClone(selectedConnectors),
    contextRelations: structuredClone(selectedContextRelations),
    swimlanes: [],
    boundedContexts: detailBcs,
    canvasLines: [],
    customCardTypes,
  };
}

export function buildDetailViewFromBoundedContextSlice(
  slice: CanvasBoardView,
  options: {
    id: string;
    name: string;
    modelingMode: ModelingMode;
    workshopFormat: WorkshopFormat;
  },
): CanvasBoardView {
  const built = buildLinkedDetailViewFromSlice(slice, options);
  return normalizeBoardView(built);
}

export function extractBoundedContextInternalForDetailView(
  bcId: string,
  elements: StormElement[],
  relations: StormRelation[],
  boundedContexts: BoundedContext[],
  contextRelations: ContextRelation[],
): BoundedContextDetailExtract | null {
  const contexts = boundedContextsOnCanvas(elements);
  const bc = resolveBoundedContextOnCanvas(bcId, elements, boundedContexts);
  if (!bc) return null;

  const outer = boundedContextBounds(bc);
  const nestedBcs = contexts.filter(
    (b) => b.id !== bcId && rectFullyContains(outer, boundedContextBounds(b)),
  );
  const movedNestedBcIds = new Set(nestedBcs.map((b) => b.id));
  const movedBcIds = new Set([bcId, ...movedNestedBcIds]);

  const insideIds = elementIdsInBoundedContext(elements, bc);
  const movedElementIds = new Set(
    insideIds.filter((id) => id !== bcId && !movedNestedBcIds.has(id)),
  );

  const movedElements = elements.filter((e) => movedElementIds.has(e.id));
  const movedRelations = relations.filter(
    (r) => movedElementIds.has(r.sourceId) && movedElementIds.has(r.targetId),
  );
  const movedContextRelations = contextRelations.filter(
    (r) => movedBcIds.has(r.sourceContextId) && movedBcIds.has(r.targetContextId),
  );

  const cleanedElements = movedElements.map((el) => {
    const next = structuredClone(el);
    next.swimlaneId = undefined;
    if (next.boundedContextId && !movedBcIds.has(next.boundedContextId)) {
      next.boundedContextId = undefined;
    }
    return next;
  });

  const detailBcs = [bc, ...nestedBcs].map((b) => {
    const next = structuredClone(b);
    delete next.detailViewId;
    return next;
  });

  const { x, y } =
    cleanedElements.length > 0
      ? selectionCentroid(cleanedElements, [], detailBcs)
      : { x: bc.x + bc.width / 2, y: bc.y + bc.height / 2 };

  return {
    payload: {
      elements: cleanedElements,
      relations: structuredClone(movedRelations),
      swimlanes: [],
      boundedContexts: detailBcs,
      contextRelations: structuredClone(movedContextRelations),
      originX: x,
      originY: y,
    },
    movedElementIds,
    movedNestedBcIds,
    movedRelationIds: new Set(movedRelations.map((r) => r.id)),
    movedContextRelationIds: new Set(movedContextRelations.map((r) => r.id)),
  };
}

function bcConnectorEndpoint(bcId: string): ConnectorEndpoint {
  return { attach: "boundedContext", id: bcId };
}

function connectorEndpointMoved(
  ep: ConnectorEndpoint,
  contentElementIds: Set<string>,
  nestedBcIds: Set<string>,
): boolean {
  if (ep.attach === "element") {
    return contentElementIds.has(ep.id) || nestedBcIds.has(ep.id);
  }
  if (ep.attach === "boundedContext") return nestedBcIds.has(ep.id);
  return false;
}

function rehomeConnectorToBoundedContext(
  c: BoardConnector,
  contentElementIds: Set<string>,
  nestedBcIds: Set<string>,
  anchorBcId: string,
): BoardConnector | null {
  const srcMoved = connectorEndpointMoved(c.source, contentElementIds, nestedBcIds);
  const tgtMoved = connectorEndpointMoved(c.target, contentElementIds, nestedBcIds);
  if (srcMoved && tgtMoved) return null;
  if (!srcMoved && !tgtMoved) return c;
  const anchor = bcConnectorEndpoint(anchorBcId);
  if (srcMoved) return { ...structuredClone(c), source: anchor };
  return { ...structuredClone(c), target: anchor };
}

function rehomeRelationToBoundedContext(
  r: StormRelation,
  movedElementIds: Set<string>,
  anchorBcId: string,
): StormRelation | null {
  const srcIn = movedElementIds.has(r.sourceId);
  const tgtIn = movedElementIds.has(r.targetId);
  if (srcIn && tgtIn) return null;
  if (!srcIn && !tgtIn) return r;
  if (srcIn) return { ...r, sourceId: anchorBcId };
  return { ...r, targetId: anchorBcId };
}

function rehomeContextRelationToBoundedContext(
  cr: ContextRelation,
  movedNestedBcIds: Set<string>,
  anchorBcId: string,
): ContextRelation | null {
  const srcMoved = movedNestedBcIds.has(cr.sourceContextId);
  const tgtMoved = movedNestedBcIds.has(cr.targetContextId);
  if (srcMoved && tgtMoved) return null;
  if (!srcMoved && !tgtMoved) return cr;
  let sourceContextId = cr.sourceContextId;
  let targetContextId = cr.targetContextId;
  if (srcMoved) sourceContextId = anchorBcId;
  if (tgtMoved) targetContextId = anchorBcId;
  if (sourceContextId === targetContextId) return null;
  return { ...cr, sourceContextId, targetContextId };
}

/** Parent view after moving the slice into a child detail view (not delete — move). */
export function stripParentViewAfterBoundedContextMove(
  view: CanvasBoardView,
  slice: CanvasBoardView,
  anchorBcId: string,
): CanvasBoardView {
  const nestedBcIds = new Set(
    slice.boundedContexts.filter((b) => b.id !== anchorBcId).map((b) => b.id),
  );
  const contentElementIds = new Set(
    slice.elements.filter((e) => e.type !== "boundedContext").map((e) => e.id),
  );
  const movedRelationIds = new Set(slice.relations.map((r) => r.id));
  const movedConnectorIds = new Set(slice.connectors.map((c) => c.id));
  const movedContextRelationIds = new Set(slice.contextRelations.map((r) => r.id));
  const removedElementIds = new Set(slice.elements.map((e) => e.id));

  const relations = view.relations
    .filter((r) => !movedRelationIds.has(r.id))
    .map((r) => rehomeRelationToBoundedContext(r, contentElementIds, anchorBcId))
    .filter((r): r is StormRelation => r !== null);

  const connectors = view.connectors
    .filter((c) => !movedConnectorIds.has(c.id))
    .map((c) =>
      rehomeConnectorToBoundedContext(c, contentElementIds, nestedBcIds, anchorBcId),
    )
    .filter((c): c is BoardConnector => c !== null);

  const elements = view.elements
    .filter((e) => !removedElementIds.has(e.id))
    .map((e) => {
      let next = e;
      if (next.boundedContextId && nestedBcIds.has(next.boundedContextId)) {
        next = { ...next, boundedContextId: undefined };
      }
      if (next.aggregateId && contentElementIds.has(next.aggregateId)) {
        next = { ...next, aggregateId: undefined };
      }
      if (next.subdomainId && contentElementIds.has(next.subdomainId)) {
        next = { ...next, subdomainId: undefined };
      }
      if (next.cloudBoundaryId && contentElementIds.has(next.cloudBoundaryId)) {
        next = { ...next, cloudBoundaryId: undefined };
      }
      return next;
    });

  return {
    ...view,
    elements,
    boundedContexts: boundedContextsOnCanvas(elements),
    relations,
    contextRelations: view.contextRelations
      .filter((r) => !movedContextRelationIds.has(r.id))
      .map((r) => rehomeContextRelationToBoundedContext(r, nestedBcIds, anchorBcId))
      .filter((r): r is ContextRelation => r !== null),
    connectors,
  };
}

/** @deprecated Use slice + stripParentViewAfterBoundedContextMove */
export function applyOverviewAfterBoundedContextDetailCreate(
  view: CanvasBoardView,
  bcId: string,
  extract: BoundedContextDetailExtract,
): CanvasBoardView {
  const nestedBcIds = extract.movedNestedBcIds;
  const contentIds = extract.movedElementIds;
  const slice: CanvasBoardView = {
    ...structuredClone(view),
    elements: view.elements.filter(
      (e) => contentIds.has(e.id) || nestedBcIds.has(e.id),
    ),
    relations: view.relations.filter((r) => extract.movedRelationIds.has(r.id)),
    connectors: view.connectors.filter((c) =>
      connectorBothEndsInMoveSet(c, contentIds, nestedBcIds),
    ),
    contextRelations: view.contextRelations.filter((r) =>
      extract.movedContextRelationIds.has(r.id),
    ),
    boundedContexts: boundedContextsOnCanvas(view.elements).filter(
      (b) => b.id === bcId || nestedBcIds.has(b.id),
    ),
    swimlanes: [],
    canvasLines: [],
  };
  return stripParentViewAfterBoundedContextMove(view, slice, bcId);
}

export function buildBoardViewFromBoundedContextPayload(
  payload: BoardClipboardPayload,
  options: {
    id: string;
    name: string;
    modelingMode: ModelingMode;
    workshopFormat: WorkshopFormat;
  },
): BoardView {
  const pasteTarget = detailViewPasteTarget(boundsForClipboardPayload(payload));
  const remapped = remapClipboardForPaste(payload, pasteTarget.x, pasteTarget.y);
  const view = createEmptyBoardView({
    id: options.id,
    name: options.name,
    modelingMode: options.modelingMode,
    workshopFormat: options.workshopFormat,
    elements: remapped.elements,
    relations: remapped.relations,
    boundedContexts: remapped.boundedContexts,
    contextRelations: remapped.contextRelations,
    viewport: { x: 0, y: 0, zoom: 1 },
  });
  return { ...view, viewport: initialViewportForDetailView(view) };
}
