"use client";

import {
  cardColorPresetPatch,
  cardPaintMatchesPreset,
  clearCardAppearancePatch,
  mergeCardAppearancePatch,
  resolveCardPaint,
} from "@/lib/card-appearance";
import type { ElementStyle } from "@/lib/element-styles";
import { NOTE_COLOR_IDS, NOTE_COLORS, type NoteColorStyle } from "@/lib/note-colors";
import type { NoteColorId } from "@/lib/note-colors";
import type { StormElement } from "@/types/storm-element";
import type { TranslateFn } from "@/i18n/translate";
import type { MessageKey } from "@/i18n/messages";

function noteColorLabel(t: TranslateFn, id: NoteColorId): string {
  return t(`detailSidebar.noteColors.${id}` as MessageKey);
}

export interface CardColorPresetSwatchesProps {
  t: TranslateFn;
  element: Pick<StormElement, "type" | "metadata">;
  style: ElementStyle;
  noteColors: NoteColorStyle | null;
  onMetadataChange: (metadata: StormElement["metadata"]) => void;
  /** Shown under swatches when this card overrides type defaults. */
  showReset?: boolean;
}

export function CardColorPresetSwatches({
  t,
  element,
  style,
  noteColors,
  onMetadataChange,
  showReset = true,
}: CardColorPresetSwatchesProps) {
  const paint = resolveCardPaint(element, style, noteColors);

  const applyPreset = (preset: NoteColorStyle) => {
    onMetadataChange(mergeCardAppearancePatch(element.metadata, cardColorPresetPatch(preset)));
  };

  const resetToType = () => {
    onMetadataChange(mergeCardAppearancePatch(element.metadata, clearCardAppearancePatch()));
  };

  return (
    <div className="mt-2">
      <p className="mb-1.5 text-[0.65rem] font-medium text-[var(--muted)]">
        {t("detailSidebar.onCard.cardColor")}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {NOTE_COLOR_IDS.map((id) => {
          const c = NOTE_COLORS[id];
          const colorLabel = noteColorLabel(t, id);
          const active = cardPaintMatchesPreset(paint, c);
          return (
            <button
              key={id}
              type="button"
              title={colorLabel}
              aria-label={colorLabel}
              aria-pressed={active}
              className={[
                "h-7 w-7 rounded-md border-2 shadow-sm transition-transform",
                active ? "scale-110 border-[var(--accent)]" : "border-transparent hover:scale-105",
              ].join(" ")}
              style={{ backgroundColor: c.fill, boxShadow: `inset 0 0 0 1px ${c.stroke}` }}
              onClick={() => applyPreset(c)}
            />
          );
        })}
      </div>
      {showReset && paint.hasCustomAppearance ? (
        <button
          type="button"
          className="mt-1.5 text-[0.62rem] text-[var(--muted)] underline hover:text-[var(--text)]"
          onClick={resetToType}
        >
          {t("detailSidebar.onCard.cardColorUseTypeDefault")}
        </button>
      ) : null}
    </div>
  );
}