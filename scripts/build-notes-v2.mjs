import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { installNotesComponentFoundation } from './notes/component-foundation.mjs';
import { patchNotesCanvas } from './notes/notes-canvas-compat.mjs';
import { patchNotesPointerInput, patchNotesPointerView } from './notes/notes-pointer-compat.mjs';

const upstream = 'https://github.com/swimmingbrain/brainotes.git';
const revision = '6682d3279ca95a802400148470a97bd0cdb54eb3';
const base = '/notes-2/app';
const destination = resolve('public/notes-2/app');
const source = mkdtempSync(join(tmpdir(), 'ca-brainotes-'));
const run = (command,args) => execFileSync(command,args,{cwd:source,stdio:'inherit'});
function edit(file,from,to) {
 const path = join(source,file), value = readFileSync(path,'utf8');
 if (!value.includes(from)) throw new Error(`Upstream integration point changed: ${file}`);
 writeFileSync(path,value.replaceAll(from,to));
}
try {
 run('git',['init','--quiet']);
 run('git',['fetch','--depth=1',upstream,revision]);
 run('git',['checkout','--quiet','--detach','FETCH_HEAD']);
 run('git',['apply',resolve('scripts/notes/brainotes-paint-eraser.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-register.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-paper-brand.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-ca-formats.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-format-studio.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-mobile.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-structured-formats.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-format-usability.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-ruled-width.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-product.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-format-editing.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-format-calculations.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-brand-cleanup.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-format-workflow.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-jspreadsheet.patch')]);
 run('git',['apply',resolve('scripts/notes/brainotes-native-diagram.patch')]);
 installNotesComponentFoundation(source);
 // The homepage embeds the exact same built editor with an isolated demo namespace.
 // Never open the student's notebook database or cloud backup API in that mode.
 const demoMode = "(typeof window !== 'undefined' && (window.name === 'ca-public-notes-demo' || new URLSearchParams(window.location.search).get('publicDemo') === '1'))";
 for (const [file, key] of [
  ['src/lib/storage/db.ts','brainotes'],
  ['src/lib/editor/library.ts','brainotes-last'],
  ['src/lib/stores/preferences.ts','brainotes-preferences'],
  ['src/lib/stores/app.ts','brainotes-layout'],
  ['src/lib/storage/rescue.ts','brainotes-rescue-'],
  ['src/lib/editor/format-library.ts','ca-progress-accounting-formats-v1'],
  ['src/lib/ui/dialogs/FormatStudio.svelte','ca-progress-format-studio-v1'],
 ]) edit(file, "'" + key + "'", demoMode + " ? 'ca-public-demo-v2-" + key + "' : '" + key + "'");
 edit('src/lib/editor/library.ts', "void navigator.storage?.persist?.().catch(() => {});", "if (!" + demoMode + ") void navigator.storage?.persist?.().catch(() => {});");
 edit('src/lib/ui/TopBar.svelte', "{ label: 'Cloud backups', action: () => dialog.set({ kind: 'cloud-backups' }) },", "...(" + demoMode + " ? [] : [{ label: 'Cloud backups', action: () => dialog.set({ kind: 'cloud-backups' }) }]),");
 edit('src/lib/ui/dialogs/CloudBackups.svelte', "if (busy) return;", "if (busy || " + demoMode + ") return;");
 edit('src/routes/+page.svelte', 'const removeBridge = installBridge();', 'const removeBridge = ' + demoMode + ' ? () => {} : installBridge();');
 edit('src/routes/+layout.svelte', "if (!browser || dev || !('serviceWorker' in navigator)) return;", "if (!browser || dev || " + demoMode + " || !('serviceWorker' in navigator)) return;");

 // Seed one normal, editable notebook in the isolated demo library on first launch.
 cpSync(resolve('scripts/notes/public-notebook-demo.ts.template'), join(source, 'src/lib/editor/public-notebook-demo.ts'));
 edit('src/lib/editor/library.ts', "import { preferences } from '$lib/stores/preferences';", "import { preferences } from '$lib/stores/preferences';\nimport { publicNotebookDemo, playPublicNotebookDemo } from './public-notebook-demo';");
 edit('src/lib/editor/library.ts', "const notebook = await create('paper', 'My notes');", "const sample = " + demoMode + " ? publicNotebookDemo() : null;\n        const notebook = sample ? sample.notebook : await create('paper', 'My notes');\n        if (sample) { await store(notebook, sample.items); library.update(list => [summary(notebook), ...list]); }");
 edit('src/lib/editor/library.ts', "remember(notebook.id);\n}", "remember(notebook.id);\n  return doc;\n}");
 edit('src/lib/editor/library.ts', "start(notebook, true);\n        activeTool.set('pen');", "const opened = start(notebook, true);\n        if (sample) playPublicNotebookDemo(opened, sample.items[notebook.pages[0].id], () => session?.doc === opened);\n        activeTool.set('pen');");

 const tourRoute = join(source, 'src/routes/tour');
 mkdirSync(tourRoute);
 cpSync(resolve('scripts/notes/public-tour.svelte'), join(tourRoute, '+page.svelte'));

 const canvasView = join(source,'src/lib/engine/view.ts');
 writeFileSync(canvasView,patchNotesPointerView(patchNotesCanvas(readFileSync(canvasView,'utf8'))));
 const canvasInput = join(source,'src/lib/engine/input.ts');
 writeFileSync(canvasInput,patchNotesPointerInput(readFileSync(canvasInput,'utf8')));
 cpSync(resolve('scripts/notes/notes-theme.ts'),join(source,'src/lib/stores/ca-theme.ts'));
 const horizontal = readFileSync(resolve('public/brand/horizontal.svg'), 'utf8');
 const dark = readFileSync(resolve('public/brand/dark-mode.svg'), 'utf8');
 function wordmarkPaths(svg) {
  const paths = [...svg.matchAll(/<path\s+([^>]+)>/g)].map(([, attributes]) => ({
   fill: attributes.match(/\bfill="(#[a-f\d]+)"/i)?.[1],
   path: attributes.match(/\bd="([^"]+)"/)?.[1]
  }));
  const polygon = /^(?:M-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?(?:\s+-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?)*Z)+$/;
  if (!svg.includes('viewBox="0 0 1328 224"') || !paths.length || paths.some(({fill,path}) => !fill || !polygon.test(path))) {
   throw new Error('CA Progress wordmark requires a 1328 by 224 SVG with filled polygons');
  }
  return paths;
 }
 writeFileSync(join(source,'src/lib/editor/brand-assets.ts'),
  `export const lightBrand = ${JSON.stringify(wordmarkPaths(horizontal))};\nexport const darkBrand = ${JSON.stringify(wordmarkPaths(dark))};\n`);
 writeFileSync(join(source,'static/ca-progress-wordmark.svg'),dark);
 writeFileSync(join(source,'static/ca-progress-wordmark-light.svg'),horizontal);
 edit('svelte.config.js',"base: ''",`base: '${base}', relative: false`);
 writeFileSync(join(source,'src/routes/+layout.ts'),
  readFileSync(join(source,'src/routes/+layout.ts'),'utf8')+"\nexport const trailingSlash = 'always';\n");
 edit('src/routes/+layout.svelte',"navigator.serviceWorker.register('/service-worker.js')",
  `navigator.serviceWorker.register('${base}/service-worker.js', { scope: '${base}/' })`);
 edit('src/service-worker.ts', "const APP_PREFIX = 'brainotes-app-';", "const APP_PREFIX = 'caprogress-notes2-app-';");
 edit('src/service-worker.ts', "'brainotes-v1'", "'caprogress-notes2-v1'");
 edit('src/service-worker.ts', "'brainotes-fonts-v1'", "'caprogress-notes2-fonts-v1'");
 edit('src/service-worker.ts', "names.filter((n) => !keep.includes(n))", "names.filter((n) => n.startsWith(APP_PREFIX) && !keep.includes(n))");
 edit('src/service-worker.ts', "if (url.origin !== sw.location.origin) return;", `if (url.origin !== sw.location.origin || !url.pathname.startsWith('${base}/')) return;`);
 edit('src/service-worker.ts', "url.pathname.startsWith('/_app/immutable/')", `url.pathname.startsWith('${base}/_app/immutable/')`);
 edit('src/service-worker.ts', "app?.match('/')", `app?.match('${base}/')`);
 edit('src/service-worker.ts', "files.filter((f) =>", `files.filter((file) => { const f = file.slice('${base}'.length); return`);
 edit('src/service-worker.ts', "test(f)))", "test(f)); })");
 // Keep the editor shell fresh across releases; never cache HTML as a hashed script.
 edit('src/service-worker.ts', 'const response = await fetch(request);\n  if (response.ok) await put(APP_CACHE, request, response.clone());',
  `const response = await fetch(request, { cache: 'no-cache' });
  if (response.ok && !response.headers.get('content-type')?.includes('text/html')) await put(APP_CACHE, request, response.clone());`);
 edit('src/service-worker.ts', 'const response = await fetch(request);\n    if (response.status === 200) await put(CACHE_NAME, request, response.clone());',
  `const response = await fetch(request, request.mode === 'navigate' ? { cache: 'no-store' } : undefined);
    if (response.status === 200) await put(CACHE_NAME, request, response.clone());`);
 edit('src/service-worker.ts', 'older[older.length - 1]', '...older.slice(-3)');
 // Install a recovery control before the SvelteKit bootstrap runs.
 // Do not reload automatically or erase locally stored notebooks.
 edit('src/app.html', '</head>', `
    <script>
      (() => {
        // Keep the original top-level launch path available for canvas recovery.
        // Only embedded editors communicate with the parent workspace.
        if (window.top !== window.self) {
          window.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !event.defaultPrevented) window.parent.postMessage({type:'ca-workspace-exit-fullscreen'}, location.origin);
          });
          document.addEventListener('click', event => {
            const link = event.target instanceof Element && event.target.closest('a[href]');
            if (!link || link.target === '_blank' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            const url = new URL(link.href, location.href);
            if (url.origin === location.origin && !url.pathname.startsWith('/notes-2/app/')) {
              event.preventDefault();
              window.top.location.assign(url.href);
            }
          }, true);
        }
        function offerRecovery(value) {
          const detail = String(value?.message || value || '');
          if (!/failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload css/i.test(detail)) return;
          if (document.getElementById('ca-notes-recover')) return;
          const show = () => {
            if (document.getElementById('ca-notes-recover')) return;
            const panel = document.createElement('div');
            panel.id = 'ca-notes-recover';
            panel.setAttribute('role', 'alert');
            panel.style.cssText = 'position:fixed;bottom:16px;left:16px;right:16px;z-index:2147483647;padding:16px;background:#fff;color:#172b23;border:1px solid #b5c9be;border-radius:8px;font:14px system-ui;box-shadow:0 4px 24px #0003';
            panel.textContent = 'The editor may have been updated. Save any open work before reloading. Stored notebooks will not be deleted.';
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = 'Reload editor';
            button.style.cssText = 'margin-left:12px;padding:8px 14px;cursor:pointer';
            button.onclick = () => location.reload();
            panel.append(button);
            document.body.append(panel);
          };
          if (document.body) show(); else document.addEventListener('DOMContentLoaded', show, { once: true });
        }
        addEventListener('vite:preloadError', event => offerRecovery(event.payload));
        addEventListener('unhandledrejection', event => offerRecovery(event.reason));
        addEventListener('error', event => offerRecovery(event.error || event.message));
        addEventListener('ca-notes-chunk-error', event => offerRecovery(event.detail));
      })();
    </script>
  </head>`);
 edit('src/hooks.client.ts', 'const el = document.createElement(\'div\');',
  `window.dispatchEvent(new CustomEvent('ca-notes-chunk-error', { detail: err }));
  const el = document.createElement('div');`);
 edit('static/manifest.json', '"start_url": "/"', `"start_url": "${base}/",\n  "scope": "${base}/"`);
 edit('static/manifest.json', '"src": "/favicon.svg"', `"src": "${base}/favicon.svg"`);
 for (const file of ['imprint/+page.svelte','privacy/+page.svelte','terms/+page.svelte','+error.svelte']) {
  edit('src/routes/'+file,'href="/"',`href="${base}/"`);
 }
 for (const file of readdirSync(join(source,'src/routes')).filter(file=>['privacy','imprint','terms'].includes(file))){
  edit(`src/routes/${file}/+page.svelte`,`https://notes.swimmingbrain.dev/${file}`,`https://caprogress.in${base}/${file}/`);
 }
 edit('src/lib/pdf/pdf.ts', '`pdfjs/${dir}/`', '`/notes-2/app/pdfjs/${dir}/`');
 edit('src/app.html','https://notes.swimmingbrain.dev/',`https://caprogress.in${base}/`);
 edit('src/app.html', 'og-image.png', 'ca-progress-wordmark-light.svg');
 edit('static/manifest.json', '"braiNOTES"', '"CA Progress Notes"');
 edit('static/manifest.json', '"author": "Braian Plaku"', '"author": "CA Progress"');
 cpSync(resolve('public/brand/symbol.svg'),join(source,'static/favicon.svg'));
 const darkSymbol = dark.replace('0 0 1328 224','0 0 512 224')
  .replace(/(<path[^>]+>)(<path[^>]+>)(<path[^>]+>)/, '$1$2');
 writeFileSync(join(source,'static/ca-progress-symbol-dark.svg'),darkSymbol);
 cpSync(join(source,'LICENSE'),join(source,'static/LICENSE.txt'));
 for (const name of ['brainotes-logo-readme.svg','og-image.png']) rmSync(join(source,'static',name),{force:true});
 for (const name of ['imprint','privacy','terms']) {
  const message = name === 'privacy'
    ? 'Notebook editing is stored on this device. Saving a cloud backup sends a private notebook archive to your CA Progress account. Restoring a backup creates a new notebook on this device.'
    : 'CA Progress offers this notebook editor using open-source components.';
  writeFileSync(join(source,'src/routes',name,'+page.svelte'),
   `<svelte:head><title>CA Progress Notes</title></svelte:head>
   <main style="padding:24px;max-width:720px;margin:auto;">
    <h1>CA Progress Notes</h1><p>${message}</p>
    <p><a href="https://caprogress.in/privacy">CA Progress privacy and contact information</a></p>
    <p><a href="${base}/LICENSE.txt">Upstream MIT license and copyright</a></p>
    <p><a href="${base}/SPREADSHEET-LICENSES.txt">Spreadsheet licenses and copyrights</a></p>
    <p><a href="${base}/">Back to Notes</a></p>
   </main>`);
 }
 run('npx',['--yes','pnpm@10.34.1','install','--frozen-lockfile']);
 const gridNotices = ['jspreadsheet-ce','jsuites'].map((name) =>
  name + '\n' + readFileSync(join(source,'node_modules',name,'LICENSE'),'utf8').trim()
 );
 writeFileSync(join(source,'static','SPREADSHEET-LICENSES.txt'),gridNotices.join('\n\n')+'\n');
 const requireSource = createRequire(join(source,'package.json'));
 const ts = requireSource('typescript');
 const catalogueSource = join(source,'catalogue-source');
 mkdirSync(catalogueSource);
 writeFileSync(join(catalogueSource,'package.json'),'{"type":"commonjs"}');
 for (const name of ['ca-formats','catalogue-layouts','accounting-templates','financial-formats','chart-model','accounting-semantics']) {
  const content = readFileSync(resolve('lib/notes',name+'.ts'),'utf8');
  const result = ts.transpileModule(content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  writeFileSync(join(catalogueSource,name+'.js'),result.outputText);
 }
 const { CA_FORMATS, financialColumns, formatRows } = requireSource(join(catalogueSource,'ca-formats.js'));
 const catalogue = CA_FORMATS.filter((format) => format.category !== 'Charts & trees').map((format) => ({
  id:format.id,name:format.name,category:format.category,
  variants:Object.fromEntries(format.variants.map((variant) => {
   const periods = variant === 'Comparative' ? ['Current year','Previous year'] : ['Amount'];
   const cols = financialColumns(format,{variant,periods,currency:''});
   const label = cols.findIndex((column) => column.id === 'left-label' || column.id === 'particulars');
   const left = label >= 0 ? label : cols.findIndex((column) => /particulars|account|asset|area|procedure|assertion|ratio/i.test(column.label));
   const right = cols.findIndex((column) => column.id === 'right-label');
   const rows = formatRows(format,variant).map((row) => {
    const cells = cols.map(() => '');
    const [first,second = ''] = right >= 0 ? row.split('|').map((part) => part.trim()) : [row];
    cells[Math.max(0,left)] = first;
    if (right >= 0) cells[right] = second;
    return cells;
   });
   return [variant,{
    columns:cols.map((column) => column.label),
    weights:cols.map((column,index) => index === Math.max(0,left) || index === right ? 2.8 : column.kind === 'text' ? 1.1 : 1),
    rows
   }];
  }))
 }));
 writeFileSync(join(source,'src/lib/editor/accounting-catalogue.ts'),
  `import type { AccountingFormat } from './accounting-format';\nexport const formats: AccountingFormat[] = ${JSON.stringify(catalogue)};\n`);
 execFileSync('npx',['--yes','esbuild@0.25.12','scripts/notes/page-diagram.tsx','--bundle','--format=esm','--jsx=automatic','--minify','--outfile='+join(source,'src/lib/editor/page-diagram.js')],{stdio:'inherit'});
 const diagramStyles = ['notes-manipulation','notes-register','notes-workspace','notes-editor','notes-layout-repair'].map(name => readFileSync(resolve('app/styles',name+'.css'),'utf8')).join('\n').replace(/^@import[^;]+;/gm,'');
 writeFileSync(join(source,'src/lib/editor/page-diagram.css'),`@scope (.diagram-on-paper) {
 ${diagramStyles}
 :scope {--color-text:var(--text-primary,#242528);--color-text-muted:var(--text-secondary,#676b73);--color-surface:var(--bg-elevated,#fff);--color-bg-subtle:var(--bg-deep,#f5f5f5);--color-border:var(--border,#b7bac2);--color-brand:var(--accent,#7868dd)}
 .native-diagram-studio {display:block;height:auto;min-height:0;overflow:visible;border:0;border-radius:0;background:transparent;color:var(--color-text);font:14px system-ui}
 .native-diagram-studio .note-document,.native-diagram-studio .note-document .tiptap {width:100%;min-height:0;margin:0;padding:0;background:transparent}
 .native-diagram-studio .note-diagram {margin:0;max-width:100%;background:transparent;border:0;box-shadow:none}
 .native-diagram-studio .note-diagram-graphic.is-direct-graph {height:auto;max-height:none;overflow:visible}
 .native-diagram-controls {position:absolute;bottom:100%;left:0;right:0;display:flex;align-items:center;flex-wrap:wrap;gap:4px;background:var(--bg-deep);padding:3px 5px}
 .native-diagram-controls button,.native-diagram-controls select {font:inherit}
 .native-diagram-studio .ui-overlay {position:fixed;inset:0;display:grid;place-items:center;background:#0008;z-index:200}
 .native-diagram-studio .ui-dialog {background:var(--bg-deep);max-width:95vw;max-height:90vh;overflow:auto;padding:12px}
 }
 ${diagramStyles.match(/[^{}]*\\.note-graph-menu[^{}]*\\{[^{}]*\\}/g)?.filter(rule=>!rule.includes('@')).join('\\n') ?? ''}
 `);
 writeFileSync(join(source,'src/lib/editor/page-diagram.d.ts'), 'export function mountPageDiagram(host: HTMLElement, options: {attrs?: import("./legacy-diagram").LegacyDiagram; save: (attrs: import("./legacy-diagram").LegacyDiagram, svg: string) => void; cancel: () => void}): () => void;\n');
 run('npx',['--yes','pnpm@10.34.1','check']);
 run('npx',['--yes','pnpm@10.34.1','test']);
 run('npx',['--yes','pnpm@10.34.1','build']);
 rmSync(destination,{recursive:true,force:true});
 mkdirSync(destination,{recursive:true});
 cpSync(join(source,'build'),destination,{recursive:true});
 cpSync(join(source,'LICENSE'),join(destination,'LICENSE.txt'));
 cpSync(join(source,'THIRD_PARTY_LICENSES'),join(destination,'THIRD_PARTY_LICENSES'),{recursive:true});
 writeFileSync(join(destination,'upstream.json'),JSON.stringify({upstream,revision}));
} finally {
 rmSync(source,{recursive:true,force:true});
}
