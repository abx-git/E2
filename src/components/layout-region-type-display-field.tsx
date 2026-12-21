"use client";

import { useT } from "@/i18n";
import { defaultLayoutRegionTypeDisplayName } from "@/lib/layout-region-labels";
import type { LayoutRegionElementType } from "@/lib/region-elements";
import type { ModelingMode } from "@/types/storm-element";

export function LayoutRegionTypeDisplayField({
  kind,
  typeDisplayName,
  modelingMode,
  onChange,
}: {
  kind: LayoutRegionElementType;
  typeDisplayName?: string;
  modelingMode: ModelingMode;
  onChange: (value: string | undefined) => void;
}) {
  const t = useT();
  const defaultTypeName = defaultLayoutRegionTypeDisplayName(t, kind, modelingMode);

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