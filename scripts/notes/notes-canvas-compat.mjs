// Pinned Brainotes canvas compatibility: remove known low-latency transparent surface risk.
const changes = [
  [
    "import { ANDROID, PHONE, PHONE_DPR } from './device';",
    "import { PHONE, PHONE_DPR } from './device';"
  ],
  [
    "    // the live canvas skips the compositor queue, the pen tip gets ink sooner. not on\n    // android, a see through low latency canvas can end up as a black sheet over the page\n    this.liveCtx = context2d(this.live, ANDROID ? {} : { desynchronized: true });\n    this.fast = this.liveCtx.getContextAttributes?.().desynchronized === true;",
    "    // Transparent desynchronized surfaces can become opaque black on some GPU/browser combinations.\n    // Keep the overlay transparent and draw live ink in the normal animation-frame loop.\n    this.liveCtx = context2d(this.live, { alpha: true, desynchronized: false });\n    this.fast = false;"
  ],
  [
    "    window.visualViewport?.addEventListener('resize', this.measure);",
    "    window.visualViewport?.addEventListener('resize', this.measure);\n    document.addEventListener('visibilitychange', this.resumeCanvas);\n    document.addEventListener('fullscreenchange', this.resumeCanvas);\n    window.addEventListener('pageshow', this.resumeCanvas);"
  ],
  [
    "    window.visualViewport?.removeEventListener('resize', this.measure);",
    "    window.visualViewport?.removeEventListener('resize', this.measure);\n    document.removeEventListener('visibilitychange', this.resumeCanvas);\n    document.removeEventListener('fullscreenchange', this.resumeCanvas);\n    window.removeEventListener('pageshow', this.resumeCanvas);"
  ],
  [
    "  private restored = () => {\n    penStats.restores++;",
    "  private resumeCanvas = () => {\n    if (document.visibilityState === 'hidden') return;\n    this.measure();\n    this.sizeDirty = true;\n    this.shownDirty = true;\n    this.liveBox = null;\n    this.liveClean = false;\n    this.broken = false;\n    this.redrawAll();\n  };\n\n  private restored = () => {\n    penStats.restores++;\n    this.sizeDirty = true;\n    this.shownDirty = true;\n    this.broken = false;"
  ]
];

export function patchNotesCanvas(source) {
  for (const [before, after] of changes) {
    if (source.split(before).length !== 2) {
      throw new Error('Notes canvas integration point changed: ' + before);
    }
    source = source.replace(before, after);
  }
  return source;
}
