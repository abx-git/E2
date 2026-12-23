/** UI state while E2 board JSON is owned by a parent frame (fsidx host protocol). */

export type EmbedHostUiState = {
  active: boolean;
  hostFileId: string | null;
  dirty: boolean;
  syncing: boolean;
};

let state: EmbedHostUiState = {
  active: false,
  hostFileId: null,
  dirty: false,
  syncing: false,
};

const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function getEmbedHostUiState(): EmbedHostUiState {
  return { ...state };
}

export function patchEmbedHostUi(patch: Partial<EmbedHostUiState>): void {
  state = { ...state, ...patch };
  notify();
}

export function resetEmbedHostUi(): void {
  state = {
    active: false,
    hostFileId: null,
    dirty: false,
    syncing: false,
  };
  notify();
}

export function subscribeEmbedHostUi(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function embedHostFileBasename(hostFileId: string | null): string | null {
  if (!hostFileId?.trim()) return null;
  const parts = hostFileId.replace(/\\/g, "/").split("/");
  return parts[parts.length - 1] || hostFileId;
}