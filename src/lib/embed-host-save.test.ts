import { describe, expect, it } from "vitest";

import {
  flushEmbedHostDocument,
  isEmbedHostPersistenceActive,
  setEmbedHostFlushHandler,
} from "@/lib/embed-host-save";

describe("embed-host-save", () => {
  it("flushes through a registered host handler", () => {
    let called = false;
    setEmbedHostFlushHandler(() => {
      called = true;
      return 1;
    });
    expect(isEmbedHostPersistenceActive()).toBe(true);
    expect(flushEmbedHostDocument()).toBe(true);
    expect(called).toBe(true);
    setEmbedHostFlushHandler(null);
    expect(flushEmbedHostDocument()).toBe(false);
  });
});