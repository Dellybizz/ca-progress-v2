import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: "export { PdfFindIndex, getCachedPdfFind, retainPdfFind } from './pdf-find-index'; export { normalizePdfSearch } from './pdf-search'; export { findOcrBoxes } from './pdf-ocr';",
    resolveDir: fileURLToPath(new URL('../components/resources/', import.meta.url)),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { PdfFindIndex, getCachedPdfFind, retainPdfFind, normalizePdfSearch, findOcrBoxes } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
);

const normalized = value => normalizePdfSearch(value, false).text;
const result = (index, term) => [...index.find(normalized(term)).byPage.values()]
  .map(({ page, first, count }) => [page, first, count]);

test('preserves exact, ordered substring matches as pages arrive out of order', () => {
  const index = new PdfFindIndex(300);
  index.addText(300, normalized('PRIME COST / Prime Cost'));
  index.addText(33, normalized('prime is quoted after cost'));
  index.addText(32, normalized('Cost\n Prime  Cost'));
  assert.deepEqual(result(index, 'Prime Cost'), [[32, 0, 1], [300, 1, 2]]);
  assert.deepEqual(result(index, 'co'), [[32, 0, 2], [33, 2, 1], [300, 3, 2]]);
  index.addText(1, normalized('Prime   Cost'));
  assert.deepEqual(result(index, 'Prime Cost'), [[1, 0, 1], [32, 1, 1], [300, 2, 2]]);
  assert.equal(index.find('missing phrase').total, 0);
  assert.equal(index.find('').total, 0);
});

test('preserves accounting symbols, ligatures, decomposed Unicode and short terms', () => {
  const index = new PdfFindIndex(1);
  index.addText(1, normalized('A\u00adccount\t oﬃce ₹1,000 · CAFÉ · खर्च 🌟'));
  for (const term of ['ACCOUNT', 'office', '₹', '₹1,000', 'cafe\u0301', 'खर्च', '🌟']) {
    assert.deepEqual(result(index, term), [[1, 0, 1]], term);
  }
  assert.deepEqual(result(index, 'cafe'), [[1, 0, 1]]);
  assert.equal(normalizePdfSearch(' A\t\tB  ').text, normalized(' A\t\tB  '));
});

test('late OCR updates counts, keeps embedded text available, and resolves boxes in order', () => {
  const boxA = { left: 0, top: 0, width: 0.1, height: 0.1 };
  const boxB = { ...boxA, left: 0.2 };
  const boxC = { ...boxA, left: 0.4 };
  const index = new PdfFindIndex(2);
  index.addText(2, 'embedded reference prime cost');
  assert.equal(index.find('gst').total, 0);
  const ocr = { text: 'prime cost gst', spans: [
    { start: 0, end: 5, box: boxA },
    { start: 6, end: 10, box: boxB },
    { start: 11, end: 14, box: boxC },
  ] };
  index.addOcr(2, ocr);
  assert.deepEqual(result(index, 'GST'), [[2, 0, 1]]);
  assert.equal(index.find('prime cost').byPage.get(2).ocr, ocr);
  assert.equal(index.find('embedded reference').byPage.get(2).ocr, undefined);
  assert.deepEqual(findOcrBoxes(ocr, 'prime cost'), [[boxA, boxB]]);
  assert.deepEqual(findOcrBoxes(ocr, ''), []);
});

test('prepared indexes are isolated by account and revision and expire', context => {
  const now = new Date('2026-11-16T00:00:00Z');
  context.mock.timers.enable({ apis: ['Date'], now });
  const index = new PdfFindIndex(2);
  index.addText(1, 'prime cost');
  const key = JSON.stringify(['a', 'cost-sheet', 'revision-one', true]);
  retainPdfFind(key, index, false);
  assert.equal(getCachedPdfFind(key, 3), undefined);
  assert.equal(getCachedPdfFind(JSON.stringify(['b', 'cost-sheet', 'revision-one', true]), 2), undefined);
  assert.equal(getCachedPdfFind(JSON.stringify(['a', 'cost-sheet', 'revision-two', true]), 2), undefined);
  const resumed = getCachedPdfFind(key, 2);
  assert.equal(resumed.index, index);
  assert.equal(resumed.complete, false);
  assert.equal(resumed.index.pageStatus(1), 'scan');
  assert.equal(resumed.index.pageStatus(2), 'pending');
  assert.equal(getCachedPdfFind(key, 2), undefined);
  index.addOcr(1, { text: 'prime cost from a scan', spans: [] });
  index.addOcr(2, { text: '', spans: [] });
  assert.equal(index.pageStatus(1), 'ready');
  retainPdfFind(key, index, true);
  assert.equal(getCachedPdfFind(key, 2).complete, true);
  context.mock.timers.tick(5 * 60_000);
  assert.equal(getCachedPdfFind(key, 2), undefined);
});
