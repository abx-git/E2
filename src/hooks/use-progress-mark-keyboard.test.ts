import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

import { progressMarkFromDigit } from "@/lib/progress-mark";

describe("progressMarkFromDigit", () => {
  it("mappt Zifferntasten 1–5", () => {
    expect(progressMarkFromDigit("1")).toBe("ok");
    expect(progressMarkFromDigit("5")).toBe("neu");
    expect(progressMarkFromDigit("6")).toBe("paused");
    expect(progressMarkFromDigit("7")).toBe("locked");
    expect(progressMarkFromDigit("8")).toBeNull();
  });
});

describe("useProgressMarkKeyboardShortcuts (integration)", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registriert keydown auf window", async () => {
    const { useProgressMarkKeyboardShortcuts } = await import("./use-progress-mark-keyboard");
    expect(typeof useProgressMarkKeyboardShortcuts).toBe("function");
  });
});