export const NOTE_HTML_MAX_BYTES = 200_000;
// Leave room for extracted text and note metadata within D1's 2 MB row budget.
export const STRUCTURED_NOTE_HTML_MAX_BYTES = 1_200_000;
export const NOTE_TEXT_MAX_BYTES = 120_000;
export const LEGACY_NOTE_TAGS = ['p','br','strong','b','em','i','u','ul','ol','li','blockquote','a','h1','h2','h3','h4','code','pre','mark','hr','table','thead','tbody','tfoot','tr','th','td'] as const;
export function assertNoteContentSize(html: string, text?: string, structured = false) {
  if (new TextEncoder().encode(html).length > (structured ? STRUCTURED_NOTE_HTML_MAX_BYTES : NOTE_HTML_MAX_BYTES) || (text !== undefined && new TextEncoder().encode(text).length > NOTE_TEXT_MAX_BYTES)) {
    throw new Error('This note is too large. Split it into smaller notes; your content has not been shortened.');
  }
}

// Request budget for the current private chunked snapshot transport.
export const PRIVATE_NOTE_SNAPSHOT_MAX_BYTES = 16 * 1024 * 1024;
