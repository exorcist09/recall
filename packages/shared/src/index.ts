export const MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
export const ALLOWED_PDF_MIME_TYPES = new Set(['application/pdf']);

/** Checks the %PDF- magic header at the start of an uploaded buffer. */
export function isPdfBuffer(buffer: Uint8Array): boolean {
  if (buffer.byteLength < 5) return false;
  return (
    buffer[0] === 0x25 && // %
    buffer[1] === 0x50 && // P
    buffer[2] === 0x44 && // D
    buffer[3] === 0x46 && // F
    buffer[4] === 0x2d // -
  );
}

/** Strips unsafe path segments and non-printable characters from filenames. */
export function sanitizeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? 'document.pdf';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  return cleaned.length > 0 ? cleaned.slice(0, 180) : 'document.pdf';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(1)} ${units[idx]}`;
}

const SNIPPET_STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'did', 'do', 'does',
  'for', 'from', 'had', 'has', 'have', 'how', 'in', 'is', 'it', 'of', 'on',
  'or', 'that', 'the', 'this', 'to', 'was', 'were', 'what', 'when', 'where',
  'which', 'who', 'why', 'will', 'with',
]);

/** Builds a short excerpt centered around the most specific matching search term. */
export function buildSnippet(text: string, query: string, maxLength = 220): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  if (normalized.length <= maxLength) return normalized;

  const rawTerms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const meaningful = rawTerms.filter((t) => !SNIPPET_STOP_WORDS.has(t));
  const terms = (meaningful.length > 0 ? meaningful : rawTerms).sort((a, b) => b.length - a.length);

  const lower = normalized.toLowerCase();
  let matchIndex = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx !== -1) {
      matchIndex = idx;
      break;
    }
  }

  if (matchIndex === -1) {
    return `${normalized.slice(0, maxLength - 3).trimEnd()}...`;
  }

  const half = Math.floor(maxLength / 2);
  const start = Math.max(0, matchIndex - half);
  const end = Math.min(normalized.length, start + maxLength);
  const prefix = start > 0 ? '...' : '';
  const suffix = end < normalized.length ? '...' : '';
  return `${prefix}${normalized.slice(start, end).trim()}${suffix}`;
}
