"use client";

import { useEffect, useMemo, useState } from "react";

import { StormBoard } from "@/components/storm-board";
import {
  isAllowedEmbedHostOrigin,
  isEmbedHostedInParentWindow,
  readParentOriginsFromSearch,
} from "@/lib/embed-host-origin";
import { setWorkingFilePersistPaused } from "@/lib/working-file";

/**
 * Full E2 UI for fsidx host tabs (`/host/`). Same postMessage protocol as `/embed/`,
 * but without embed shell restrictions (canvas engine, view tabs, exports, …).
 */
export function StormBoardHost() {
  const hosted = useMemo(() => isEmbedHostedInParentWindow(), []);
  const [boardLoaded, setBoardLoaded] = useState(!hosted);

  const allowedParentOrigins = useMemo(() => {
    if (typeof window === "undefined") return [];
    return readParentOriginsFromSearch(window.location.search);
  }, []);

  useEffect(() => {
    if (!hosted) return;
    setWorkingFilePersistPaused(true, "fsidx_host");
    let disposed = false;
    let bridge: import("@/lib/embed-host-bridge").EmbedHostBridge | null = null;
    const onMessage = (event: MessageEvent) => {
      if (!isAllowedEmbedHostOrigin(event.origin, allowedParentOrigins)) return;
      bridge?.handleMessage(event);
    };
    window.addEventListener("message", onMessage);
    void import("@/lib/embed-host-bridge").then(({ createEmbedHostBridge }) => {
      if (disposed) return;
      bridge = createEmbedHostBridge({
        allowedParentOrigins,
        onHostFileLoaded: () => setBoardLoaded(true),
      });
      bridge.postReady();
    });
    return () => {
      disposed = true;
      window.removeEventListener("message", onMessage);
      bridge?.dispose();
    };
  }, [allowedParentOrigins, hosted]);

  return (
    <div className="relative h-dvh min-h-0 w-full overflow-hidden">
      {hosted && !boardLoaded ? (
        <div
          className="absolute inset-0 z-[3000] flex items-center justify-center bg-background text-sm text-[var(--muted)]"
          aria-busy="true"
        >
          Warte auf Board von fsidx…
        </div>
      ) : null}
      <StormBoard />
    </div>
  );
}