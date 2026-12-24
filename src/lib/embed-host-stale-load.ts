import {
  boardJsonContentHash,
  isExportedAtOlder,
  readBoardExportedAt,
} from "@/lib/embed-host-document-meta";
import { boardStatesEquivalent } from "@/lib/file-board-reconcile";

export type HostLoadDecision = "apply" | "skip-stale" | "skip-unchanged";

export type HostLoadStaleInput = {
  hostFileId: string;
  json: string;
  /** Monotonic revision from host (`embed-load.revision`), when provided. */
  loadRevision?: number;
};

export type HostLoadStaleContext = {
  /** File currently open in the editor, if any. */
  currentHostFileId: string | null;
  /** Newest `exportedAt` known to be on disk for `currentHostFileId`. */
  lastHostExportedAt: string | null;
  lastHostRevision: number;
  /** Current editor JSON (export text) when checking without applying. */
  currentBoardJson?: string;
};

/**
 * Whether an `embed-load` may replace a clean editor for the same `hostFileId`.
 * Older snapshots (stale tab / cached parent read) must not rewind a newer disk state.
 */
export function decideHostLoadWhenEditorClean(
  load: HostLoadStaleInput,
  ctx: HostLoadStaleContext,
): HostLoadDecision {
  if (ctx.currentHostFileId && load.hostFileId !== ctx.currentHostFileId) {
    return "apply";
  }

  if (ctx.currentBoardJson && boardStatesEquivalent(load.json, ctx.currentBoardJson)) {
    return "skip-unchanged";
  }

  if (load.loadRevision !== undefined && load.loadRevision < ctx.lastHostRevision) {
    return "skip-stale";
  }

  const incomingAt = readBoardExportedAt(load.json);
  if (
    incomingAt &&
    ctx.lastHostExportedAt &&
    isExportedAtOlder(incomingAt, ctx.lastHostExportedAt)
  ) {
    return "skip-stale";
  }

  const incomingHash = boardJsonContentHash(load.json);
  const currentHash = ctx.currentBoardJson ? boardJsonContentHash(ctx.currentBoardJson) : null;
  if (
    incomingHash &&
    currentHash &&
    incomingHash === currentHash &&
    load.loadRevision === undefined &&
    !incomingAt
  ) {
    return "skip-unchanged";
  }

  return "apply";
}

export function bumpHostRevision(revision: number | undefined, last: number): number {
  if (revision === undefined || !Number.isFinite(revision)) return last;
  return Math.max(last, revision);
}

export function bumpHostExportedAt(
  exportedAt: string | null,
  last: string | null,
): string | null {
  if (!exportedAt) return last;
  if (!last) return exportedAt;
  return isExportedAtOlder(last, exportedAt) ? exportedAt : last;
}