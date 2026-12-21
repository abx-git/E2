import { describe, expect, it } from "vitest";

import { createTranslator } from "@/i18n/translate";
import {
  decodeElementTypeOption,
  encodeElementTypeOption,
  freeformElementTypeSelectOptions,
} from "@/lib/element-type-select";

const t = createTranslator("de");

describe("element-type-select", () => {
  it("encodes and decodes custom card stereotypes", () => {
    expect(encodeElementTypeOption("customCard", "abc")).toBe("customCard:abc");
    expect(decodeElementTypeOption("customCard:abc")).toEqual({
      type: "customCard",
      customTypeId: "abc",
    });
    expect(decodeElementTypeOption("note")).toEqual({ type: "note" });
  });

  it("lists view stereotypes instead of a single generic customCard row", () => {
    const options = freeformElementTypeSelectOptions(
      t,
      ["customCard", "note"],
      [
        { id: "t1", name: "Interface", fill: "#fff", stroke: "#000", ink: "#111" },
        { id: "t2", name: "Class", fill: "#eee", stroke: "#000", ink: "#111" },
      ],
    );
    expect(options.map((o) => o.value)).toEqual(["note", "customCard:t1", "customCard:t2"]);
    expect(options[1]?.label).toBe("Interface");
  });
});