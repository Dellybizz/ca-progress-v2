// Keep embedded pointer coordinates in the canvas's local CSS-pixel space.
const inputChanges = [
  [
    "  private raw: boolean;",
    "  private raw: boolean;\n  // Raw/coalesced/predicted coordinates and delegated ink may use different\n  // coordinate spaces in Chromium's embedded, scaled documents.\n  private readonly embedded = window.top !== window.self;"
  ],
  [
    "    this.raw = 'onpointerrawupdate' in window;",
    "    this.raw = !this.embedded && 'onpointerrawupdate' in window;"
  ],
  [
    "    if (hooks.inkTrail?.()) askTrail(el);",
    "    if (!this.embedded && hooks.inkTrail?.()) askTrail(el);"
  ],
  [
    "  private ondown = (e: PointerEvent) => {\n    const kind",
    "  private ondown = (e: PointerEvent) => {\n    if (this.embedded) this.view.refreshInputBounds();\n    const kind"
  ],
  [
    "    if (kind === 'pen' && this.hooks.inkTrail?.()) askTrail(this.view.live);",
    "    if (!this.embedded && kind === 'pen' && this.hooks.inkTrail?.()) askTrail(this.view.live);"
  ],
  [
    "    const list = e.getCoalescedEvents?.();",
    "    const list = this.embedded ? undefined : e.getCoalescedEvents?.();"
  ],
  [
    "    if (e.pointerType !== 'pen' || !tool.trail || !this.hooks.inkTrail?.()) return;",
    "    if (this.embedded || e.pointerType !== 'pen' || !tool.trail || !this.hooks.inkTrail?.()) return;"
  ],
  [
    "  private onmove = (e: PointerEvent) => {\n    if",
    "  private onmove = (e: PointerEvent) => {\n    if (this.embedded) this.view.refreshInputBounds();\n    if"
  ],
  [
    "      if (active.tool.predict && !this.trailing) {",
    "      if (!this.embedded && active.tool.predict && !this.trailing) {"
  ],
  [
    "  private finish(e: PointerEvent, cancel: boolean) {\n    if",
    "  private finish(e: PointerEvent, cancel: boolean) {\n    if (this.embedded) this.view.refreshInputBounds();\n    if"
  ],
  [
    "  private onwheel = (e: WheelEvent) => {\n    e.preventDefault();",
    "  private onwheel = (e: WheelEvent) => {\n    if (this.embedded) this.view.refreshInputBounds();\n    e.preventDefault();"
  ]
];
const viewChanges = [
  [
    "  private measure = () => {",
    "  // Refresh viewport geometry once per dispatched embedded input event, not per\n  // high-frequency raw sample. Apply pending size changes before hit testing.\n  refreshInputBounds() {\n    this.measure();\n    if (this.sizeDirty && this.width > 0 && this.height > 0) this.applySize();\n  }\n\n  private measure = () => {"
  ]
];
function apply(source, changes) {
 for (const [before, after] of changes) {
  if (source.split(before).length !== 2) throw new Error('Notes pointer integration point changed: '+before);
  source = source.replace(before, after);
 }
 return source;
}
export const patchNotesPointerInput = source => apply(source,inputChanges);
export const patchNotesPointerView = source => apply(source,viewChanges);
