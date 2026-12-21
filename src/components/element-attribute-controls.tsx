"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ClipboardCopy, ClipboardPaste } from "lucide-react";

import {
  runElementAttributeCopy,
  runElementAttributePaste,
} from "@/lib/element-attribute-clipboard-ui";
import { useT } from "@/i18n";
import { useStormBoardStore } from "@/store/storm-board-store";

export interface ElementAttributeControlsProps {
  elementId: string;
}

export function ElementAttributeControls({ elementId }: ElementAttributeControlsProps) {
  const t = useT();
  const attributeClipboard = useStormBoardStore((s) => s.elementAttributeClipboard);
  const attributeClipboardSourceId = useStormBoardStore((s) => s.elementAttributeClipboardSourceId);
  const canPaste =
    Boolean(attributeClipboard) && attributeClipboardSourceId !== elementId;

  const [copiedFlash, setCopiedFlash] = useState(false);
  const [pastedFlash, setPastedFlash] = useState(false);
  const flashTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
    },
    [],
  );

  const flash = (which: "copied" | "pasted") => {
    if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
    if (which === "copied") {
      setCopiedFlash(true);
      setPastedFlash(false);
    } else {
      setPastedFlash(true);
      setCopiedFlash(false);
    }
    flashTimer.current = window.setTimeout(() => {
      setCopiedFlash(false);
      setPastedFlash(false);
      flashTimer.current = null;
    }, 1600);
  };

  return (
    <div className="space-y-2">
      <p className="sr-only" aria-live="polite">
        {copiedFlash
          ? t("alerts.elementAttributesCopied")
          : pastedFlash
            ? t("detailSidebar.attributes.pasted")
            : ""}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          className={[
            "flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium transition",
            copiedFlash
              ? "border-[var(--accent)]/50 bg-[var(--accent)]/15 text-[var(--text)]"
              : "border-[var(--border)] bg-[var(--control)] text-[var(--text)] hover:border-[var(--accent)]",
          ].join(" ")}
          onClick={() => {
            if (runElementAttributeCopy(elementId)) flash("copied");
          }}
        >
          {copiedFlash ? (
            <Check className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden />
          ) : (
            <ClipboardCopy className="h-3.5 w-3.5" aria-hidden />
          )}
          {copiedFlash ? t("common.copied") : t("detailSidebar.attributes.copy")}
        </button>
        <button
          type="button"
          className={[
            "flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium transition",
            pastedFlash
              ? "border-[var(--accent)]/50 bg-[var(--accent)]/15 text-[var(--text)]"
              : "border-[var(--border)] bg-[var(--control)] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40",
          ].join(" ")}
          disabled={!canPaste}
          onClick={() => {
            const outcome = runElementAttributePaste(t, elementId);
            if (outcome.status === "applied") {
              flash("pasted");
              return;
            }
            if (outcome.status === "error") {
              if (outcome.reason === "no_clipboard") {
                window.alert(t("alerts.elementAttributesPasteNoClipboard"));
              } else if (outcome.reason === "same_element") {
                window.alert(t("alerts.elementAttributesPasteSameElement"));
              }
            }
          }}
        >
          {pastedFlash ? (
            <Check className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden />
          ) : (
            <ClipboardPaste className="h-3.5 w-3.5" aria-hidden />
          )}
          {pastedFlash ? t("detailSidebar.attributes.pasted") : t("detailSidebar.attributes.paste")}
        </button>
      </div>
      <p className="text-[0.62rem] leading-snug text-[var(--muted)]">
        {t("detailSidebar.attributes.hint")}
      </p>
    </div>
  );
}