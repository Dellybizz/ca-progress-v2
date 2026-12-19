import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patchNotesCanvas } from './notes-canvas-compat.mjs';

const fixture = "import { ANDROID, PHONE, PHONE_DPR } from './device';\n    // the live canvas skips the compositor queue, the pen tip gets ink sooner. not on\n    // android, a see through low latency canvas can end up as a black sheet over the page\n    this.liveCtx = context2d(this.live, ANDROID ? {} : { desynchronized: true });\n    this.fast = this.liveCtx.getContextAttributes?.().desynchronized === true;\n    window.visualViewport?.addEventListener('resize', this.measure);\n    window.visualViewport?.removeEventListener('resize', this.measure);\n  private restored = () => {\n    penStats.restores++;";
test('transparent canvas uses compatible context and paired lifecycle listeners', () => {
  const result = patchNotesCanvas(fixture);
  assert.match(result, /alpha: true, desynchronized: false/);
  assert.match(result, /this\.fast = false/);
  assert.doesNotMatch(result, /ANDROID|desynchronized: true/);
  for (const event of ['visibilitychange','fullscreenchange','pageshow']) {
    assert.ok(result.includes("addEventListener('" + event + "', this.resumeCanvas)"));
    assert.ok(result.includes("removeEventListener('" + event + "', this.resumeCanvas)"));
  }
  assert.match(result, /this\.redrawAll\(\)/);
  assert.match(result, /this\.shownDirty = true/);
});
test('reject upstream drift instead of silently deploying an unpatched canvas', () => {
  assert.throws(() => patchNotesCanvas('changed'), /integration point changed/);
});
