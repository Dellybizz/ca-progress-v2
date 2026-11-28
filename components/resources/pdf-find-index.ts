import type { OcrText } from './pdf-ocr';

const BUCKETS = 4096;
const MIN_EMBEDDED_TEXT = 120;

function trigram(text: string, start: number) {
  const a = text.charCodeAt(start);
  const b = text.charCodeAt(start + 1);
  const c = text.charCodeAt(start + 2);
  return (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (BUCKETS - 1);
}

function countMatches(text: string, term: string) {
  let count = 0;
  for (let match = text.indexOf(term); match !== -1; match = text.indexOf(term, match + term.length)) count++;
  return count;
}

export type PdfMatch = { page: number; occurrence: number };
type PageMatches = { page: number; first: number; count: number; ocr?: OcrText };
type SearchPage = { text: string; ocr?: OcrText };

export const emptyPdfMatches = { total: 0, byPage: new Map<number, PageMatches>() };

/** Index normalized substrings by page. Verify candidates to resolve hash collisions and phrase order. */
export class PdfFindIndex {
  private readonly pages: (SearchPage | undefined)[];
  private readonly postings: Uint32Array;
  private readonly blocks: number;
  private readonly cache = new Map<string, typeof emptyPdfMatches>();

  constructor(pageCount: number) {
    this.pages = Array.from({ length: pageCount });
    this.blocks = Math.ceil(pageCount / 32);
    this.postings = new Uint32Array(BUCKETS * this.blocks);
  }

  get pageCount() { return this.pages.length; }

  get hasText() { return this.pages.some(page => page !== undefined); }

  pageStatus(number: number) {
    const page = this.pages[number - 1];
    if (!page) return 'pending';
    return page.text.length < MIN_EMBEDDED_TEXT && !page.ocr ? 'scan' : 'ready';
  }

  get estimatedBytes() {
    return this.postings.byteLength + this.pages.reduce((total, page) =>
      total + (page ? 2 * (page.text.length + (page.ocr?.text.length ?? 0)) + 96 * (page.ocr?.spans.length ?? 0) : 0),
    0);
  }

  addText(page: number, text: string) {
    this.pages[page - 1] = { ...this.pages[page - 1], text };
    this.addPostings(page, text);
  }

  addOcr(page: number, ocr: OcrText) {
    const existing = this.pages[page - 1];
    this.pages[page - 1] = { text: existing?.text ?? '', ocr };
    this.addPostings(page, ocr.text);
  }

  private addPostings(page: number, text: string) {
    const slot = (page - 1) >>> 5;
    const bit = 1 << ((page - 1) & 31);
    for (let at = 0; at + 2 < text.length; at++) {
      this.postings[trigram(text, at) * this.blocks + slot] |= bit;
    }
    this.cache.clear();
  }

  find(term: string) {
    if (!term) return emptyPdfMatches;
    const cached = this.cache.get(term);
    if (cached) return cached;
    const byPage = new Map<number, PageMatches>();
    let total = 0;
    const check = (index: number) => {
      const page = this.pages[index];
      if (!page) return;
      const ocrCount = page.ocr ? countMatches(page.ocr.text, term) : 0;
      const count = ocrCount || countMatches(page.text, term);
      if (!count) return;
      byPage.set(index + 1, { page: index + 1, first: total, count, ocr: ocrCount ? page.ocr : undefined });
      total += count;
    };

    if (term.length < 3) {
      this.pages.forEach((_, index) => check(index));
    } else {
      // Intersect up to ten evenly spaced trigrams. Longer queries are still verified in full.
      const trigrams = Math.min(term.length - 2, 10);
      const rows = Array.from({ length: trigrams }, (_, i) =>
        trigram(term, Math.floor(i * (term.length - 3) / Math.max(1, trigrams - 1))) * this.blocks,
      );
      for (let block = 0; block < this.blocks; block++) {
        let candidates = this.postings[rows[0] + block];
        for (let row = 1; candidates && row < rows.length; row++) {
          candidates &= this.postings[rows[row] + block];
        }
        while (candidates) {
          const bit = 31 - Math.clz32(candidates & -candidates);
          check(block * 32 + bit);
          candidates &= candidates - 1;
        }
      }
    }
    const result = { total, byPage };
    if (this.cache.size === 8) {
      const oldest = this.cache.keys().next();
      if (!oldest.done) this.cache.delete(oldest.value);
    }
    this.cache.set(term, result);
    return result;
  }
}

const RETAIN_MS = 5 * 60_000;
const RETAIN_BYTES = 8 * 1024 * 1024;
const recentIndexes = new Map<string, { index: PdfFindIndex; complete: boolean; expires: number; bytes: number }>();

function pruneRecentIndexes(now: number) {
  for (const [key, entry] of recentIndexes) {
    if (entry.expires <= now) recentIndexes.delete(key);
  }
}

/** Only called after the viewer has opened the same authorized revision. */
export function getCachedPdfFind(key: string | undefined, pageCount: number) {
  if (!key) return;
  pruneRecentIndexes(Date.now());
  const entry = recentIndexes.get(key);
  if (entry?.index.pageCount !== pageCount) return;
  recentIndexes.delete(key);
  // A reader resumes a partial index exclusively. Completed ones are safe to share.
  if (entry.complete) recentIndexes.set(key, entry);
  return entry;
}

export function retainPdfFind(key: string, index: PdfFindIndex, complete: boolean) {
  if (!index.hasText) return;
  const bytes = index.estimatedBytes;
  if (bytes > RETAIN_BYTES) return;
  const now = Date.now();
  pruneRecentIndexes(now);
  if (!complete && recentIndexes.get(key)?.complete) return;
  recentIndexes.delete(key);
  recentIndexes.set(key, { index, complete, expires: now + RETAIN_MS, bytes });
  let total = [...recentIndexes.values()].reduce((sum, item) => sum + item.bytes, 0);
  for (const [key, item] of recentIndexes) {
    if (recentIndexes.size <= 4 && total <= RETAIN_BYTES) break;
    recentIndexes.delete(key);
    total -= item.bytes;
  }
}
