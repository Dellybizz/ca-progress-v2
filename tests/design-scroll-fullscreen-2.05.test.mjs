import test from 'node:test';
import assert from 'node:assert/strict';
import { lockDocumentScroll } from '../lib/design/scroll-lock.ts';

test('closing scroll locks out of order does not unlock the remaining surface', () => {
  const attributes = new Map();
  const document = { body: {
    setAttribute: (key, value) => attributes.set(key, value),
    removeAttribute: key => attributes.delete(key),
  } };
  const viewer = lockDocumentScroll(document);
  const dialog = lockDocumentScroll(document);
  assert.equal(viewer.isTop(), false);
  assert.equal(dialog.isTop(), true);
  viewer.release();
  viewer.release();
  assert.equal(attributes.has('data-scroll-locked'), true);
  dialog.release();
  assert.equal(attributes.has('data-scroll-locked'), false);
  const reopened = lockDocumentScroll(document);
  dialog.release();
  assert.equal(reopened.isTop(), true);
  assert.equal(attributes.has('data-scroll-locked'), true);
  reopened.release();
});
