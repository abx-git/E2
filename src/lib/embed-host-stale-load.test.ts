import { describe, expect, it } from "vitest";

import { decideHostLoadWhenEditorClean } from "@/lib/embed-host-stale-load";
import {
  buildBoardSnapshot,
  createDefaultBoardDocument,
  stringifyExportedDocument,
} from "@/lib/storm-json";

function docJson(exportedAt: string, title: string) {
  const doc = createDefaultBoardDocument({ title });
  const snap = buildBoardSnapshot(doc);
  snap.exportedAt = exportedAt;
  return stringifyExportedDocument(snap);
}

describe("embed-host-stale-load", () => {
  it("rejects older exportedAt for same host file", () => {
    const newer = docJson("2026-12-24T12:00:00.000Z", "New");
    const older = docJson("2026-12-24T10:00:00.000Z", "Old");
    expect(
      decideHostLoadWhenEditorClean(
        { hostFileId: "a.e2.json", json: older },
        {
          currentHostFileId: "a.e2.json",
          lastHostExportedAt: "2026-12-24T12:00:00.000Z",
          lastHostRevision: 0,
          currentBoardJson: newer,
        },
      ),
    ).toBe("skip-stale");
  });

  it("accepts newer exportedAt", () => {
    const older = docJson("2026-12-24T10:00:00.000Z", "Old");
    const newer = docJson("2026-12-24T12:00:00.000Z", "New");
    expect(
      decideHostLoadWhenEditorClean(
        { hostFileId: "a.e2.json", json: newer },
        {
          currentHostFileId: "a.e2.json",
          lastHostExportedAt: "2026-12-24T10:00:00.000Z",
          lastHostRevision: 0,
          currentBoardJson: older,
        },
      ),
    ).toBe("apply");
  });

  it("rejects lower host revision", () => {
    const json = docJson("2026-12-24T12:00:00.000Z", "Same");
    const local = docJson("2026-12-24T13:00:00.000Z", "Local");
    expect(
      decideHostLoadWhenEditorClean(
        { hostFileId: "a.e2.json", json, loadRevision: 2 },
        {
          currentHostFileId: "a.e2.json",
          lastHostExportedAt: "2026-12-24T11:00:00.000Z",
          lastHostRevision: 5,
          currentBoardJson: local,
        },
      ),
    ).toBe("skip-stale");
  });
});