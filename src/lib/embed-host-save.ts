/**
 * When E2 runs in an fsidx (or other) host iframe, disk persistence is owned by the parent.
 * Bridge code registers a flush handler; StormBoard "Speichern" triggers host export instead of Save as.
 */
let flushToHost: (() => number | null) | null = null;

export function setEmbedHostFlushHandler(fn: (() => number | null) | null): void {
  flushToHost = fn;
}

export function isEmbedHostPersistenceActive(): boolean {
  return flushToHost !== null;
}

/** Push current board JSON to the host (flush). Returns false when no host bridge is active. */
export function flushEmbedHostDocument(): boolean {
  if (!flushToHost) return false;
  return flushToHost() !== null;
}