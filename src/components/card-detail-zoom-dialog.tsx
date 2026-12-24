"use client";

import { ExternalLink, X } from "lucide-react";
import { useEffect, useId, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

import { DescriptionMarkdownContent } from "@/components/description-markdown-content";
import {
  cardAttributeLines,
  cardMethodLines,
  cardShowsDescription,
  cardShowsTypeCaption,
} from "@/lib/card-preview";
import { resolveCardPaint } from "@/lib/card-appearance";
import { elementCardShapePresentation, resolveElementStyle } from "@/lib/element-styles";
import { cardWebLinkHref, cardWebLinkLabel, elementWebLinks } from "@/lib/card-web-links";
import { resolveNoteColor } from "@/lib/note-colors";
import { elementCardTypeCaption, useT } from "@/i18n";
import { useStormBoardStore } from "@/store/storm-board-store";
import type { StormElement } from "@/types/storm-element";

export interface CardDetailZoomDialogProps {
  open: boolean;
  element: StormElement;
  onClose: () => void;
}

/** Full-detail read-only card preview (ignores compact / title-only canvas display). */
export function CardDetailZoomDialog({ open, element, onClose }: CardDetailZoomDialogProps) {
  const t = useT();
  const titleId = useId();
  const customCardTypes = useStormBoardStore((s) => s.customCardTypes);
  const modelingMode = useStormBoardStore((s) => s.modelingMode);
  const views = useStormBoardStore((s) => s.views);
  const viewNameById = Object.fromEntries(views.map((v) => [v.id, v.name]));

  const style = resolveElementStyle(element, customCardTypes);
  const cardW = element.width ?? style.defaultWidth;
  const shapePresentation = elementCardShapePresentation(
    style.shape,
    cardW,
    element.height ?? style.defaultHeight,
  );
  const shapeStyle =
    shapePresentation.borderRadiusPx !== undefined
      ? { borderRadius: shapePresentation.borderRadiusPx }
      : undefined;
  const noteColors = element.type === "note" ? resolveNoteColor(element.metadata?.noteColor) : null;
  const cardPaint = resolveCardPaint(element, style, noteColors);
  const typeCaption = elementCardTypeCaption(t, element, customCardTypes, modelingMode);
  const showTypeCaption = cardShowsTypeCaption(element);
  const showDescription = cardShowsDescription(element);
  const attrLines = element.metadata?.showAttributesOnCard
    ? cardAttributeLines(element, { viewNameById })
    : [];
  const methodLines = element.metadata?.showMethodsOnCard ? cardMethodLines(element) : [];
  const webLinks = element.metadata?.showWebLinksOnCard ? elementWebLinks(element) : [];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent | globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey as EventListener);
    return () => window.removeEventListener("keydown", onKey as EventListener);
  }, [open, onClose]);

  if (!open) return null;

  const layer = (
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm sm:p-8"
      role="presentation"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <button
        type="button"
        className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20 sm:right-6 sm:top-6"
        onClick={onClose}
        aria-label={t("common.close")}
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
      <div
        role="dialog"
        aria-labelledby={titleId}
        className="flex max-h-[min(90dvh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel-solid)] shadow-2xl"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 border-b border-[var(--border)] px-4 py-2.5">
          <h2 id={titleId} className="text-sm font-semibold text-[var(--text)]">
            {t("dialogs.cardZoom.title")}
          </h2>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div
            className={[
              "mx-auto flex min-h-[4rem] w-full max-w-md flex-col gap-1 border px-3 py-2 shadow-sm",
              shapePresentation.className,
            ].join(" ")}
            style={{
              ...shapeStyle,
              backgroundColor: cardPaint.backgroundColor,
              borderColor: cardPaint.borderColor,
              color: cardPaint.ink,
            }}
          >
            {showTypeCaption ? (
              <span className="text-[0.62rem] font-medium leading-tight tracking-wide opacity-70">
                {typeCaption}
              </span>
            ) : null}
            <span className="text-sm font-semibold leading-snug">{element.label}</span>
            {showDescription && element.description?.trim() ? (
              <div className="border-t border-current/10 pt-1 text-xs leading-relaxed opacity-90">
                <DescriptionMarkdownContent markdown={element.description} compact />
              </div>
            ) : null}
            {attrLines.length > 0 ? (
              <ul className="list-none space-y-0.5 border-t border-current/10 pt-1 text-left text-xs leading-snug opacity-85">
                {attrLines.map((line, i) => (
                  <li key={`${i}-${line}`} className="whitespace-pre-wrap break-words">
                    {line}
                  </li>
                ))}
              </ul>
            ) : null}
            {methodLines.length > 0 ? (
              <ul className="list-none space-y-0.5 border-t border-current/10 pt-1 text-left text-xs font-medium leading-snug opacity-85">
                {methodLines.map((line, i) => (
                  <li key={`${i}-${line}`} className="whitespace-pre-wrap break-words">
                    {line}
                  </li>
                ))}
              </ul>
            ) : null}
            {webLinks.length > 0 ? (
              <ul className="list-none space-y-0.5 border-t border-current/10 pt-1 text-left text-xs leading-snug">
                {webLinks.map((link, i) => {
                  const href = cardWebLinkHref(link);
                  const label = cardWebLinkLabel(link);
                  return (
                    <li key={`${i}-${link.url}`} className="min-w-0">
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-w-0 items-center gap-1 truncate underline decoration-current/30"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                          <span className="min-w-0 truncate">{label}</span>
                        </a>
                      ) : (
                        <span className="opacity-60">{label}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(layer, document.body);
}