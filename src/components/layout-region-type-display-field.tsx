"use client";

import { elementTypeLabel, useT } from "@/i18n";
import type { LayoutRegionElementType } from "@/lib/region-elements";

export function LayoutRegionTypeDisplayField({
  kind,
  typeDisplayName,
  onChange,
}: {
  kind: LayoutRegionElementType;
  typeDisplayName?: string;
  onChange: (value: string | undefined) => void;
}) {
  const t = useT();
  const defaultTypeName = elementTypeLabel(t, kind);

  return (
    <div>
      <label className="mb-1 block text-[0.72rem] font-medium text-[var(--muted)]">
        {t("detailSidebar.fields.layoutRegionTypeDisplayName")}
      </label>
      <input
        className="dock-field"
        value={typeDisplayName ?? ""}
        placeholder={defaultTypeName}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v.trim() ? v : undefined);
        }}
      />
      <p className="mt-1 text-[0.72rem] text-[var(--muted)]">
        {t("detailSidebar.layoutRegionTypeDisplayNameHint", { defaultType: defaultTypeName })}
      </p>
    </div>
  );
}