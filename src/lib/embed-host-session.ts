/**
 * In-memory sync metadata for the fsidx / embed host protocol.
 * Survives `createEmbedHostBridge().dispose()` so a remounted bridge (React Strict Mode,
 * effect re-run) does not treat the live Zustand board as empty and accept stale embed-loads.
 */
export type EmbedHostSessionSnapshot = {
  hostFileId: string | null;
  lastSyncedPersistKey: string | null;
  lastHostExportedAt: string | null;
  lastHostRevision: number;
  editable: boolean;
  autosaveEnabled: boolean;
};

const emptySession = (): EmbedHostSessionSnapshot => ({
  hostFileId: null,
  lastSyncedPersistKey: null,
  lastHostExportedAt: null,
  lastHostRevision: 0,
  editable: false,
  autosaveEnabled: false,
});

let session: EmbedHostSessionSnapshot = emptySession();

export function readEmbedHostSession(): Readonly<EmbedHostSessionSnapshot> {
  return session;
}

export function patchEmbedHostSession(patch: Partial<EmbedHostSessionSnapshot>): void {
  session = { ...session, ...patch };
}

export function resetEmbedHostSession(): void {
  session = emptySession();
}