import { describe, expect, it } from "vitest";

import { computeRegionRectForResize } from "@/lib/region-resize";

const orig = { x: 100, y: 200, width: 300, height: 150 };

describe("computeRegionRectForResize", () => {
  it("grows east without moving the west edge", () => {
    const next = computeRegionRectForResize(orig, "e", 40, 0, 40);
    expect(next.x).toBe(100);
    expect(next.y).toBe(200);
    expect(next.width).toBe(340);
    expect(next.height).toBe(150);
  });

  it("shrinks west while keeping the east edge fixed", () => {
    const next = computeRegionRectForResize(orig, "w", 50, 0, 40);
    expect(next.x).toBe(150);
    expect(next.width).toBe(250);
    expect(next.y + next.height).toBe(orig.y + orig.height);
  });

  it("grows south while keeping the north edge fixed", () => {
    const next = computeRegionRectForResize(orig, "s", 0, 30, 40);
    expect(next.y).toBe(200);
    expect(next.height).toBe(180);
    expect(next.x).toBe(100);
  });

  it("shrinks north while keeping the south edge fixed", () => {
    const next = computeRegionRectForResize(orig, "n", 0, -25, 40);
    expect(next.y).toBe(175);
    expect(next.height).toBe(175);
    expect(next.x + next.width).toBe(orig.x + orig.width);
  });
});