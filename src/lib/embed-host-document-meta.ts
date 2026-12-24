import { boardContentHash } from "@/lib/working-file-write-fence";
import { parseExportedDocument } from "@/lib/storm-json";

export function readBoardExportedAt(json: string): string | null {
  const trimmed = json.trim();
  if (!trimmed) return null;
  try {
    const raw = parseExportedDocument(trimmed) as { exportedAt?: unknown };
    return typeof raw.exportedAt === "string" && raw.exportedAt.trim()
      ? raw.exportedAt.trim()
      : null;
  } catch {
    return null;
  }
}

/** Lexicographic compare works for ISO-8601 UTC timestamps from `exportedAt`. */
export function isExportedAtOlder(a: string, b: string): boolean {
  return a < b;
}

export function boardJsonContentHash(json: string): string | null {
  return boardContentHash(json);
}