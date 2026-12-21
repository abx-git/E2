export type RegionResizeHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export type RegionRect = { x: number; y: number; width: number; height: number };

/**
 * Resize a region by moving only the edges touched by `handle`.
 * The opposite edges stay fixed in world space (standard drag-handle behavior).
 */
export function computeRegionRectForResize(
  orig: RegionRect,
  handle: RegionResizeHandle,
  dx: number,
  dy: number,
  minSize: number,
): RegionRect {
  let left = orig.x;
  let top = orig.y;
  let right = orig.x + orig.width;
  let bottom = orig.y + orig.height;

  if (handle.includes("e")) right += dx;
  if (handle.includes("w")) left += dx;
  if (handle.includes("s")) bottom += dy;
  if (handle.includes("n")) top += dy;

  if (right - left < minSize) {
    if (handle.includes("w") && !handle.includes("e")) {
      left = right - minSize;
    } else if (handle.includes("e") && !handle.includes("w")) {
      right = left + minSize;
    } else {
      const cx = (left + right) / 2;
      left = cx - minSize / 2;
      right = cx + minSize / 2;
    }
  }

  if (bottom - top < minSize) {
    if (handle.includes("n") && !handle.includes("s")) {
      top = bottom - minSize;
    } else if (handle.includes("s") && !handle.includes("n")) {
      bottom = top + minSize;
    } else {
      const cy = (top + bottom) / 2;
      top = cy - minSize / 2;
      bottom = cy + minSize / 2;
    }
  }

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}