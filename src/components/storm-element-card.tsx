"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Clock,
  ExternalLink,
  ImageIcon,
  Info,
  LayoutDashboard,
  Link2,
  Maximize2,
  RotateCcw,
  RotateCw,
} from "lucide-react";

import { ProgressMarkBadge } from "@/components/progress-mark-badge";
import { DescriptionEditorDialog } from "@/components/description-editor-dialog";
import { DescriptionMarkdownContent } from "@/components/description-markdown-content";
import { isPointerOverClipboardDrop } from "@/lib/board-clipboard";
import { activateBoardLink, linkDestinationPreview, linkHasTarget } from "@/lib/board-link";
import { imageFitStyle, imageHasSource } from "@/lib/board-image";
import { useBoardImageSrc } from "@/lib/use-board-image-src";
import { CardDetailZoomDialog } from "@/components/card-detail-zoom-dialog";
import { ImagePreviewDialog } from "@/components/image-preview-dialog";
import { resolveBuildingBlockViewNavigation } from "@/lib/building-block-view";
import { resolveElementLinkedView } from "@/lib/view-navigation";
import {
  ELEMENT_STYLES,
  elementCardShapePresentation,
  resolveElementStyle,
} from "@/lib/element-styles";
import {
  cardAttributeLines,
  cardMethodLines,
  cardShowsDescription,
} from "@/lib/card-preview";
import {
  cardWebLinkHref,
  cardWebLinkLabel,
  elementWebLinks,
} from "@/lib/card-web-links";
import {
  elementDimmedBySelectionFilter,
  isSelectionFilterActive,
} from "@/lib/canvas-selection-filter";
import {
  elementDimmedByTypeVisibilityFilter,
  isTypeVisibilityFilterActive,
} from "@/lib/canvas-type-visibility-filter";
import { matchElementSearch, normalizeSearchQuery } from "@/lib/element-search";
import {
  effectiveElementRotation,
  normalizeRotationDegrees,
  snapRotationDegrees,
} from "@/lib/element-rotation";
import { computeRegionRectForResize, type RegionResizeHandle } from "@/lib/region-resize";
import { cssStackingZIndex, isStackingContainerType } from "@/lib/element-z-order";
import { expandCanvasMoveSet, selectionItemCount } from "@/lib/selection-move";
import { resolveRegionLabelInk, resolveRegionPaint } from "@/lib/region-style";
import {
  elementToBoundedContext,
  elementToSwimlane,
  regionElementLocked,
} from "@/lib/region-elements";
import type { ConnectorEndpoint } from "@/types/board-connector";
import { HighlightedText } from "@/components/highlighted-text";
import { elementCardTypeCaption, elementTypeLabel, useT } from "@/i18n";
import {
  cardDisplaySizeEffective,
  cardShowsDescriptionForDisplay,
  cardShowsOnCardDetailsForDisplay,
  cardShowsTypeCaptionForDisplay,
  elementSupportsCardDisplaySize,
} from "@/lib/card-display-size";
import { resolveCardPaint } from "@/lib/card-appearance";
import { resolveNoteColor } from "@/lib/note-colors";
import { isDraftNote, isLegacyDefaultNote } from "@/lib/note-variant";
import { NOTE_COMPACT_SIZE_PX, resolveNoteCompactLayout } from "@/lib/note-compact";
import { useIsCoarsePointer } from "@/lib/use-media-query";
import {
  findMeasureForHotspotInBoard,
  hotspotRefKey,
} from "@/lib/board-hotspots";
import { useStormBoardStore } from "@/store/storm-board-store";
import { ACTION_TYPE_COLORS } from "@/types/actions-view";
import {
  elementTypesForMode,
  isNoteLike,
  supportsArchDrilldown,
  type StormElement,
} from "@/types/storm-element";

const DRAG_THRESHOLD_PX = 6;
const MIN_SIZE = 40;
const ROTATION_SNAP_STEP = 15;
const LONG_PRESS_MS = 500;
const LONG_PRESS_MOVE_CANCEL_PX = 10;
type ResizeHandle = RegionResizeHandle;

const LAYOUT_REGION_MIN_SIZE = 80;

const HANDLE_POSITIONS: Record<ResizeHandle, string> = {
  n: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize",
  s: "left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-ns-resize",
  e: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
  w: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
  ne: "right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize",
  nw: "left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize",
  se: "right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize",
  sw: "left-0 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize",
};

export interface StormElementCardProps {
  element: StormElement;
  selected: boolean;
  selectedIds: string[];
  connecting: boolean;
  isRelationTargetHint: boolean;
  relationMode: boolean;
  zoom: number;
  onSelect: (id: string, additive: boolean) => void;
  onMoveMany: (updates: {
    elements?: Array<{ id: string; x: number; y: number }>;
    swimlanes?: Array<{ id: string; x: number; y: number }>;
    boundedContexts?: Array<{ id: string; x: number; y: number }>;
  }) => void;
  onResize: (id: string, patch: { x: number; y: number; width: number; height: number }) => void;
  onStartConnect: (id: string) => void;
  onCompleteConnect: (id: string) => void;
}

export function StormElementCard({
  element,
  selected,
  selectedIds,
  connecting,
  isRelationTargetHint,
  relationMode,
  zoom,
  onSelect,
  onMoveMany,
  onResize,
  onStartConnect,
  onCompleteConnect,
}: StormElementCardProps) {
  const t = useT();
  const customCardTypes = useStormBoardStore((s) => s.customCardTypes);
  const style = resolveElementStyle(element, customCardTypes);
  const w = element.width ?? style.defaultWidth;
  const h = element.height ?? style.defaultHeight;
  const rotation = effectiveElementRotation(element.rotation, style.rotation);
  const draggedRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const draftRef = useRef(element.label);
  const editingRef = useRef(false);
  const [editing, setEditing] = useState(false);
  const [descriptionEditorOpen, setDescriptionEditorOpen] = useState(false);
  const [draft, setDraft] = useState(element.label);
  const updateElement = useStormBoardStore((s) => s.updateElement);
  const isNote = element.type === "note";
  const isDraftNoteCard = isDraftNote(element);
  const isLegacyNoteCard = isLegacyDefaultNote(element);
  const isInstruction = element.type === "instruction";
  const isLink = element.type === "link";
  const isImage = element.type === "image";
  const isAggregate = element.type === "aggregate";
  const isSubdomain = element.type === "subdomain";
  const isWhitebox = element.type === "archWhitebox";
  const isCloudBoundary = element.type === "cloudBoundary";
  const isSwimlane = element.type === "swimlane";
  const isBoundedContextRegion = element.type === "boundedContext";
  const isLayoutRegion = isSwimlane || isBoundedContextRegion;
  const isBoundary =
    isAggregate || isSubdomain || isWhitebox || isCloudBoundary || isLayoutRegion;
  const regionPaint = isSwimlane
    ? resolveRegionPaint("swimlane", elementToSwimlane(element)!)
    : isBoundedContextRegion
      ? resolveRegionPaint("boundedContext", elementToBoundedContext(element)!)
      : null;
  const noteLike = isNoteLike(element.type);
  const linkReady = isLink && linkHasTarget(element);
  const imageReady = isImage && imageHasSource(element);
  const { src: imageSrc, loading: imageLoading } = useBoardImageSrc(element);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
  const [cardZoomOpen, setCardZoomOpen] = useState(false);
  const linkKind = element.metadata?.linkKind ?? "external";
  const noteColors = isNote ? resolveNoteColor(element.metadata?.noteColor) : null;
  const cardPaint = resolveCardPaint(element, style, noteColors);
  const colors = {
    bg: cardPaint.backgroundColor,
    border: cardPaint.borderColor,
    text: cardPaint.ink,
    fillHex: cardPaint.fillHex,
  };
  const regionSource =
    isSwimlane
      ? elementToSwimlane(element)!
      : isBoundedContextRegion
        ? elementToBoundedContext(element)!
        : null;
  const regionTextInk =
    regionPaint != null && regionSource != null
      ? resolveRegionLabelInk(isSwimlane ? "swimlane" : "boundedContext", regionSource)
      : isBoundary
        ? resolveRegionLabelInk("swimlane", {
            color: colors.fillHex,
            fillOpacity: cardPaint.fillOpacity,
          })
        : null;
  const showArchDrilldown = supportsArchDrilldown(element.type) && !editing;
  const boundaryTextInset = isBoundary && showArchDrilldown;
  const cardInk = regionTextInk?.ink ?? colors.text;
  const captionInk = regionTextInk?.captionInk;
  const modelingMode = useStormBoardStore((s) => s.modelingMode);
  const typeCaption = elementCardTypeCaption(t, element, customCardTypes, modelingMode);
  const inActiveMode =
    isLayoutRegion ||
    (element.type === "customCard"
      ? modelingMode === "freeform"
      : elementTypesForMode(modelingMode).includes(element.type));
  const focusMode = useStormBoardStore((s) => s.focusMode);
  const paletteType = useStormBoardStore((s) => s.paletteType);
  const searchQuery = useStormBoardStore((s) => s.searchQuery);
  const selectionFilterEnabled = useStormBoardStore((s) => s.selectionFilterEnabled);
  const selectedElementIds = useStormBoardStore((s) => s.selectedElementIds);
  const hiddenElementTypes = useStormBoardStore((s) => s.hiddenElementTypes);
  const hiddenCustomTypeIds = useStormBoardStore((s) => s.hiddenCustomTypeIds);
  const notesCompact = useStormBoardStore((s) => s.notesCompact);
  const editingElementId = useStormBoardStore((s) => s.editingElementId);
  const views = useStormBoardStore((s) => s.views);
  const activeViewId = useStormBoardStore((s) => s.activeViewId);
  const openBuildingBlockView = useStormBoardStore((s) => s.openBuildingBlockView);
  const navigateBuildingBlockViewLink = useStormBoardStore((s) => s.navigateBuildingBlockViewLink);
  const followElementLinkedView = useStormBoardStore((s) => s.followElementLinkedView);
  const setActiveView = useStormBoardStore((s) => s.setActiveView);
  const selectMeasure = useStormBoardStore((s) => s.selectMeasure);
  const linkHighlight = useStormBoardStore((s) => s.measureHotspotLinkHighlight);
  const clearLinkHighlight = useStormBoardStore((s) => s.clearMeasureHotspotLinkHighlight);
  const hotspotLinkedMeasure =
    element.type === "hotspot"
      ? findMeasureForHotspotInBoard(views, activeViewId, element.id)
      : undefined;
  const hotspotLinkFlash =
    element.type === "hotspot" &&
    linkHighlight?.hotspotKey === hotspotRefKey(activeViewId, element.id);
  const viewNameById = Object.fromEntries(views.map((v) => [v.id, v.name]));
  const linkPreview = isLink
    ? linkDestinationPreview(element, { viewNameById })
    : null;
  const archNav = supportsArchDrilldown(element.type)
    ? resolveBuildingBlockViewNavigation(element, activeViewId, views)
    : null;
  const linkedBoardView =
    !isLink && !supportsArchDrilldown(element.type)
      ? resolveElementLinkedView(element, views)
      : null;
  const searchActive = Boolean(normalizeSearchQuery(searchQuery));
  const searchHit = searchActive
    ? matchElementSearch(element, searchQuery, { viewNameById })
    : null;
  const dimForFocus = focusMode && element.type !== paletteType;
  const dimForSearch = searchActive && !searchHit?.match;
  const dimForSelection = elementDimmedBySelectionFilter(
    element.id,
    selectionFilterEnabled,
    selectedElementIds,
  );
  const selectionHighlightActive = isSelectionFilterActive(
    selectionFilterEnabled,
    selectedElementIds,
  );
  const dimForTypeVisibility = elementDimmedByTypeVisibilityFilter(
    element,
    hiddenElementTypes,
    hiddenCustomTypeIds,
  );
  const dimmed = dimForFocus || dimForSearch || dimForSelection || dimForTypeVisibility;
  const typeVisibilityFilterActive = isTypeVisibilityFilterActive(
    hiddenElementTypes,
    hiddenCustomTypeIds,
  );
  const hiddenTypeLabel =
    element.type === "customCard"
      ? customCardTypes.find((ct) => ct.id === element.metadata?.customTypeId)?.name ??
        elementTypeLabel(t, element.type)
      : elementTypeLabel(t, element.type);
  const searchEmphasize = Boolean(searchHit?.emphasizeCard);
  const [noteHoverExpanded, setNoteHoverExpanded] = useState(false);
  const noteCompactLayout = resolveNoteCompactLayout(element, notesCompact);
  const noteCompactCollapsed =
    noteCompactLayout && !selected && !editing && !noteHoverExpanded;
  const displaySize = cardDisplaySizeEffective(element, { noteCompactCollapsed });
  const showTypeCaption = cardShowsTypeCaptionForDisplay(element, displaySize);
  const showDetails = cardShowsOnCardDetailsForDisplay(element, displaySize);
  const attrLines =
    displaySize !== "titleOnly" && element.metadata?.showAttributesOnCard
      ? cardAttributeLines(element, { viewNameById })
      : [];
  const methodLines =
    displaySize !== "titleOnly" && element.metadata?.showMethodsOnCard
      ? cardMethodLines(element)
      : [];
  const webLinks =
    displaySize !== "titleOnly" && element.metadata?.showWebLinksOnCard
      ? elementWebLinks(element)
      : [];
  const showDescription = cardShowsDescriptionForDisplay(element, displaySize);
  const cardZoomAvailable =
    displaySize !== "full" &&
    elementSupportsCardDisplaySize(element.type) &&
    !noteCompactCollapsed &&
    !isLayoutRegion;
  const isCoarsePointer = useIsCoarsePointer();
  // Fine pointers: the relation handle shows on hover, and on keyboard focus
  // (`:focus-visible` only — a mouse click must not pin it open). Touch has no
  // hover, so keep it while the card is selected or a connect gesture is in progress.
  const relationHandlePinned =
    isCoarsePointer && (selected || connecting || relationMode || isRelationTargetHint);
  const linkedMeasureAccent = hotspotLinkedMeasure
    ? ACTION_TYPE_COLORS[hotspotLinkedMeasure.item.actionType]
    : null;

  const layoutW = noteCompactCollapsed ? NOTE_COMPACT_SIZE_PX : w;
  const layoutH = noteCompactCollapsed ? NOTE_COMPACT_SIZE_PX : h;

  const cardW = element.width ?? style.defaultWidth;
  const cardH = element.height ?? style.defaultHeight;
  const shapePresentation = elementCardShapePresentation(style.shape, cardW, cardH);
  const shapeStyle =
    shapePresentation.borderRadiusPx !== undefined
      ? { borderRadius: shapePresentation.borderRadiusPx }
      : undefined;
  /** Leave room for the relation control at top-right (same row, no overlap). */
  const linkedViewControlClass = isCoarsePointer
    ? "right-10 top-1.5 z-30"
    : "right-8 top-1.5 z-30";

  const setDraftValue = (value: string) => {
    draftRef.current = value;
    setDraft(value);
  };

  const beginEdit = () => {
    setDraftValue(element.label);
    editingRef.current = true;
    setEditing(true);
  };

  const commitLabel = (value: string) => {
    if (!editingRef.current) return;
    editingRef.current = false;
    const next = value.trim() || elementTypeLabel(t, element.type);
    setEditing(false);
    if (next !== element.label) {
      useStormBoardStore.getState().updateElement(element.id, { label: next });
    }
  };

  const cancelEdit = () => {
    if (!editingRef.current) return;
    editingRef.current = false;
    setDraftValue(element.label);
    setEditing(false);
  };

  useEffect(() => {
    if (!editing) return;
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.select();
  }, [editing]);

  useEffect(() => {
    if (editingElementId !== element.id) return;
    beginEdit();
    useStormBoardStore.getState().clearEditingElementId();
  }, [editingElementId, element.id]);

  useEffect(() => {
    if (!selected && editingRef.current) {
      commitLabel(draftRef.current);
    }
  }, [selected]);

  useEffect(() => {
    if (!hotspotLinkFlash) return;
    const timer = window.setTimeout(() => clearLinkHighlight(), 1600);
    return () => window.clearTimeout(timer);
  }, [hotspotLinkFlash, clearLinkHighlight]);

  useEffect(() => {
    if (!editing) {
      setDraftValue(element.label);
    }
  }, [element.label, editing]);

  const connectorEndpointForSelf = (): ConnectorEndpoint => {
    if (isBoundedContextRegion) return { attach: "boundedContext", id: element.id };
    if (isSwimlane) return { attach: "swimlane", id: element.id };
    return { attach: "element", id: element.id };
  };

  const handleConnectAt = () => {
    if (connecting) onCompleteConnect(element.id);
    else onStartConnect(element.id);
  };

  const openElementContextMenu = (clientX: number, clientY: number) => {
    if (editing) commitLabel(draftRef.current);
    const store = useStormBoardStore.getState();
    if (!store.selectedElementIds.includes(element.id)) {
      store.selectElement(element.id);
    }
    const ids = store.selectedElementIds.includes(element.id)
      ? store.selectedElementIds
      : [element.id];
    store.openContextMenu(
      clientX,
      clientY,
      ids.length > 1 ? { kind: "elements", ids } : { kind: "element", id: element.id },
    );
  };

  const startResize = (handle: ResizeHandle, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    useStormBoardStore.getState().beginGesture();

    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { x: element.x, y: element.y, width: w, height: h };

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      const { x, y, width, height } = computeRegionRectForResize(
        orig,
        handle,
        dx,
        dy,
        isLayoutRegion ? LAYOUT_REGION_MIN_SIZE : MIN_SIZE,
      );
      onResize(element.id, { x, y, width, height });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      useStormBoardStore.getState().endGesture();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startRotate = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    useStormBoardStore.getState().beginGesture();

    const card = e.currentTarget.parentElement;
    if (!card) {
      useStormBoardStore.getState().endGesture();
      return;
    }

    const centerOf = () => {
      const rect = card.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    };

    const angleAt = (clientX: number, clientY: number) => {
      const c = centerOf();
      return (Math.atan2(clientY - c.y, clientX - c.x) * 180) / Math.PI;
    };

    const startPointerAngle = angleAt(e.clientX, e.clientY);
    const startRotation = rotation;

    const onMove = (ev: PointerEvent) => {
      const delta = angleAt(ev.clientX, ev.clientY) - startPointerAngle;
      let next = startRotation + delta;
      if (ev.shiftKey) next = snapRotationDegrees(next, ROTATION_SNAP_STEP);
      else next = normalizeRotationDegrees(next);
      useStormBoardStore.getState().updateElement(element.id, { rotation: next });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      useStormBoardStore.getState().endGesture();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const typeCaptionClass = [
    "w-full shrink-0 font-medium leading-tight tracking-wide",
    displaySize === "compact" ? "text-[0.55rem]" : "text-[0.62rem]",
    regionTextInk ? "opacity-90" : "opacity-70",
    showDetails || noteLike || isBoundary || isLink ? "text-left" : "text-center",
  ].join(" ");

  const labelClass = [
    "font-semibold leading-tight",
    displaySize === "titleOnly"
      ? "line-clamp-2 w-full text-[0.68rem] text-left"
      : displaySize === "compact"
        ? "text-[0.65rem]"
        : "text-xs",
    noteLike && !showDetails
      ? "line-clamp-6 w-full whitespace-pre-wrap text-left"
      : showDetails || isBoundary
        ? "line-clamp-2 w-full text-left"
        : displaySize === "titleOnly"
          ? ""
          : "line-clamp-3 text-center",
  ].join(" ");

  const detailTextClass =
    displaySize === "compact" ? "text-[0.55rem] leading-snug" : "text-[0.62rem] leading-snug";

  const editorClass = [
    "w-full resize-none bg-transparent font-semibold leading-tight outline-none ring-0",
    displaySize === "compact" ? "text-[0.65rem]" : "text-xs",
    noteLike ? "h-full whitespace-pre-wrap text-left" : showDetails || isBoundary ? "text-left" : "text-center",
  ].join(" ");

  return (
    <div
      className="group absolute select-none touch-manipulation"
      style={{
        left: element.x,
        top: element.y,
        width: layoutW,
        height: layoutH,
        transform: rotation ? `rotate(${rotation}deg)` : undefined,
        transformOrigin: "center center",
        zIndex:
          cssStackingZIndex(element, {
            containerBackground: isStackingContainerType(element.type),
            // Boundary containers stay behind contents — don't elevate them over members.
            elevated:
              !isBoundary &&
              (selected ||
                connecting ||
                editing ||
                searchEmphasize ||
                (noteCompactLayout && noteHoverExpanded)),
            highlighted:
              (focusMode && !dimForFocus) ||
              (searchActive && Boolean(searchHit?.match)) ||
              (selectionFilterEnabled && selectedElementIds.length > 0 && selected) ||
              (typeVisibilityFilterActive && !dimForTypeVisibility),
          }),
        opacity: dimmed ? 0.28 : undefined,
        filter: dimmed ? "saturate(0.55) brightness(0.72)" : undefined,
        transition: "opacity 120ms ease, filter 120ms ease, width 120ms ease, height 120ms ease",
      }}
      onPointerEnter={() => {
        if (noteCompactLayout && !selected && !editing) {
          setNoteHoverExpanded(true);
        }
      }}
      onPointerLeave={() => {
        if (noteHoverExpanded) setNoteHoverExpanded(false);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        if (editing) {
          e.stopPropagation();
          return;
        }
        const live = useStormBoardStore.getState();
        if (live.relationMode && e.shiftKey) return;
        e.stopPropagation();
        if (live.relationMode && isLayoutRegion) {
          const target = connectorEndpointForSelf();
          const draft = live.connectorDraftSource;
          if (draft) {
            live.connectEndpoints(draft, target);
            live.setConnectorDraftSource(null);
          } else {
            live.setConnectorDraftSource(target);
          }
          onSelect(element.id, false);
          return;
        }
        if (isLayoutRegion && regionElementLocked(element)) return;
        if (live.interactionMode === "view" && !live.relationMode) {
          onSelect(element.id, e.shiftKey || e.metaKey || e.ctrlKey);
          return;
        }
        draggedRef.current = false;
        useStormBoardStore.getState().beginGesture();

        const startX = e.clientX;
        const startY = e.clientY;
        const isTouch = e.pointerType === "touch";
        let longPressTriggered = false;
        let longPressTimer: ReturnType<typeof setTimeout> | null = null;

        const cancelLongPress = () => {
          if (longPressTimer) {
            clearTimeout(longPressTimer);
            longPressTimer = null;
          }
        };

        if (isTouch) {
          longPressTimer = setTimeout(() => {
            longPressTriggered = true;
            cancelLongPress();
            openElementContextMenu(startX, startY);
          }, LONG_PRESS_MS);
        }

        const store = useStormBoardStore.getState();
        const multiSelected =
          selected &&
          selectedIds.includes(element.id) &&
          selectionItemCount({
            elementIds: selectedIds,
            swimlaneIds: store.selectedSwimlaneIds,
            boundedContextIds: store.selectedBoundedContextIds,
          }) > 1;

        const baseSelection = multiSelected
          ? {
              elementIds: selectedIds,
              swimlaneIds: store.selectedSwimlaneIds,
              boundedContextIds: store.selectedBoundedContextIds,
            }
          : {
              elementIds: [element.id],
              swimlaneIds: [] as string[],
              boundedContextIds: [] as string[],
            };

        const moveSet = expandCanvasMoveSet(
          store.elements,
          store.swimlanes,
          store.boundedContexts,
          baseSelection,
        );

        const elementOrigins = new Map(
          store.elements
            .filter((el) => moveSet.elementIds.includes(el.id))
            .map((el) => [el.id, { x: el.x, y: el.y }] as const),
        );
        const swimlaneOrigins = new Map(
          store.swimlanes
            .filter((lane) => moveSet.swimlaneIds.includes(lane.id) && !lane.locked)
            .map((lane) => [lane.id, { x: lane.x ?? 0, y: lane.y }] as const),
        );
        const bcOrigins = new Map(
          store.boundedContexts
            .filter((bc) => moveSet.boundedContextIds.includes(bc.id) && !bc.locked)
            .map((bc) => [bc.id, { x: bc.x, y: bc.y }] as const),
        );

        const buildUpdates = (worldDx: number, worldDy: number) => {
          const orderedElementIds = [
            element.id,
            ...moveSet.elementIds.filter((id) => id !== element.id),
          ];
          return {
            elements: orderedElementIds.flatMap((id) => {
              const orig = elementOrigins.get(id);
              if (!orig) return [];
              return [{ id, x: orig.x + worldDx, y: orig.y + worldDy }];
            }),
            swimlanes: Array.from(swimlaneOrigins.entries()).map(([id, orig]) => ({
              id,
              x: orig.x + worldDx,
              y: orig.y + worldDy,
            })),
            boundedContexts: Array.from(bcOrigins.entries()).map(([id, orig]) => ({
              id,
              x: orig.x + worldDx,
              y: orig.y + worldDy,
            })),
          };
        };

        const onMoveEv = (ev: PointerEvent) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          if (
            isTouch &&
            longPressTimer &&
            Math.hypot(dx, dy) >= LONG_PRESS_MOVE_CANCEL_PX
          ) {
            cancelLongPress();
          }
          if (longPressTriggered) return;
          if (Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
            draggedRef.current = true;
          }
          if (relationMode && !draggedRef.current) return;
          const overClip = isPointerOverClipboardDrop(ev.clientX, ev.clientY);
          useStormBoardStore.getState().setClipboardDropHighlight(overClip);
          if (overClip) {
            // Park selection at origin while hovering the clipboard drop zone.
            onMoveMany(buildUpdates(0, 0));
            return;
          }
          onMoveMany(buildUpdates(dx / zoom, dy / zoom));
        };

        const onUp = (ev: PointerEvent) => {
          window.removeEventListener("pointermove", onMoveEv);
          window.removeEventListener("pointerup", onUp);
          cancelLongPress();
          if (longPressTriggered) {
            useStormBoardStore.getState().endGesture();
            return;
          }
          useStormBoardStore.getState().endGesture();
          useStormBoardStore.getState().setClipboardDropHighlight(false);

          if (draggedRef.current && isPointerOverClipboardDrop(ev.clientX, ev.clientY)) {
            // Restore pre-drag positions, then cut into clipboard.
            onMoveMany(buildUpdates(0, 0));
            useStormBoardStore.getState().moveToClipboard({
              elementIds: moveSet.elementIds,
              swimlaneIds: moveSet.swimlaneIds,
              boundedContextIds: moveSet.boundedContextIds,
            });
            return;
          }

          if (draggedRef.current) return;

          if (isRelationTargetHint) {
            onCompleteConnect(element.id);
            return;
          }

          if (relationMode) {
            handleConnectAt();
            return;
          }

          onSelect(element.id, e.shiftKey);
        };

        window.addEventListener("pointermove", onMoveEv);
        window.addEventListener("pointerup", onUp);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (relationMode) return;
        onSelect(element.id, false);
        if (isLink && linkReady) {
          const result = activateBoardLink(element);
          if (!result.ok) window.alert(result.reason);
          return;
        }
        if (isImage && imageSrc) {
          setImagePreviewOpen(true);
          return;
        }
        beginEdit();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openElementContextMenu(e.clientX, e.clientY);
      }}
    >
      <div
        data-storm-element-card
        className={[
          "relative flex h-full w-full border px-2 py-1 shadow-[0_1px_0_rgba(0,0,0,0.04)] transition-[box-shadow,border-color]",
          noteCompactCollapsed ? "items-center justify-center px-0 py-0" : "",
          displaySize === "compact" && !noteCompactCollapsed ? "px-1.5 py-0.5" : "",
          displaySize === "titleOnly" && !noteCompactCollapsed ? "px-1.5 py-1" : "",
          isLink && !editing
            ? "flex-row items-center gap-2 overflow-hidden"
            : isImage && !editing
              ? "flex-col items-stretch justify-start gap-1 overflow-hidden p-1"
            : showDetails || noteLike || isBoundary || (isLink && editing)
              ? "flex-col items-stretch justify-start gap-0.5 overflow-x-hidden overflow-y-auto"
              : "flex-col items-center justify-center",
          shapePresentation.className,
          selected || editing ? "ring-2 ring-[var(--accent)]" : "",
          hotspotLinkFlash ? "ring-2 ring-[var(--accent-2)] shadow-md" : "",
          connecting ? "ring-2 ring-[var(--accent-2)] shadow-md" : "",
          searchEmphasize && !selected && !editing && !connecting
            ? "ring-2 ring-[var(--accent-2)] shadow-md"
            : "",
          isRelationTargetHint ? "ring-2 ring-[var(--accent-2)]/50" : "",
          relationMode && !connecting ? "cursor-crosshair" : "",
          !inActiveMode && !dimmed
            ? "opacity-70 outline outline-1 outline-dashed outline-[var(--muted)]"
            : "",
          !inActiveMode && dimmed ? "outline outline-1 outline-dashed outline-[var(--muted)]" : "",
          isBoundary ? "border-2" : "",
          isLink && linkReady ? "hover:shadow-[0_2px_8px_rgba(0,0,0,0.08)]" : "",
        ].join(" ")}
        style={{
          ...shapeStyle,
          backgroundColor: regionPaint ? regionPaint.backgroundColor : colors.bg,
          borderColor: regionPaint ? regionPaint.borderColor : colors.border,
          color: cardInk,
          borderStyle:
            isDraftNoteCard ||
            isLegacyNoteCard ||
            isWhitebox ||
            isLayoutRegion ||
            (isLink && !linkReady) ||
            (isImage && !imageReady)
              ? "dashed"
              : undefined,
          borderWidth: isDraftNoteCard ? 2 : undefined,
          borderLeftWidth: isInstruction ? 4 : undefined,
        }}
        title={
          dimForSelection
            ? t("chrome.filterSelectionDimmed")
            : dimForSearch
            ? t("panels.noSearchHit")
            : dimForTypeVisibility
              ? t("panels.cardTypeHiddenDimmed", { type: hiddenTypeLabel })
            : dimForFocus
              ? t("panels.cardFocusDimmed", { type: elementTypeLabel(t, paletteType) })
              : !inActiveMode
                ? t("panels.cardWrongMode")
                : isLink
                  ? linkReady
                    ? linkKind === "view"
                      ? t("panels.openViewDblClick", { suffix: linkPreview ? `: ${linkPreview}` : "" })
                      : t("panels.openLinkDblClick", { suffix: linkPreview ? `: ${linkPreview}` : "" })
                    : t("panels.cardSetLinkTarget")
                  : isImage
                    ? imageSrc
                      ? t("detailSidebar.image.openPreview")
                      : imageReady
                        ? t("detailSidebar.image.loading")
                        : t("detailSidebar.image.noSource")
                  : isAggregate
                  ? t("panels.cardAggregateHint")
                  : isSubdomain
                    ? t("panels.cardSubdomainHint")
                    : isWhitebox
                      ? t("panels.whiteboxScope")
                      : isInstruction
                        ? t("panels.instructionHint")
                        : supportsArchDrilldown(element.type)
                          ? t("panels.cardDrilldownHint")
                          : undefined
        }
      >
        {noteCompactCollapsed ? (
          <Info className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
        ) : null}
        <div className={noteCompactCollapsed ? "hidden" : "contents"}>
        {hotspotLinkedMeasure && linkedMeasureAccent && !editing ? (
          <div
            className={[
              "pointer-events-none absolute bottom-1.5 left-0 top-1.5 w-1 rounded-full opacity-90",
              linkedMeasureAccent.bg,
            ].join(" ")}
            aria-hidden
          />
        ) : null}
        {hotspotLinkedMeasure && !editing ? (
          <button
            type="button"
            className={[
              "absolute bottom-0.5 left-1/2 z-10 flex max-w-[calc(100%-0.5rem)] -translate-x-1/2 items-center gap-0.5 truncate rounded-full border border-[var(--border)] bg-white/95 px-1.5 py-0.5 text-[0.58rem] font-medium leading-tight text-[var(--text)] shadow-sm transition",
              selected
                ? "opacity-100"
                : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100",
            ].join(" ")}
            title={t("actionsView.hotspots.measurePillTitle", {
              title: hotspotLinkedMeasure.item.title,
            })}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setActiveView(hotspotLinkedMeasure.actionsViewId, { viaNavigationLink: true });
              selectMeasure(hotspotLinkedMeasure.item.id);
            }}
          >
            <Link2 className="h-2.5 w-2.5 shrink-0 text-[var(--accent-2)]" aria-hidden />
            <span className="truncate">{hotspotLinkedMeasure.item.title}</span>
          </button>
        ) : null}
        {element.metadata?.progressMark ? (
          <ProgressMarkBadge mark={element.metadata.progressMark} />
        ) : null}
        {isImage && !editing ? (
          <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
            {showTypeCaption ? (
              <span className={[typeCaptionClass, "px-0.5"].join(" ")}>{typeCaption}</span>
            ) : null}
            <button
              type="button"
              className={[
                "relative mt-0.5 min-h-[3rem] w-full flex-1 overflow-hidden rounded-md border border-black/10 bg-black/5",
                imageSrc ? "cursor-zoom-in hover:ring-2 hover:ring-[var(--accent)]/40" : "cursor-default",
              ].join(" ")}
              disabled={!imageSrc}
              title={imageSrc ? t("detailSidebar.image.openPreview") : undefined}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                if (imageSrc) setImagePreviewOpen(true);
              }}
            >
              {imageSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageSrc}
                  alt={element.label}
                  className="h-full w-full"
                  style={{ objectFit: imageFitStyle(element.metadata?.imageFit) }}
                  draggable={false}
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-[0.62rem] opacity-60">
                  <ImageIcon className="h-5 w-5" aria-hidden />
                  <span>{imageLoading ? t("detailSidebar.image.loading") : t("detailSidebar.image.noSource")}</span>
                </div>
              )}
            </button>
            <span className="truncate px-0.5 text-left text-[0.62rem] font-semibold leading-tight">
              {element.label}
            </span>
          </div>
        ) : isLink && !editing ? (
          <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
            {showTypeCaption ? <span className={typeCaptionClass}>{typeCaption}</span> : null}
            <div className="mt-0.5 flex min-h-0 flex-1 flex-row items-center gap-2 overflow-hidden">
            <button
              type="button"
              title={linkReady ? t("panels.openLink") : t("panels.noLinkTarget")}
              aria-label={linkReady ? t("panels.openLink") : t("panels.noLinkTarget")}
              disabled={!linkReady}
              className={[
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-current/20",
                linkReady
                  ? "bg-white/75 opacity-90 hover:opacity-100"
                  : "cursor-default bg-white/40 opacity-50",
              ].join(" ")}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                if (!linkReady) return;
                const result = activateBoardLink(element);
                if (!result.ok) window.alert(result.reason);
              }}
            >
              {linkKind === "view" ? (
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              )}
            </button>
            <div className="min-w-0 flex-1 text-left">
              {searchActive && searchHit?.inLabel ? (
                <HighlightedText
                  text={element.label}
                  query={searchQuery}
                  className="block truncate text-xs font-semibold leading-tight"
                />
              ) : (
                <span className="block truncate text-xs font-semibold leading-tight">
                  {element.label}
                </span>
              )}
              <span
                className={[
                  "mt-0.5 block truncate text-[0.62rem] leading-tight",
                  linkPreview ? "opacity-75" : "italic opacity-50",
                ].join(" ")}
              >
                {linkPreview ?? (linkKind === "view" ? t("panels.pickView") : t("panels.setUrl"))}
              </span>
            </div>
            </div>
          </div>
        ) : (
          <>
        <div className={boundaryTextInset ? "w-full shrink-0 pl-7" : "contents"}>
        {showTypeCaption ? (
          <span
            className={typeCaptionClass}
            style={captionInk ? { color: captionInk } : undefined}
          >
            {typeCaption}
            {isDraftNoteCard ? (
              <span className="ml-1 rounded border border-dashed border-current/40 px-1 py-px text-[0.55rem] font-semibold uppercase tracking-wide opacity-80">
                {t("panels.noteDraftBadge")}
              </span>
            ) : null}
          </span>
        ) : null}
        {editing ? (
          noteLike ? (
            <textarea
              ref={inputRef as React.RefObject<HTMLTextAreaElement>}
              className={editorClass}
              value={draft}
              rows={4}
              aria-label={t("panels.editTitle")}
              onChange={(e) => setDraftValue(e.target.value)}
              onPointerDown={(e) => e.stopPropagation()}
              onBlur={() => commitLabel(draftRef.current)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") {
                  e.preventDefault();
                  cancelEdit();
                } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  commitLabel(draftRef.current);
                }
              }}
            />
          ) : (
            <input
              ref={inputRef as React.RefObject<HTMLInputElement>}
              type="text"
              className={editorClass}
              value={draft}
              aria-label={t("panels.editTitle")}
              onChange={(e) => setDraftValue(e.target.value)}
              onPointerDown={(e) => e.stopPropagation()}
              onBlur={() => commitLabel(draftRef.current)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") {
                  e.preventDefault();
                  cancelEdit();
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  commitLabel(draftRef.current);
                }
              }}
            />
          )
        ) : searchActive && searchHit?.inLabel ? (
          <HighlightedText
            text={element.label}
            query={searchQuery}
            className={[labelClass, isBoundary ? "border-b border-current/20 pb-1" : ""].join(" ")}
          />
        ) : (
          <span
            className={[labelClass, isBoundary ? "border-b border-current/20 pb-1" : ""].join(" ")}
          >
            {element.label}
          </span>
        )}
        {!editing && showDescription && (
          <div
            className="w-full cursor-text rounded-sm hover:bg-black/[0.04]"
            title={t("detailSidebar.description.openWysiwyg")}
            onDoubleClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              if (relationMode) return;
              onSelect(element.id, false);
              setDescriptionEditorOpen(true);
            }}
          >
            <DescriptionMarkdownContent
              markdown={element.description}
              className="w-full text-left text-[0.65rem] leading-snug opacity-80"
            />
          </div>
        )}
        {!editing && attrLines.length > 0 && (
          <ul className={["w-full min-w-0 list-none space-y-0.5 text-left opacity-85", detailTextClass].join(" ")}>
            {attrLines.slice(0, 8).map((line, i) => (
              <li key={`${i}-${line}`} className="whitespace-pre-wrap break-words">
                {searchActive && searchHit?.inAttributes ? (
                  <HighlightedText text={line} query={searchQuery} />
                ) : (
                  line
                )}
              </li>
            ))}
            {attrLines.length > 8 && (
              <li className="opacity-60">{t("panels.moreLines", { n: attrLines.length - 8 })}</li>
            )}
          </ul>
        )}
        {!editing && methodLines.length > 0 && (
          <ul
            className={[
              "w-full min-w-0 list-none space-y-0.5 border-t border-current/15 pt-0.5 text-left opacity-85",
              detailTextClass,
            ].join(" ")}
          >
            {methodLines.slice(0, 8).map((line, i) => (
              <li key={`${i}-${line}`} className="whitespace-pre-wrap break-words font-medium">
                {searchActive && searchHit?.inMethods ? (
                  <HighlightedText text={line} query={searchQuery} />
                ) : (
                  line
                )}
              </li>
            ))}
            {methodLines.length > 8 && (
              <li className="opacity-60">{t("panels.moreLines", { n: methodLines.length - 8 })}</li>
            )}
          </ul>
        )}
        {!editing && webLinks.length > 0 && (
          <ul
            className={[
              "w-full min-w-0 list-none space-y-0.5 border-t border-current/15 pt-0.5 text-left",
              detailTextClass,
            ].join(" ")}
          >
            {webLinks.slice(0, 8).map((link, i) => {
              const href = cardWebLinkHref(link);
              const label = cardWebLinkLabel(link);
              const content =
                searchActive && searchHit?.inWebLinks ? (
                  <HighlightedText text={label} query={searchQuery} />
                ) : (
                  label
                );
              return (
                <li key={`${i}-${link.url}`} className="min-w-0">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={href}
                      className="flex min-w-0 items-center gap-1 truncate underline decoration-current/30 underline-offset-2 hover:decoration-current"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ExternalLink className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                      <span className="min-w-0 truncate">{content}</span>
                    </a>
                  ) : (
                    <span className="flex min-w-0 items-center gap-1 truncate opacity-60">
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="min-w-0 truncate">{content}</span>
                    </span>
                  )}
                </li>
              );
            })}
            {webLinks.length > 8 && (
              <li className="opacity-60">{t("panels.moreLines", { n: webLinks.length - 8 })}</li>
            )}
          </ul>
            )}
        </div>
          </>
        )}
        {element.metadata?.isRecurring && !editing && (
          <Clock className="absolute bottom-1 left-1 h-3 w-3 opacity-70" aria-hidden />
        )}
        {element.type === "hotspot" && element.metadata?.hotspotStatus === "resolved" && !editing && (
          <RotateCcw className="absolute bottom-1 right-1 h-3 w-3 opacity-70" aria-hidden />
        )}
        {linkedBoardView && !editing ? (
          <button
            type="button"
            title={t("panels.openLinkedViewNamed", { name: linkedBoardView.name })}
            aria-label={t("panels.openLinkedViewNamed", { name: linkedBoardView.name })}
            className={[
              "absolute flex h-5 w-5 items-center justify-center rounded-full border border-current/25 bg-white/80 text-current opacity-80 hover:opacity-100",
              linkedViewControlClass,
            ].join(" ")}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              followElementLinkedView(element.id);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              followElementLinkedView(element.id);
            }}
          >
            <LayoutDashboard className="h-3 w-3" aria-hidden />
          </button>
        ) : null}
        {cardZoomAvailable && !editing ? (
          <button
            type="button"
            title={t("panels.cardZoomOpen")}
            aria-label={t("panels.cardZoomOpen")}
            className={[
              "absolute z-10 flex h-5 w-5 items-center justify-center rounded-full border border-current/25 bg-white/85 text-current shadow-sm transition-opacity",
              element.metadata?.isRecurring ? "bottom-1 left-7" : "bottom-1 left-1.5",
              selected
                ? "opacity-100"
                : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100",
            ].join(" ")}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setCardZoomOpen(true);
            }}
          >
            <Maximize2 className="h-3 w-3" aria-hidden />
          </button>
        ) : null}
        {showArchDrilldown && (
          <button
            type="button"
            title={
              archNav?.direction === "up"
                ? t("panels.openOverviewNamed", { name: archNav.targetViewName })
                : archNav?.direction === "down"
                  ? t("panels.openDetailNamed", { name: archNav.targetViewName })
                  : t("panels.cardDrilldownCreate")
            }
            aria-label={
              archNav?.direction === "up"
                ? t("panels.openOverviewNamed", { name: archNav.targetViewName })
                : archNav?.direction === "down"
                  ? t("panels.openDetailNamed", { name: archNav.targetViewName })
                  : t("panels.cardDrilldownCreate")
            }
            className="absolute left-1.5 top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-current/25 bg-white/80 text-current opacity-80 hover:opacity-100"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              if (archNav) {
                navigateBuildingBlockViewLink(element.id);
              } else {
                openBuildingBlockView(element.id);
              }
            }}
          >
            <LayoutDashboard className="h-3 w-3" aria-hidden />
          </button>
        )}
        </div>
      </div>

      {selected &&
        !editing &&
        !selectionHighlightActive &&
        (Object.keys(HANDLE_POSITIONS) as ResizeHandle[]).map((handle) => (
          <button
            key={handle}
            type="button"
            aria-label={t("panels.resizeHandle", { handle })}
            className={[
              "absolute z-20 rounded-sm border border-sky-600 bg-white shadow-sm",
              isCoarsePointer ? "h-4 w-4" : "h-2.5 w-2.5",
              HANDLE_POSITIONS[handle],
            ].join(" ")}
            onPointerDown={(e) => startResize(handle, e)}
          />
        ))}

      {selected && !editing && !isLayoutRegion && (
        <button
          type="button"
          aria-label={t("panels.rotate")}
          title={t("panels.rotateShiftSnap")}
          className="absolute left-1/2 top-0 z-20 flex h-5 w-5 -translate-x-1/2 -translate-y-[1.65rem] cursor-grab items-center justify-center rounded-full border border-sky-600 bg-white text-sky-700 shadow-sm active:cursor-grabbing"
          onPointerDown={startRotate}
        >
          <RotateCw className="h-3 w-3" aria-hidden />
        </button>
      )}

      {!editing && (
        <button
          type="button"
          className={[
            "absolute right-1.5 top-1.5 z-30 flex items-center justify-center rounded-full border shadow-sm transition-[opacity,colors]",
            isCoarsePointer ? "h-7 w-7" : "h-5 w-5",
            relationHandlePinned
              ? "opacity-100"
              : "pointer-events-none opacity-0 outline-none group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
            connecting
              ? "border-[var(--accent-2)] bg-[#1e3a36] text-[var(--accent-2)] hover:bg-[#244840]"
              : isRelationTargetHint
                ? "cursor-pointer border-[var(--accent)] bg-[var(--accent)] text-white hover:bg-[#23867a]"
                : "border-[var(--border)] bg-[var(--panel-solid)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]",
          ].join(" ")}
          title={
            isRelationTargetHint
              ? t("panels.linkHere")
              : connecting
                ? t("panels.pickTarget")
                : t("panels.relationStart")
          }
          aria-label={
            isRelationTargetHint
              ? t("panels.linkHere")
              : connecting
                ? t("panels.pickTargetShort")
                : t("panels.relationStart")
          }
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (isRelationTargetHint) {
              onCompleteConnect(element.id);
              return;
            }
            handleConnectAt();
          }}
        >
          {isRelationTargetHint ? (
            <Link2 className="h-3 w-3" aria-hidden />
          ) : (
            <ArrowRight className="h-3 w-3" aria-hidden />
          )}
        </button>
      )}

      <DescriptionEditorDialog
        open={descriptionEditorOpen}
        elementId={element.id}
        elementLabel={element.label}
        markdown={element.description ?? ""}
        onClose={() => setDescriptionEditorOpen(false)}
        onSave={(md) => updateElement(element.id, { description: md })}
      />
      <ImagePreviewDialog
        open={imagePreviewOpen}
        title={element.label}
        src={imageSrc}
        onClose={() => setImagePreviewOpen(false)}
      />
      <CardDetailZoomDialog
        open={cardZoomOpen}
        element={element}
        onClose={() => setCardZoomOpen(false)}
      />
    </div>
  );
}
