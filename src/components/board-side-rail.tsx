"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  BookOpen,
  CheckSquare,
  Flame,
  Timer,
  type LucideIcon,
} from "lucide-react";

import { BoardDockHideButton } from "@/components/board-dock-toggle";
import { ActionDetailDock } from "@/components/actions/ActionDetailDock";
import { ActionItemsPanel } from "@/components/action-items-panel";
import { collectBoardHotspots } from "@/lib/board-hotspots";
import { selectMeasureItem } from "@/lib/select-measure-item";
import { isActionsView } from "@/lib/storm-json";
import { BookmarksPanel } from "@/components/bookmarks-panel";
import { ClipboardPanel } from "@/components/clipboard-panel";
import { ElementDetailSidebar } from "@/components/element-detail-sidebar";
import { FacilitatorPanel } from "@/components/facilitator-panel";
import { GlossaryPanel } from "@/components/glossary-panel";
import { HotspotList } from "@/components/hotspot-list";
import { clipboardItemCount } from "@/lib/board-clipboard";
import {
  clampSideRailWidth,
  readSideRailWidth,
  SIDE_RAIL_WIDTH_DEFAULT,
  writeSideRailWidth,
} from "@/lib/side-rail-width";
import type { FacilitatorPhase } from "@/lib/facilitator-phases";
import { useT } from "@/i18n";
import {
  boardImportPayloadFromStore,
  useStormBoardStore,
} from "@/store/storm-board-store";
import type { ElementType, WorkshopFormat } from "@/types/storm-element";
import type { RelationType } from "@/types/storm-relation";

const STORAGE_KEY = "e2.side-rail.tab";
const STORAGE_TOOLS_EXPANDED_KEY = "e2.side-rail.tools-expanded";

type RailTabId =
  | "clipboard"
  | "todos"
  | "hotspots"
  | "glossary"
  | "bookmarks"
  | "facilitator";

interface TabDef {
  id: RailTabId;
  label: string;
  icon: LucideIcon;
  badge?: number;
  available: boolean;
}

export interface BoardSideRailProps {
  onRequestHelpElementType?: (type: ElementType) => void;
  onRequestHelpRelationType?: (type: RelationType) => void;
  onRequestHelpPhase?: (phase: FacilitatorPhase, format: WorkshopFormat) => void;
  onHide?: () => void;
}

export interface BoardSideRailContentProps extends BoardSideRailProps {
  /** Larger tab buttons for mobile bottom sheets. */
  touchFriendly?: boolean;
}

function readStoredTab(): RailTabId | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (
      raw === "clipboard" ||
      raw === "todos" ||
      raw === "hotspots" ||
      raw === "glossary" ||
      raw === "bookmarks" ||
      raw === "facilitator"
    ) {
      return raw;
    }
  } catch {
    /* ignore */
  }
  return null;
}

function writeStoredTab(id: RailTabId) {
  try {
    sessionStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* ignore */
  }
}

function readToolsExpanded(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(STORAGE_TOOLS_EXPANDED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeToolsExpanded(expanded: boolean) {
  try {
    sessionStorage.setItem(STORAGE_TOOLS_EXPANDED_KEY, expanded ? "1" : "0");
  } catch {
    /* ignore */
  }
}

/** Inspector + tool tabs — shared between desktop rail and mobile sheet. */
export function BoardSideRailContent({
  onRequestHelpElementType,
  onRequestHelpRelationType,
  onRequestHelpPhase,
  touchFriendly = false,
}: BoardSideRailContentProps) {
  const t = useT();
  const clipboard = useStormBoardStore((s) => s.clipboard);
  const actionItems = useStormBoardStore((s) => s.actionItems);
  const elements = useStormBoardStore((s) => s.elements);
  const glossary = useStormBoardStore((s) => s.glossary);
  const bookmarks = useStormBoardStore((s) => s.bookmarks);
  const facilitatorEnabled = useStormBoardStore((s) => s.facilitatorEnabled);
  const workshopFormat = useStormBoardStore((s) => s.workshopFormat);
  const selectedElementIds = useStormBoardStore((s) => s.selectedElementIds);
  const selectedRelationId = useStormBoardStore((s) => s.selectedRelationId);
  const selectedCanvasLineId = useStormBoardStore((s) => s.selectedCanvasLineId);
  const selectedBoundedContextIds = useStormBoardStore((s) => s.selectedBoundedContextIds);
  const selectedSwimlaneIds = useStormBoardStore((s) => s.selectedSwimlaneIds);
  const activeViewId = useStormBoardStore((s) => s.activeViewId);
  const views = useStormBoardStore((s) => s.views);
  const selectedMeasureId = useStormBoardStore((s) => s.selectedMeasureId);
  const selectedMeasureItem = useStormBoardStore((s) =>
    selectedMeasureId && activeViewId
      ? selectMeasureItem(s.views, activeViewId, selectedMeasureId)
      : null,
  );
  const activeView = views.find((v) => v.id === activeViewId);
  const actionsViewActive = activeView ? isActionsView(activeView) : false;
  const showMeasureDetail = actionsViewActive && selectedMeasureItem !== null;

  const hasInspectorSelection =
    !actionsViewActive &&
    (selectedElementIds.length > 0 ||
      Boolean(selectedRelationId) ||
      Boolean(selectedCanvasLineId) ||
      selectedBoundedContextIds.length > 0 ||
      selectedSwimlaneIds.length > 0);

  const clipboardCount = clipboardItemCount(clipboard);
  const openTodoCount = actionItems.filter((i) => i.status !== "done").length;
  const hotspotCount = useMemo(
    () => collectBoardHotspots(boardImportPayloadFromStore()).length,
    [views, elements],
  );
  const facilitatorActive = facilitatorEnabled && workshopFormat !== "free";

  const tabs = useMemo<TabDef[]>(() => {
    const defs: TabDef[] = [
      {
        id: "clipboard",
        label: t("sideRail.clipboard"),
        icon: ClipboardList,
        badge: clipboardCount > 0 ? clipboardCount : undefined,
        available: true,
      },
      {
        id: "todos",
        label: t("sideRail.todos"),
        icon: CheckSquare,
        badge: openTodoCount > 0 ? openTodoCount : undefined,
        available: true,
      },
      {
        id: "hotspots",
        label: t("sideRail.hotspots"),
        icon: Flame,
        badge: hotspotCount > 0 ? hotspotCount : undefined,
        available: hotspotCount > 0,
      },
      {
        id: "glossary",
        label: t("sideRail.glossary"),
        icon: BookOpen,
        badge: glossary.length > 0 ? glossary.length : undefined,
        available: true,
      },
      {
        id: "bookmarks",
        label: t("sideRail.bookmarks"),
        icon: Bookmark,
        badge: bookmarks.length > 0 ? bookmarks.length : undefined,
        available: true,
      },
      {
        id: "facilitator",
        label: t("sideRail.facilitator"),
        icon: Timer,
        available: facilitatorActive,
      },
    ];
    return defs.filter((tab) => tab.available);
  }, [
    t,
    clipboardCount,
    openTodoCount,
    hotspotCount,
    glossary.length,
    bookmarks.length,
    facilitatorActive,
  ]);

  const [preferredTab, setPreferredTab] = useState<RailTabId | null>(() => readStoredTab());
  const [toolsExpanded, setToolsExpanded] = useState(() => readToolsExpanded());

  const setToolsExpandedPersisted = (expanded: boolean) => {
    setToolsExpanded(expanded);
    writeToolsExpanded(expanded);
  };

  const inspectorPaneClass = toolsExpanded
    ? touchFriendly
      ? "max-h-[45%]"
      : "max-h-[55%]"
    : "min-h-0 flex-1";

  const measurePaneClass = toolsExpanded
    ? touchFriendly
      ? "max-h-[50%]"
      : "max-h-[55%]"
    : "min-h-0 flex-1";

  const activeTab = useMemo(() => {
    if (preferredTab && tabs.some((t) => t.id === preferredTab)) return preferredTab;
    if (openTodoCount > 0 && tabs.some((t) => t.id === "todos")) return "todos";
    if (clipboardCount > 0 && tabs.some((t) => t.id === "clipboard")) return "clipboard";
    return tabs.find((t) => t.id === "glossary")?.id ?? tabs[0]?.id ?? "glossary";
  }, [preferredTab, tabs, openTodoCount, clipboardCount]);

  const selectTab = (id: RailTabId) => {
    setPreferredTab(id);
    writeStoredTab(id);
  };

  const activeLabel = tabs.find((t) => t.id === activeTab)?.label ?? "";
  const tabBtnClass = touchFriendly ? "h-11 min-w-[2.75rem]" : "h-8 flex-1";
  const tabIconClass = touchFriendly ? "size-4" : "size-3.5";

  return (
    <>
      {showMeasureDetail && selectedMeasureId ? (
        <div
          className={[
            "flex min-h-0 flex-col overflow-hidden border-b border-[var(--border)]",
            measurePaneClass,
          ].join(" ")}
        >
          <ActionDetailDock
            key={selectedMeasureId}
            embedded
            viewId={activeViewId}
            itemId={selectedMeasureId}
          />
        </div>
      ) : null}
      {hasInspectorSelection && (
        <div
          className={[
            "flex min-h-0 flex-col overflow-hidden border-b border-[var(--border)]",
            inspectorPaneClass,
          ].join(" ")}
        >
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ElementDetailSidebar
              onRequestHelpElementType={onRequestHelpElementType}
              onRequestHelpRelationType={onRequestHelpRelationType}
            />
          </div>
        </div>
      )}

      <section
        className={[
          "flex min-h-0 flex-col overflow-hidden",
          toolsExpanded ? "flex-1 border-t border-[var(--border)]" : "shrink-0 border-t border-[var(--border)]",
        ].join(" ")}
        aria-label={t("sideRail.tools")}
      >
        {toolsExpanded ? (
          <>
            <div className="flex shrink-0 items-center gap-0.5 border-b border-[var(--border)] px-1.5 py-1">
              <div
                className="flex min-w-0 flex-1 items-center gap-0.5"
                role="tablist"
                aria-label={t("sideRail.tools")}
              >
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const selected = tab.id === activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      title={tab.label}
                      aria-label={
                        tab.badge != null ? `${tab.label} (${tab.badge})` : tab.label
                      }
                      onClick={() => selectTab(tab.id)}
                      className={[
                        "relative flex items-center justify-center rounded-md transition",
                        tabBtnClass,
                        selected
                          ? "bg-[var(--control)] text-[var(--text)]"
                          : "text-[var(--muted)] hover:bg-[var(--control-hover)] hover:text-[var(--text)]",
                        !touchFriendly && "flex-1",
                      ].join(" ")}
                    >
                      <Icon className={tabIconClass} aria-hidden />
                      {tab.badge != null && (
                        <span className="absolute right-0.5 top-0.5 min-w-[0.9rem] rounded bg-[var(--accent)] px-0.5 text-center text-[9px] font-semibold leading-4 text-white">
                          {tab.badge > 99 ? "99+" : tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--control-hover)] hover:text-[var(--text)]"
                title={t("sideRail.collapseTools")}
                aria-label={t("sideRail.collapseTools")}
                aria-expanded
                onClick={() => setToolsExpandedPersisted(false)}
              >
                <ChevronDown className="size-4" aria-hidden />
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden" role="tabpanel">
              <div className="shrink-0 px-3 pb-0 pt-2.5">
                <h3 className="group-label">{activeLabel}</h3>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-1.5">
                {activeTab === "clipboard" && <ClipboardPanel embedded />}
                {activeTab === "todos" && <ActionItemsPanel embedded />}
                {activeTab === "hotspots" && <HotspotList embedded />}
                {activeTab === "glossary" && <GlossaryPanel embedded />}
                {activeTab === "bookmarks" && <BookmarksPanel embedded />}
                {activeTab === "facilitator" && (
                  <FacilitatorPanel embedded onRequestHelpPhase={onRequestHelpPhase} />
                )}
              </div>
            </div>
          </>
        ) : (
          <button
            type="button"
            className={[
              "flex w-full shrink-0 items-center gap-2 px-3 text-left text-[var(--muted)] hover:bg-[var(--control-hover)] hover:text-[var(--text)]",
              touchFriendly ? "py-3" : "py-2",
            ].join(" ")}
            title={t("sideRail.expandTools")}
            aria-label={t("sideRail.expandTools")}
            aria-expanded={false}
            onClick={() => setToolsExpandedPersisted(true)}
          >
            <ChevronUp className="size-4 shrink-0" aria-hidden />
            <span className="group-label min-w-0 flex-1 truncate text-[var(--text)]">
              {t("sideRail.tools")}
            </span>
            {clipboardCount + openTodoCount > 0 ? (
              <span className="shrink-0 rounded-full bg-[var(--accent)] px-1.5 text-[10px] font-semibold leading-5 text-white">
                {clipboardCount + openTodoCount > 99
                  ? "99+"
                  : clipboardCount + openTodoCount}
              </span>
            ) : null}
          </button>
        )}
      </section>
    </>
  );
}

export function BoardSideRail({ onHide, ...contentProps }: BoardSideRailProps) {
  const t = useT();
  const [width, setWidth] = useState(() =>
    typeof window !== "undefined" ? readSideRailWidth() : SIDE_RAIL_WIDTH_DEFAULT,
  );
  const dragging = useRef(false);

  const onResizePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragging.current = true;
      const handle = e.currentTarget;
      const startX = e.clientX;
      const startWidth = width;
      handle.setPointerCapture(e.pointerId);

      const onMove = (ev: PointerEvent) => {
        if (!dragging.current) return;
        const next = clampSideRailWidth(startWidth + (startX - ev.clientX));
        setWidth(next);
      };

      const onUp = (ev: PointerEvent) => {
        if (!dragging.current) return;
        dragging.current = false;
        const next = clampSideRailWidth(startWidth + (startX - ev.clientX));
        setWidth(next);
        writeSideRailWidth(next);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        try {
          handle.releasePointerCapture(ev.pointerId);
        } catch {
          /* ignore */
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [width],
  );

  return (
    <div
      className="relative hidden shrink-0 lg:flex"
      style={{ width }}
      data-testid="board-side-rail"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t("chrome.resizeSideRail")}
        title={t("chrome.resizeSideRail")}
        className="absolute inset-y-0 left-0 z-10 w-2 -translate-x-1/2 cursor-col-resize touch-none hover:bg-[var(--accent)]/25 active:bg-[var(--accent)]/40"
        onPointerDown={onResizePointerDown}
        onDoubleClick={() => {
          setWidth(SIDE_RAIL_WIDTH_DEFAULT);
          writeSideRailWidth(SIDE_RAIL_WIDTH_DEFAULT);
        }}
      />
      <div className="dock-surface flex h-full min-w-0 flex-1 flex-col overflow-hidden rounded-dock">
        {onHide ? (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2">
            <span className="group-label">{t("chrome.propertiesPanelTitle")}</span>
            <BoardDockHideButton side="right" onHide={onHide} />
          </div>
        ) : null}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <BoardSideRailContent {...contentProps} />
        </div>
      </div>
    </div>
  );
}

/** Badge count for mobile panel button (open todos + clipboard items). */
export function useSideRailActivityBadge(): number {
  const clipboard = useStormBoardStore((s) => s.clipboard);
  const actionItems = useStormBoardStore((s) => s.actionItems);
  return clipboardItemCount(clipboard) + actionItems.filter((i) => i.status !== "done").length;
}

/** Whether the inspector section would be visible (selection exists). */
export function useHasInspectorSelection(): boolean {
  const selectedElementIds = useStormBoardStore((s) => s.selectedElementIds);
  const selectedRelationId = useStormBoardStore((s) => s.selectedRelationId);
  const selectedCanvasLineId = useStormBoardStore((s) => s.selectedCanvasLineId);
  const selectedBoundedContextIds = useStormBoardStore((s) => s.selectedBoundedContextIds);
  const selectedSwimlaneIds = useStormBoardStore((s) => s.selectedSwimlaneIds);

  return (
    selectedElementIds.length > 0 ||
    Boolean(selectedRelationId) ||
    Boolean(selectedCanvasLineId) ||
    selectedBoundedContextIds.length > 0 ||
    selectedSwimlaneIds.length > 0
  );
}
