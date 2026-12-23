"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Plus, Trash2, X } from "lucide-react";

import type { CustomCardType } from "@/lib/custom-card-types";
import {
  CUSTOM_CARD_COLOR_PRESETS,
  colorsFromPreset,
  stereotypeLabel,
} from "@/lib/custom-card-types";
import type { ElementType } from "@/types/storm-element";
import { partitionPaletteTypes } from "@/types/storm-element";
import {
  ELEMENT_STYLES,
  styleForCustomCardType,
} from "@/lib/element-styles";
import { getAllowedTypesForPhase } from "@/lib/facilitator-phases";
import {
  isCustomCardTypeHidden,
  isElementTypeHidden,
  isTypeVisibilityFilterActive,
} from "@/lib/canvas-type-visibility-filter";
import { BoardDockHideButton } from "@/components/board-dock-toggle";
import { isPointerOverStormCanvas } from "@/lib/board-clipboard";
import { screenToWorld } from "@/lib/canvas-viewport";
import { paletteDropTopLeft } from "@/lib/place-element-on-canvas";
import { useStormBoardStore } from "@/store/storm-board-store";
import { PaletteModelSessionControls } from "@/components/palette-model-session";
import { elementTypeLabel, useT } from "@/i18n";

const DRAG_THRESHOLD_PX = 5;

export interface ElementPaletteProps {
  onSelectType: (type: ElementType) => void;
  onRequestHelp?: (type: ElementType) => void;
  onHide?: () => void;
}

type GhostState =
  | {
      kind: "fixed";
      type: ElementType;
      x: number;
      y: number;
      overCanvas: boolean;
    }
  | {
      kind: "custom";
      customType: CustomCardType;
      x: number;
      y: number;
      overCanvas: boolean;
    };

function commitCustomTypeName(
  id: string,
  draft: string,
  updateCustomCardType: (
    id: string,
    patch: Partial<Pick<CustomCardType, "name" | "fill" | "stroke" | "ink">>,
  ) => void,
): string {
  const name = draft.trim() || "Typ";
  updateCustomCardType(id, { name });
  return name;
}

function CustomCardTypeEditDialog({
  customType,
  onClose,
}: {
  customType: CustomCardType;
  onClose: () => void;
}) {
  const t = useT();
  const updateCustomCardType = useStormBoardStore((s) => s.updateCustomCardType);
  const deleteCustomCardType = useStormBoardStore((s) => s.deleteCustomCardType);
  const liveType =
    useStormBoardStore((s) => s.customCardTypes.find((ct) => ct.id === customType.id)) ??
    customType;

  const [nameDraft, setNameDraft] = useState(customType.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      commitCustomTypeName(liveType.id, nameDraft, updateCustomCardType);
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [liveType.id, nameDraft, onClose, updateCustomCardType]);

  const finish = () => {
    commitCustomTypeName(liveType.id, nameDraft, updateCustomCardType);
    onClose();
  };

  const previewName = nameDraft.trim() || t("panels.customTypeFallbackName");

  return createPortal(
    <div
      className="fixed inset-0 z-[1400] flex items-end justify-center bg-black/30 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t("panels.editCardType")}
      // pointerdown on backdrop only — click after text-select drag must not close
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) finish();
      }}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-[var(--border)] bg-[var(--panel-solid)] p-4 shadow-xl"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)]">{t("panels.cardTypeTitle")}</h3>
            <p className="mt-0.5 text-[0.7rem] text-[var(--muted)]">{t("panels.paletteTypeHelp")}</p>
          </div>
          <button
            type="button"
            className="dock-control rounded-md p-1.5"
            aria-label={t("common.close")}
            onClick={finish}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="mb-3 flex flex-col gap-1 text-xs text-[var(--text)]">
          <span className="text-[var(--muted)]">{t("panels.customTypeName")}</span>
          <input
            ref={inputRef}
            className="dock-field"
            value={nameDraft}
            maxLength={64}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => {
              const name = commitCustomTypeName(liveType.id, nameDraft, updateCustomCardType);
              setNameDraft(name);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                e.preventDefault();
                finish();
              }
            }}
            placeholder={t("panels.customTypeNamePlaceholder")}
          />
          <span className="text-[0.65rem] text-[var(--muted)]">
            {t("panels.customTypePreviewLabel", { name: stereotypeLabel(previewName) })}
          </span>
        </label>

        <p className="mb-1.5 text-[0.7rem] font-medium text-[var(--muted)]">
          {t("panels.customTypeColor")}
        </p>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {CUSTOM_CARD_COLOR_PRESETS.map((preset) => {
            const active = liveType.fill === preset.fill;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.label}
                aria-label={preset.label}
                aria-pressed={active}
                className={[
                  "h-7 w-7 rounded-md border-2 shadow-sm transition-transform",
                  active
                    ? "scale-110 border-[var(--accent)]"
                    : "border-transparent hover:scale-105",
                ].join(" ")}
                style={{
                  backgroundColor: preset.fill,
                  boxShadow: `inset 0 0 0 1px ${preset.stroke}`,
                }}
                onClick={() => updateCustomCardType(liveType.id, colorsFromPreset(preset))}
              />
            );
          })}
        </div>

        <div
          className="mb-4 rounded-lg border px-3 py-2"
          style={{
            backgroundColor: liveType.fill,
            borderColor: liveType.stroke,
            color: liveType.ink,
          }}
        >
          <span className="block text-[0.58rem] font-bold uppercase tracking-wide opacity-80">
            {stereotypeLabel(previewName)}
          </span>
          <span className="text-sm font-medium">{t("panels.customTypeSampleCard")}</span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            className="dock-control flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-red-700"
            onClick={() => {
              if (window.confirm(t("panels.deleteTypeConfirm", { name: previewName }))) {
                deleteCustomCardType(liveType.id);
                onClose();
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t("common.delete")}
          </button>
          <button
            type="button"
            className="dock-control rounded-lg px-3 py-1.5 text-xs font-medium"
            onClick={finish}
          >
            {t("panels.customTypeDone")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
export function ElementPalette({ onSelectType, onRequestHelp, onHide }: ElementPaletteProps) {
  const t = useT();
  const paletteType = useStormBoardStore((s) => s.paletteType);
  const setPaletteType = useStormBoardStore((s) => s.setPaletteType);
  const paletteCustomTypeId = useStormBoardStore((s) => s.paletteCustomTypeId);
  const setPaletteCustomTypeId = useStormBoardStore((s) => s.setPaletteCustomTypeId);
  const addElement = useStormBoardStore((s) => s.addElement);
  const modelingMode = useStormBoardStore((s) => s.modelingMode);
  const workshopFormat = useStormBoardStore((s) => s.workshopFormat);
  const facilitatorEnabled = useStormBoardStore((s) => s.facilitatorEnabled);
  const facilitatorPhase = useStormBoardStore((s) => s.facilitatorPhase);
  const customCardTypes = useStormBoardStore((s) => s.customCardTypes);
  const addCustomCardType = useStormBoardStore((s) => s.addCustomCardType);
  const hiddenElementTypes = useStormBoardStore((s) => s.hiddenElementTypes);
  const hiddenCustomTypeIds = useStormBoardStore((s) => s.hiddenCustomTypeIds);
  const setAllNotesCompactOverride = useStormBoardStore((s) => s.setAllNotesCompactOverride);
  const toggleHiddenElementType = useStormBoardStore((s) => s.toggleHiddenElementType);
  const toggleHiddenCustomTypeId = useStormBoardStore((s) => s.toggleHiddenCustomTypeId);
  const clearHiddenElementTypes = useStormBoardStore((s) => s.clearHiddenElementTypes);

  const typeFilterActive = isTypeVisibilityFilterActive(
    hiddenElementTypes,
    hiddenCustomTypeIds,
  );
  const [ghost, setGhost] = useState<GhostState | null>(null);
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const dragRef = useRef<{
    kind: "fixed" | "custom";
    type: ElementType;
    customTypeId?: string;
    noteVariant?: "draft";
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);

  const isFreeform = modelingMode === "freeform";
  const allowed = getAllowedTypesForPhase(
    modelingMode,
    workshopFormat,
    facilitatorPhase,
    facilitatorEnabled,
  );
  const { modeling, annotations } = partitionPaletteTypes(allowed);
  const fixedModeling = modeling.filter((t) => t !== "customCard");
  const editingType = editingTypeId
    ? customCardTypes.find((t) => t.id === editingTypeId) ?? null
    : null;

  const dropFixedOnCanvas = (
    type: ElementType,
    clientX: number,
    clientY: number,
    noteVariant?: "draft",
  ) => {
    const canvas = document.querySelector<HTMLElement>("[data-storm-canvas]");
    const rect = canvas?.getBoundingClientRect();
    if (!rect) return;

    const store = useStormBoardStore.getState();
    const world = screenToWorld(store.viewport, clientX, clientY, rect);
    const { x, y } = paletteDropTopLeft(type, world, {
      snapToGrid: store.snapToGrid,
      snapToTimeline: store.snapToTimeline,
      timelineY: store.timeline.y,
    });

    setPaletteType(type);
    onSelectType(type);
    addElement(type, x, y, undefined, noteVariant === "draft" ? { noteVariant: "draft" } : undefined);
  };

  const dropCustomOnCanvas = (customType: CustomCardType, clientX: number, clientY: number) => {
    const canvas = document.querySelector<HTMLElement>("[data-storm-canvas]");
    const rect = canvas?.getBoundingClientRect();
    if (!rect) return;

    const store = useStormBoardStore.getState();
    const world = screenToWorld(store.viewport, clientX, clientY, rect);
    const { x, y } = paletteDropTopLeft("customCard", world, {
      snapToGrid: store.snapToGrid,
      snapToTimeline: store.snapToTimeline,
      timelineY: store.timeline.y,
    });

    setPaletteType("customCard");
    setPaletteCustomTypeId(customType.id);
    onSelectType("customCard");
    addElement("customCard", x, y, undefined, { customTypeId: customType.id });
  };

  const beginFixedDrag = (
    type: ElementType,
    e: React.PointerEvent,
    noteVariant?: "draft",
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    dragRef.current = { kind: "fixed", type, startX, startY, active: false, noteVariant };

    const onMove = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.kind !== "fixed" || drag.type !== type) return;
      const dist = Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY);
      if (!drag.active && dist < DRAG_THRESHOLD_PX) return;
      drag.active = true;
      setGhost({
        kind: "fixed",
        type,
        x: ev.clientX,
        y: ev.clientY,
        overCanvas: isPointerOverStormCanvas(ev.clientX, ev.clientY),
      });
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const drag = dragRef.current;
      dragRef.current = null;
      setGhost(null);

      if (!drag || drag.kind !== "fixed") return;

      if (!drag.active) {
        toggleHiddenElementType(type);
        return;
      }

      if (!isPointerOverStormCanvas(ev.clientX, ev.clientY)) return;
      dropFixedOnCanvas(type, ev.clientX, ev.clientY, drag.noteVariant);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const beginCustomDrag = (customType: CustomCardType, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    dragRef.current = {
      kind: "custom",
      type: "customCard",
      customTypeId: customType.id,
      startX,
      startY,
      active: false,
    };

    const onMove = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.kind !== "custom" || drag.customTypeId !== customType.id) return;
      const dist = Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY);
      if (!drag.active && dist < DRAG_THRESHOLD_PX) return;
      drag.active = true;
      setGhost({
        kind: "custom",
        customType,
        x: ev.clientX,
        y: ev.clientY,
        overCanvas: isPointerOverStormCanvas(ev.clientX, ev.clientY),
      });
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const drag = dragRef.current;
      dragRef.current = null;
      setGhost(null);

      if (!drag || drag.kind !== "custom") return;

      if (!drag.active) {
        toggleHiddenCustomTypeId(customType.id);
        return;
      }

      if (!isPointerOverStormCanvas(ev.clientX, ev.clientY)) return;
      dropCustomOnCanvas(customType, ev.clientX, ev.clientY);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const openTypeHelp = (type: ElementType, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onRequestHelp?.(type);
  };

  const renderTypeRow = (type: ElementType, compact = false) => {
    const style = ELEMENT_STYLES[type];
    const typeLabel = elementTypeLabel(t, type);
    const active = paletteType === type;
    const hidden = isElementTypeHidden(type, hiddenElementTypes);
    return (
      <button
        key={type}
        type="button"
        onPointerDown={(e) => beginFixedDrag(type, e)}
        onContextMenu={(e) => openTypeHelp(type, e)}
        className={[
          "e2-palette-type min-w-0 w-full cursor-grab truncate border text-left font-medium active:cursor-grabbing",
          compact ? "rounded-sm px-2 py-1 text-[0.68rem]" : "rounded-sm px-2 py-1.5 text-[0.72rem]",
          active ? "is-active ring-1 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--panel-solid)]" : "",
          hidden ? "is-hidden" : "",
        ].join(" ")}
        style={
          {
            "--e2-type-fill": style.fill,
            "--e2-type-stroke": style.stroke,
            "--e2-type-ink": style.ink,
          } as React.CSSProperties
        }
        title={
          hidden
            ? t("panels.paletteShowType", { type: typeLabel })
            : t("panels.paletteHideType", { type: typeLabel })
        }
        aria-label={t("panels.paletteTypeRowAria", { type: typeLabel })}
        aria-pressed={hidden}
      >
        {typeLabel}
      </button>
    );
  };

  const renderCustomTypeRow = (customType: CustomCardType) => {
    const style = styleForCustomCardType(customType);
    const active = paletteType === "customCard" && paletteCustomTypeId === customType.id;
    const displayName = customType.name.trim() || t("panels.customTypeFallbackName");
    const hidden = isCustomCardTypeHidden(customType.id, hiddenCustomTypeIds);
    return (
      <div key={customType.id} className="flex min-w-0 items-stretch gap-0.5">
        <button
          type="button"
          onPointerDown={(e) => beginCustomDrag(customType, e)}
          onContextMenu={(e) => openTypeHelp("customCard", e)}
          className={[
            "e2-palette-type flex min-w-0 flex-1 cursor-grab flex-col border text-left active:cursor-grabbing",
            "rounded-sm px-2 py-1",
            active ? "is-active ring-1 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--panel-solid)]" : "",
            hidden ? "is-hidden" : "",
          ].join(" ")}
          style={
            {
              "--e2-type-fill": style.fill,
              "--e2-type-stroke": style.stroke,
              "--e2-type-ink": style.ink,
            } as React.CSSProperties
          }
          title={
            hidden
              ? t("panels.paletteShowType", { type: displayName })
              : t("panels.paletteHideType", { type: displayName })
          }
          aria-label={t("panels.paletteTypeRowAria", { type: displayName })}
          aria-pressed={hidden}
        >
          <span className="truncate text-[0.55rem] font-bold uppercase tracking-wide opacity-80">
            {stereotypeLabel(customType.name)}
          </span>
          <span className="truncate text-[0.72rem] font-medium">
            {customType.name.trim() || "Typ"}
          </span>
        </button>
        <button
          type="button"
          className="dock-control shrink-0 rounded-md px-1.5 text-[var(--muted)] hover:text-[var(--text)]"
          title={t("panels.editType")}
          aria-label={`${customType.name} bearbeiten`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setEditingTypeId(customType.id);
          }}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  };

  const ghostStyle =
    ghost?.kind === "fixed"
      ? ELEMENT_STYLES[ghost.type]
      : ghost?.kind === "custom"
        ? styleForCustomCardType(ghost.customType)
        : null;
  const ghostLabel =
    ghost?.kind === "fixed"
      ? elementTypeLabel(t, ghost.type)
      : ghost?.kind === "custom"
        ? stereotypeLabel(ghost.customType.name)
        : "";

  return (
    <aside className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--panel-solid)]">
      <div className="shrink-0 border-b border-[var(--border)] px-2 py-2">
        <div className="flex items-start justify-between gap-1">
          <div className="min-w-0 flex-1">
            <h2 className="group-label text-[0.65rem]">{t("panels.paletteTitle")}</h2>
            <PaletteModelSessionControls />
            {typeFilterActive ? (
              <button
                type="button"
                className="mt-1 text-left text-[0.58rem] font-medium text-[var(--accent-2)] hover:underline"
                onClick={() => clearHiddenElementTypes()}
              >
                {t("panels.paletteShowAllTypes")}
              </button>
            ) : (
              <p className="mt-1 text-[0.55rem] leading-snug text-[var(--muted)]">
                {t("panels.paletteVisibilityHint")}
              </p>
            )}
          </div>
          {onHide ? <BoardDockHideButton side="left" onHide={onHide} /> : null}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-x-hidden overflow-y-auto p-1.5">
        {isFreeform ? (
          <>
            <p className="px-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-[var(--muted)]">
              {t("panels.cardTypesSection")}
            </p>
            {customCardTypes.map((ct) => renderCustomTypeRow(ct))}
            <button
              type="button"
              className="dock-control mt-0.5 flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-medium"
              onClick={() => {
                const id = addCustomCardType();
                setEditingTypeId(id);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              {t("panels.addType")}
            </button>
            {customCardTypes.length === 0 && (
              <p className="px-0.5 text-[0.65rem] leading-snug text-[var(--muted)]">
                Lege Typen an (z.&nbsp;B. Interface, Class) — sie erscheinen hier und farbig auf den
                Karten.
              </p>
            )}
          </>
        ) : (
          fixedModeling.map((type) => renderTypeRow(type))
        )}

        {annotations.length > 0 && (
          <div className="mt-2 border-t border-dashed border-[var(--border)] pt-2">
            <p className="mb-1.5 px-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-[var(--muted)]">
              Annotationen
            </p>
            <div className="flex flex-col gap-0.5">
              {annotations.map((type) => renderTypeRow(type, true))}
            </div>
            {annotations.includes("note") ? (
              <div className="mt-1.5 space-y-0.5 border-t border-dashed border-[var(--border)] pt-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => beginFixedDrag("note", e, "draft")}
                  onContextMenu={(e) => openTypeHelp("note", e)}
                  className="e2-palette-type mb-1 min-w-0 w-full cursor-grab rounded-sm border border-dashed px-2 py-1 text-left text-[0.68rem] font-medium active:cursor-grabbing"
                  style={
                    {
                      "--e2-type-fill": ELEMENT_STYLES.note.fill,
                      "--e2-type-stroke": ELEMENT_STYLES.note.stroke,
                      "--e2-type-ink": ELEMENT_STYLES.note.ink,
                    } as React.CSSProperties
                  }
                  aria-label={t("panels.paletteDraftNote")}
                >
                  {t("panels.paletteDraftNote")}
                </button>
                <div className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    className="rounded-md px-1.5 py-1 text-left text-[0.65rem] text-[var(--text)] hover:bg-[var(--control-hover)]"
                    onClick={() => setAllNotesCompactOverride(true)}
                  >
                    {t("panels.paletteNotesCompactAll")}
                  </button>
                  <button
                    type="button"
                    className="rounded-md px-1.5 py-1 text-left text-[0.65rem] text-[var(--text)] hover:bg-[var(--control-hover)]"
                    onClick={() => setAllNotesCompactOverride(false)}
                  >
                    {t("panels.paletteNotesExpandedAll")}
                  </button>
                  <button
                    type="button"
                    className="rounded-md px-1.5 py-1 text-left text-[0.65rem] text-[var(--muted)] hover:bg-[var(--control-hover)]"
                    onClick={() => setAllNotesCompactOverride(undefined)}
                  >
                    {t("panels.paletteNotesUseViewDefault")}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {editingType && typeof document !== "undefined" && (
        <CustomCardTypeEditDialog
          customType={editingType}
          onClose={() => setEditingTypeId(null)}
        />
      )}

      {ghost &&
        ghostStyle &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[1300] max-w-[10rem] truncate rounded-md border px-2 py-1.5 text-xs font-medium shadow-lg"
            style={{
              left: ghost.x + 12,
              top: ghost.y + 12,
              backgroundColor: ghostStyle.fill,
              color: ghostStyle.ink,
              borderColor: ghostStyle.stroke,
              opacity: ghost.overCanvas ? 1 : 0.55,
              width: Math.min(ghostStyle.defaultWidth, 160),
            }}
          >
            {ghostLabel}
          </div>,
          document.body,
        )}
    </aside>
  );
}
