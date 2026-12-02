import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { edgeExtractor } from '../lib/academic/ingestion/edge-extractor.mjs';
import { parsePages } from '../lib/academic/ingestion/parse.mjs';
import { validateExtraction } from '../lib/academic/ingestion/validate.mjs';

test('edge extractor preserves nested numbering and requires review of every native page', async () => {
 const bytes = readFileSync(new URL('./fixtures/phase-1-05/paper.pdf', import.meta.url));
 assert.equal((await edgeExtractor.inspect(bytes)).pageCount, 1);
 const page = await edgeExtractor.page(bytes, 1);
 const paper = parsePages([page]);
 assert.deepEqual(paper.questions.map(q => q.label), ['1','2','2(a)','2(a)(i)']);
 assert.ok(validateExtraction({ paper, pages:[page], mappings:[] }, {expectedPages:1})
  .some(issue => issue.code === 'edge-layout-review'));
});
