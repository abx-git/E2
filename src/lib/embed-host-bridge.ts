import { loadEmbedBoardFromText } from "@/lib/embed-board-load";
import {
  EMBED_DIRTY_MESSAGE,
  EMBED_DOCUMENT_MESSAGE,
  EMBED_HOST_PROTOCOL_VERSION,
  EMBED_LOAD_MESSAGE,
  EMBED_READY_MESSAGE,
  EMBED_REQUEST_SAVE_MESSAGE,
  type EmbedDocumentReason,
  isEmbedLoadMessage,
  isEmbedRequestSaveMessage,
  isEmbedSaveAckMessage,
} from "@/lib/embed-messages";
import { readBoardExportedAt } from "@/lib/embed-host-document-meta";
import {
  bumpHostExportedAt,
  bumpHostRevision,
  decideHostLoadWhenEditorClean,
} from "@/lib/embed-host-stale-load";
import { boardJsonFromStoreState, boardPersistKeyFromStoreState } from "@/lib/file-board-reconcile";
import { isAllowedEmbedHostOrigin } from "@/lib/embed-host-origin";
import { patchEmbedHostUi, resetEmbedHostUi } from "@/lib/embed-host-ui";
import {
  patchEmbedHostSession,
  readEmbedHostSession,
  resetEmbedHostSession,
} from "@/lib/embed-host-session";
import { setEmbedHostFlushHandler } from "@/lib/embed-host-save";
import { useStormBoardStore } from "@/store/storm-board-store";

const AUTOSAVE_DEBOUNCE_MS = 1500;

export type EmbedHostBridgeOptions = {
  allowedParentOrigins: string[];
  onHostFileLoaded?: (hostFileId: string) => void;
  /** Fired after each host `embed-load` (incl. editable flag for shell UI). */
  onHostLoad?: (info: { hostFileId: string; editable: boolean }) => void;
};

export type EmbedHostBridge = {
  postReady: () => void;
  handleMessage: (event: MessageEvent) => void;
  /** Export current store JSON to the host (`reason: flush`). */
  requestFlush: () => number | null;
  dispose: () => void;
};

type PendingHostLoad = {
  json: string;
  hostFileId: string;
  editable: boolean;
  autosave: boolean;
  loadRevision?: number;
};

export function createEmbedHostBridge(opts: EmbedHostBridgeOptions): EmbedHostBridge {
  const restored = readEmbedHostSession();
  let hostFileId: string | null = restored.hostFileId;
  let autosaveEnabled = restored.autosaveEnabled;
  let editable = restored.editable;
  let revision = 0;
  let lastSyncedPersistKey: string | null = restored.lastSyncedPersistKey;
  let lastHostExportedAt: string | null = restored.lastHostExportedAt;
  let lastHostRevision = restored.lastHostRevision;
  let awaitingAckRevision: number | null = null;
  let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribe: (() => void) | null = null;
  let pendingHostLoad: PendingHostLoad | null = null;
  /** Set when a host load is waiting on flush-ack before replacing board state. */
  let loadBlockedOnFlushRevision: number | null = null;

  const persistSession = () => {
    patchEmbedHostSession({
      hostFileId,
      lastSyncedPersistKey,
      lastHostExportedAt,
      lastHostRevision,
      editable,
      autosaveEnabled,
    });
  };

  const postToParent = (payload: Record<string, unknown>) => {
    if (typeof window === "undefined") return;
    try {
      window.parent.postMessage(payload, "*");
    } catch {
      /* ignore */
    }
  };

  const postDirty = (dirty: boolean) => {
    if (!hostFileId) return;
    patchEmbedHostUi({ dirty, ...(dirty ? {} : { syncing: false }) });
    postToParent({
      type: EMBED_DIRTY_MESSAGE,
      hostFileId,
      dirty,
    });
  };

  const isStoreDirtyVsHost = (): boolean => {
    if (!hostFileId || !editable) return false;
    return boardPersistKeyFromStoreState() !== lastSyncedPersistKey;
  };

  const exportAndSend = (reason: EmbedDocumentReason): number | null => {
    if (!hostFileId || !editable) return null;
    const json = boardJsonFromStoreState();
    revision += 1;
    awaitingAckRevision = revision;
    const msg = {
      type: EMBED_DOCUMENT_MESSAGE,
      json,
      hostFileId,
      revision,
      reason,
      ...(lastSyncedPersistKey ? { expectedContentHash: lastSyncedPersistKey } : {}),
    };
    postToParent(msg);
    patchEmbedHostUi({ dirty: true, syncing: true });
    postDirty(true);
    return revision;
  };

  const scheduleAutosave = () => {
    if (!hostFileId || !editable || !autosaveEnabled) return;
    if (pendingHostLoad) return;
    const key = boardPersistKeyFromStoreState();
    if (key === lastSyncedPersistKey) return;
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null;
      const keyNow = boardPersistKeyFromStoreState();
      if (keyNow === lastSyncedPersistKey) return;
      exportAndSend("autosave");
    }, AUTOSAVE_DEBOUNCE_MS);
  };

  const startStoreWatch = () => {
    unsubscribe?.();
    unsubscribe = useStormBoardStore.subscribe(() => {
      scheduleAutosave();
      if (!hostFileId) return;
      const key = boardPersistKeyFromStoreState();
      postDirty(key !== lastSyncedPersistKey);
    });
  };

  const stopStoreWatch = () => {
    unsubscribe?.();
    unsubscribe = null;
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
  };

  const applyLoad = (load: PendingHostLoad) => {
    stopStoreWatch();
    const previousHostFileId = hostFileId;
    if (previousHostFileId && previousHostFileId !== load.hostFileId) {
      resetEmbedHostSession();
      lastHostExportedAt = null;
      lastHostRevision = 0;
      lastSyncedPersistKey = null;
    }
    hostFileId = load.hostFileId;
    editable = load.editable;
    autosaveEnabled = load.autosave;
    revision = 0;
    awaitingAckRevision = null;
    loadBlockedOnFlushRevision = null;
    loadEmbedBoardFromText(load.json, { editable: load.editable });
    lastSyncedPersistKey = boardPersistKeyFromStoreState();
    const incomingAt = readBoardExportedAt(load.json);
    if (previousHostFileId !== load.hostFileId) {
      lastHostRevision = load.loadRevision ?? 0;
      lastHostExportedAt = incomingAt;
    } else {
      lastHostRevision = bumpHostRevision(load.loadRevision, lastHostRevision);
      lastHostExportedAt = bumpHostExportedAt(incomingAt, lastHostExportedAt);
    }
    startStoreWatch();
    opts.onHostFileLoaded?.(load.hostFileId);
    opts.onHostLoad?.({ hostFileId: load.hostFileId, editable: load.editable });
    patchEmbedHostUi({
      active: true,
      hostFileId: load.hostFileId,
      dirty: false,
      syncing: false,
    });
    postDirty(false);
    persistSession();
  };

  const tryApplyPendingLoadAfterFlush = () => {
    if (!pendingHostLoad || loadBlockedOnFlushRevision === null) return;
    const load = pendingHostLoad;
    pendingHostLoad = null;
    loadBlockedOnFlushRevision = null;
    // Same host file: flush already exported current editor state — do not rewind
    // to the stale JSON that triggered the guarded load (e.g. fsidx follow-parent).
    if (hostFileId && load.hostFileId === hostFileId) {
      lastSyncedPersistKey = boardPersistKeyFromStoreState();
      postDirty(isStoreDirtyVsHost());
      opts.onHostLoad?.({ hostFileId: load.hostFileId, editable: load.editable });
      startStoreWatch();
      return;
    }
    if (decideHostLoadForCleanEditor(load) !== "apply") {
      resumeAfterSkippedHostLoad(load);
      return;
    }
    applyLoad(load);
  };

  const decideHostLoadForCleanEditor = (load: PendingHostLoad) => {
    if (isStoreDirtyVsHost()) return "apply" as const;
    return decideHostLoadWhenEditorClean(
      {
        hostFileId: load.hostFileId,
        json: load.json,
        loadRevision: load.loadRevision,
      },
      {
        currentHostFileId: hostFileId,
        lastHostExportedAt,
        lastHostRevision,
        currentBoardJson: boardJsonFromStoreState(),
      },
    );
  };

  const resumeAfterSkippedHostLoad = (load: PendingHostLoad) => {
    lastHostRevision = bumpHostRevision(load.loadRevision, lastHostRevision);
    lastHostExportedAt = bumpHostExportedAt(readBoardExportedAt(load.json), lastHostExportedAt);
    startStoreWatch();
    opts.onHostLoad?.({ hostFileId: load.hostFileId, editable: load.editable });
    persistSession();
  };

  const handleSaveAck = (ack: { hostFileId: string; ok: boolean; revision?: number }) => {
    if (hostFileId && ack.hostFileId !== hostFileId) return;

    if (
      ack.revision !== undefined &&
      awaitingAckRevision !== null &&
      ack.revision !== awaitingAckRevision
    ) {
      return;
    }

    if (!ack.ok) {
      postDirty(true);
      if (pendingHostLoad && loadBlockedOnFlushRevision !== null) {
        pendingHostLoad = null;
        loadBlockedOnFlushRevision = null;
      }
      return;
    }

    awaitingAckRevision = null;
    lastSyncedPersistKey = boardPersistKeyFromStoreState();
    lastHostRevision = bumpHostRevision(ack.revision, lastHostRevision);
    lastHostExportedAt = bumpHostExportedAt(
      readBoardExportedAt(boardJsonFromStoreState()),
      lastHostExportedAt,
    );
    patchEmbedHostUi({ dirty: false, syncing: false });
    postDirty(false);
    persistSession();

    if (pendingHostLoad && loadBlockedOnFlushRevision !== null) {
      if (
        ack.revision === undefined ||
        ack.revision === loadBlockedOnFlushRevision
      ) {
        tryApplyPendingLoadAfterFlush();
      }
    }
  };

  const requestFlush = (): number | null => {
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    return exportAndSend("flush");
  };

  setEmbedHostFlushHandler(requestFlush);

  if (hostFileId) {
    patchEmbedHostUi({
      active: true,
      hostFileId,
      dirty: isStoreDirtyVsHost(),
      syncing: awaitingAckRevision !== null,
    });
    if (editable) {
      startStoreWatch();
    }
    persistSession();
  }

  return {
    postReady: () => {
      postToParent({
        type: EMBED_READY_MESSAGE,
        hostProtocol: EMBED_HOST_PROTOCOL_VERSION,
      });
    },

    requestFlush,

    handleMessage: (event: MessageEvent) => {
      if (!isAllowedEmbedHostOrigin(event.origin, opts.allowedParentOrigins)) return;

      if (isEmbedLoadMessage(event.data)) {
        const data = event.data;
        const nextId =
          typeof data.hostFileId === "string" && data.hostFileId.trim()
            ? data.hostFileId.trim()
            : hostFileId ?? "default";
        const nextEditable = data.editable === true;
        const nextAutosave = data.autosave ?? nextEditable;

        stopStoreWatch();
        if (autosaveTimer) {
          clearTimeout(autosaveTimer);
          autosaveTimer = null;
        }

        const load: PendingHostLoad = {
          json: data.json,
          hostFileId: nextId,
          editable: nextEditable,
          autosave: nextAutosave,
          loadRevision:
            typeof data.revision === "number" && Number.isFinite(data.revision)
              ? data.revision
              : undefined,
        };

        if (isStoreDirtyVsHost()) {
          pendingHostLoad = load;
          const sent = exportAndSend("flush");
          if (sent === null) {
            pendingHostLoad = null;
            applyLoad(load);
            return;
          }
          loadBlockedOnFlushRevision = sent;
          return;
        }

        if (decideHostLoadForCleanEditor(load) !== "apply") {
          resumeAfterSkippedHostLoad(load);
          return;
        }

        applyLoad(load);
        return;
      }

      if (isEmbedRequestSaveMessage(event.data)) {
        const req = event.data;
        if (req.hostFileId && hostFileId && req.hostFileId !== hostFileId) return;
        if (autosaveTimer) {
          clearTimeout(autosaveTimer);
          autosaveTimer = null;
        }
        exportAndSend("flush");
        return;
      }

      if (isEmbedSaveAckMessage(event.data)) {
        handleSaveAck(event.data);
      }
    },

    dispose: () => {
      setEmbedHostFlushHandler(null);
      stopStoreWatch();
      pendingHostLoad = null;
      loadBlockedOnFlushRevision = null;
      persistSession();
      resetEmbedHostUi();
    },
  };
}