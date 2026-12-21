"use client";

import { useEffect, useState } from "react";

import { DrawioCanvas } from "@/components/drawio-canvas";
import { StormCanvas } from "@/components/storm-canvas";
import {
  readCanvasEngine,
  subscribeCanvasEngine,
  type CanvasEngine,
} from "@/lib/canvas-engine-prefs";

export type BoardCanvasProps = {
  /** FS-IDX / iframe embed: stay on legacy canvas (context menu + store parity). */
  lockCanvasEngine?: boolean;
};

/**
 * SSR / static export always renders legacy canvas first so HTML matches hydration.
 * Engine from localStorage applies after mount only (unless locked).
 */
export function BoardCanvas({ lockCanvasEngine = false }: BoardCanvasProps) {
  const [engine, setEngine] = useState<CanvasEngine>("legacy");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (lockCanvasEngine) {
      setEngine("legacy");
      setReady(true);
      return;
    }
    setEngine(readCanvasEngine());
    setReady(true);
    return subscribeCanvasEngine(() => setEngine(readCanvasEngine()));
  }, [lockCanvasEngine]);

  if (!ready || lockCanvasEngine || engine === "legacy") return <StormCanvas />;
  return <DrawioCanvas />;
}