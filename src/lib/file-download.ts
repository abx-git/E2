import {
  isEmbedHostedInParentWindow,
  readParentOriginsFromSearch,
} from "@/lib/embed-host-origin";
import { EMBED_DOWNLOAD_MESSAGE } from "@/lib/embed-messages";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function postDownloadToParent(filename: string, mime: string, bytes: Uint8Array): boolean {
  if (typeof window === "undefined" || !isEmbedHostedInParentWindow()) return false;
  readParentOriginsFromSearch(window.location.search);
  try {
    window.parent.postMessage(
      {
        type: EMBED_DOWNLOAD_MESSAGE,
        filename,
        mime,
        dataBase64: bytesToBase64(bytes),
      },
      "*",
    );
    return true;
  } catch {
    return false;
  }
}

function triggerLocalDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadBlob(filename: string, blob: Blob): void {
  void blob.arrayBuffer().then((buf) => {
    const bytes = new Uint8Array(buf);
    const mime = blob.type || "application/octet-stream";
    if (postDownloadToParent(filename, mime, bytes)) return;
    triggerLocalDownload(filename, blob);
  });
}

export function downloadBytes(filename: string, mime: string, bytes: Uint8Array): void {
  if (postDownloadToParent(filename, mime, bytes)) return;
  const copy = Uint8Array.from(bytes);
  triggerLocalDownload(filename, new Blob([copy], { type: mime }));
}

export function downloadTextFile(
  filename: string,
  content: string,
  mime = "text/plain;charset=utf-8",
): void {
  downloadBlob(filename, new Blob([content], { type: mime }));
}