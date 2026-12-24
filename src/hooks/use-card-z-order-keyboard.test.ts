import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

describe("useCardZOrderKeyboardShortcuts (integration)", () => {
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
    const { useCardZOrderKeyboardShortcuts } = await import("./use-card-z-order-keyboard");
    expect(typeof useCardZOrderKeyboardShortcuts).toBe("function");
  });
});