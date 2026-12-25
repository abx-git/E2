# E2 embed — host protocol (v1)

When E2 runs inside an iframe and a **parent** app owns the `.e2.json` on disk (e.g. fsidx), use this protocol instead of E2 working-file autosave.

| Route | Use |
|-------|-----|
| `/embed/?embed=1` | Lightweight embed shell (e.g. fsidx **preview**, markdown exports) |
| `/host/` | **Full** E2 editor in an iframe (e.g. fsidx **edit** tab) — same messages, no embed UI limits |

Set `parentOrigin` on both URLs (comma-separated allowlist).

Set allowed parent origins on the embed URL:

```
https://abx-git.github.io/E2/embed/?embed=1&editable=1&parentOrigin=https%3A%2F%2Fyour-app.example
```

## Messages

| `type` | Direction | Purpose |
|--------|-----------|---------|
| `e2/embed-ready` | child → parent | `{ hostProtocol: 1 }` — child is listening |
| `e2/embed-load` | parent → child | `{ json, hostFileId, editable?, autosave?, revision? }` |
| `e2/embed-document` | child → parent | `{ json, hostFileId, revision, reason, expectedContentHash? }` |
| `e2/embed-request-save` | parent → child | `{ hostFileId? }` — immediate export before file switch |
| `e2/embed-save-ack` | parent → child | `{ hostFileId, ok, revision?, error? }` — after persisting to disk (`revision` should match the saved `embed-document`) |
| `e2/embed-dirty` | child → parent | `{ hostFileId, dirty }` — optional UI hint |
| `e2/embed-download` | child → parent | `{ filename, mime, dataBase64 }` — save export (SVG/PNG/PDF) when iframe sandbox blocks `<a download>` |

**Origin:** The embed page validates `event.origin` against `parentOrigin` query (comma-separated allowlist). Empty allowlist = legacy permissive mode.

**Autosave:** ~1.5s debounce after store changes when `editable` and `autosave` are true. Working-file disk persistence stays paused.

**Stale `embed-load` while dirty:** If the host posts `embed-load` for the **same** `hostFileId` while the editor has unsynced changes, the embed flushes first and waits for `embed-save-ack`. After a successful ack it **keeps** the flushed editor state and does **not** replace it with the older JSON from that load (multi-view edits such as “Create detail view” would otherwise disappear). Use a different `hostFileId` when switching files; then the pending load applies after the flush.

**Stale `embed-load` while clean:** If the editor is in sync and the incoming snapshot is **older** than the newest `exportedAt` / `revision` already seen for that `hostFileId` (e.g. another tab saved via fsidx, or a background tab waking up), the child **ignores** the load so an old iframe state cannot rewind the board. Sync metadata is kept in a module-level session so remounting the host bridge (iframe effect re-run) does not forget the newest disk generation and accept a stale follow-up `embed-load`.

**Stale tab autosave:** Each `e2/embed-document` includes `expectedContentHash` (stable board content fingerprint at last sync). The host must **reject** writes when the on-disk file content no longer matches — otherwise a lagging tab can overwrite a newer save. Optional monotonic `revision` on `embed-load` and in `embed-save-ack` strengthens ordering.

## fsidx example (sketch)

```javascript
iframe.onload = () => { /* wait for embed-ready */ };

window.addEventListener("message", (evt) => {
  if (evt.origin !== E2_ORIGIN) return;
  if (evt.data?.type === "e2/embed-ready") {
    iframe.contentWindow.postMessage(
      {
        type: "e2/embed-load",
        json: boardText,
        hostFileId: relativePath,
        editable: true,
      },
      E2_ORIGIN,
    );
  }
  if (evt.data?.type === "e2/embed-document") {
    await writeFile(relativePath, evt.data.json);
    iframe.contentWindow.postMessage(
      {
        type: "e2/embed-save-ack",
        hostFileId: evt.data.hostFileId,
        ok: true,
        revision: evt.data.revision,
      },
      E2_ORIGIN,
    );
  }
});
```

See also: [EMBED.md](EMBED.md).