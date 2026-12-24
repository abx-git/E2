import { describe, expect, it } from "vitest";

import { cardArrowShortcutAction } from "@/lib/card-arrow-keyboard";

describe("card-arrow-keyboard", () => {
  it("requires shift without other modifiers", () => {
    expect(
      cardArrowShortcutAction({
        key: "ArrowUp",
        shiftKey: true,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
      }),
    ).toBe("z-forward");
    expect(
      cardArrowShortcutAction({
        key: "ArrowUp",
        shiftKey: false,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
      }),
    ).toBeNull();
    expect(
      cardArrowShortcutAction({
        key: "ArrowRight",
        shiftKey: true,
        metaKey: true,
        ctrlKey: false,
        altKey: false,
      }),
    ).toBeNull();
  });

  it("maps horizontal arrows to display size", () => {
    expect(
      cardArrowShortcutAction({
        key: "ArrowRight",
        shiftKey: true,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
      }),
    ).toBe("size-larger");
    expect(
      cardArrowShortcutAction({
        key: "ArrowLeft",
        shiftKey: true,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
      }),
    ).toBe("size-smaller");
  });
});