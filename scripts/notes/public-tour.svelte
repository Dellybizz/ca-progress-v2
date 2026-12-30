<script lang="ts">
  import { onMount } from 'svelte';
  import { Doc, newId, newNotebook } from '$lib/engine/doc';
  import { History } from '$lib/engine/history';
  import { Input } from '$lib/engine/input';
  import { EraserTool } from '$lib/engine/tools/eraser';
  import { HandTool } from '$lib/engine/tools/hand';
  import { PenTool } from '$lib/engine/tools/pen';
  import type { FormatItem, Stroke } from '$lib/engine/types';
  import { CanvasView } from '$lib/engine/view';

  let host: HTMLDivElement;
  let writing = $state(false);
  let erasing = $state(false);
  let error = $state(false);
  let undo = () => {};
  let selectTool = (_erase: boolean) => {};

  // Digits are paths in the real Notes ink engine, in page coordinates.
  const digits: Record<string, number[][]> = {
    '0': [[6, 0, 2, 2, 0, 7, 0, 13, 3, 17, 7, 16, 10, 12, 10, 5, 8, 1, 6, 0]],
    '1': [[0, 4, 4, 1, 5, 0, 5, 17]],
    '2': [[0, 4, 2, 1, 6, 0, 9, 2, 10, 5, 8, 9, 3, 13, 0, 17, 10, 17]],
    '5': [[10, 1, 2, 1, 1, 8, 5, 7, 9, 9, 10, 13, 8, 16, 4, 17, 0, 15]],
    ',': [[5, 15, 4, 18, 2, 21]]
  };

  function ink(text: string, x: number, y: number, color: string): Stroke[] {
    return [...text].flatMap((digit, index) => (digits[digit] ?? []).map(points => {
      const samples = [];
      for (let offset = 0; offset < points.length; offset += 2) {
        samples.push(x + index * 14 + points[offset], y + points[offset + 1], 0.55);
      }
      return { type: 'stroke', id: newId(), pen: 'ballpoint', color, size: 2, pts: new Float32Array(samples) };
    }));
  }

  onMount(() => {
    const scheme = window.matchMedia('(prefers-reduced-motion: reduce)');
    const textColor = '#263454';
    const sampleInk = '#3056aa';
    const notebook = newNotebook('paper', 'Depreciation working', { size: 'a4', style: 'lines', color: 'white', spacing: 21 });
    const page = notebook.pages[0];
    page.w = 480;
    page.h = 340;
    const format: FormatItem = {
      type: 'format', id: newId(), x: 26, y: 18, w: 428, h: 162, scale: 1,
      title: 'Straight-line depreciation', size: 15, columns: [0, 264, 428],
      rules: [30, 60, 94, 128, 162],
      cells: [['Particulars', 'Amount / years'], ['Machine cost (₹)', ''], ['Useful life (years)', ''], ['Annual depreciation (₹)', '']],
    };
    const strokes = [
      ...ink('1,00,000', 306, 84, sampleInk),
      ...ink('5', 306, 118, sampleInk),
      ...ink('20,000', 306, 152, sampleInk),
    ];
    const doc = new Doc(notebook, { [page.id]: [format] });
    const history = new History(doc);
    let view: CanvasView;
    try {
      view = new CanvasView(host, doc, history, { failed: () => { error = true; } });
    } catch {
      error = true;
      return;
    }
    const pen = new PenTool(view, () => ({
      pen: 'ballpoint', color: textColor, size: 2.5, pressure: 0.55, smoothing: 0.45, holdToSnap: false
    }));
    const eraser = new EraserTool(view, () => ({ mode: 'stroke', size: 18, markersOnly: false }));
    const input = new Input(view, {
      pick: () => writing ? erasing ? eraser : pen : null,
      eraser,
      hand: new HandTool(view),
    }, { fingerDraws: () => writing });
    let visible = false;
    let down = false;
    let playTimer = 0;
    let idleTimer = 0;
    let cursor = 0;
    let drawn: Stroke | null = null;
    let point = 6;

    function send(type: string, detail = {}) {
      parent.postMessage({ type, ...detail }, location.origin);
    }

    function restoreFormat() {
      doc.changeItems(page.id, doc.pageAt(0).items.filter(item => item !== format), []);
      if (!doc.pageAt(0).items.includes(format)) doc.addItems(page.id, [format]);
      history.clear();
      cursor = 0;
      point = 6;
      drawn = null;
    }

    function play() {
      if (writing || !visible) return;
      if (scheme.matches) {
        restoreFormat();
        doc.addItems(page.id, strokes);
        return;
      }
      if (cursor === strokes.length) {
        playTimer = window.setTimeout(() => { restoreFormat(); play(); }, 2200);
        return;
      }
      const stroke = strokes[cursor];
      const next = { ...stroke, pts: stroke.pts.slice(0, point) };
      if (drawn) doc.changeItems(page.id, [drawn], []);
      doc.addItems(page.id, [next]);
      drawn = next;
      if (point >= stroke.pts.length) {
        cursor++;
        point = 6;
        drawn = null;
      } else {
        point += 6;
      }
      playTimer = window.setTimeout(play, drawn ? 40 : 85);
    }

    function resumeSample() {
      writing = false;
      erasing = false;
      view.live.style.touchAction = 'pan-y';
      window.clearTimeout(idleTimer);
      window.clearTimeout(playTimer);
      restoreFormat();
      play();
      send('ca-tour-notes-idle');
    }

    function armIdle() {
      window.clearTimeout(idleTimer);
      if (writing && !down) idleTimer = window.setTimeout(resumeSample, 6000);
    }

    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== parent || event.data?.type !== 'ca-tour-notes-mode') return;
      if (!event.data.active) { resumeSample(); return; }
      window.clearTimeout(playTimer);
      writing = true;
      view.live.style.touchAction = 'none';
      armIdle();
    }

    const startStroke = () => { down = true; window.clearTimeout(idleTimer); };
    const finishStroke = () => { down = false; armIdle(); };
    function forwardWheel(event: WheelEvent) {
      event.stopPropagation();
      if (parent === window) return;
      event.preventDefault();
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
      send('ca-tour-notes-wheel', { delta: event.deltaY * units });
    }
    undo = () => { history.undo(); armIdle(); };
    selectTool = erase => { erasing = erase; input.toolChanged(); armIdle(); };

    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      window.clearTimeout(playTimer);
      if (visible && !writing) play();
    });
    const preferenceChange = () => {
      if (writing) return;
      window.clearTimeout(playTimer);
      restoreFormat();
      play();
    };
    observer.observe(host);
    scheme.addEventListener('change', preferenceChange);
    window.addEventListener('message', receive);
    host.addEventListener('wheel', forwardWheel, { capture: true, passive: false });
    view.live.addEventListener('pointerdown', startStroke);
    view.live.addEventListener('pointerup', finishStroke);
    view.live.addEventListener('pointercancel', finishStroke);
    view.live.addEventListener('lostpointercapture', finishStroke);
    view.live.style.touchAction = 'pan-y';
    send('ca-tour-notes-ready');

    return () => {
      window.clearTimeout(playTimer);
      window.clearTimeout(idleTimer);
      observer.disconnect();
      scheme.removeEventListener('change', preferenceChange);
      window.removeEventListener('message', receive);
      host.removeEventListener('wheel', forwardWheel, true);
      view.live.removeEventListener('pointerdown', startStroke);
      view.live.removeEventListener('pointerup', finishStroke);
      view.live.removeEventListener('pointercancel', finishStroke);
      view.live.removeEventListener('lostpointercapture', finishStroke);
      input.destroy();
      view.destroy();
    };
  });
</script>

<svelte:head>
  <title>CA Progress Notes sample</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="sample">
  {#if writing}
    <div class="tools" aria-label="Writing tools">
      <button type="button" aria-pressed={!erasing} onclick={() => selectTool(false)}>Pen</button>
      <button type="button" aria-pressed={erasing} onclick={() => selectTool(true)}>Eraser</button>
      <button type="button" onclick={undo}>Undo</button>
    </div>
  {/if}
  <div class="paper" bind:this={host} aria-label="Depreciation working in the Notes canvas" role="img"></div>
  {#if error}<p role="status">The sample canvas couldn’t start. Open Notes to use the full workspace.</p>{/if}
</main>

<style>
  .sample { block-size: 100dvh; display: flex; flex-direction: column; overflow: hidden; background: var(--bg-deep); }
  .tools { display: flex; gap: 0.5rem; padding: 0.5rem; background: var(--bg-elevated); color: var(--text-primary); }
  .tools button { font: inherit; min-block-size: 2.5rem; padding-inline: 0.65rem; }
  .tools button[aria-pressed='true'] { color: var(--accent); font-weight: 700; }
  .paper { position: relative; flex: 1; min-block-size: 0; }
</style>
