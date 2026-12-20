import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('student navigation stays outside routed content and uses a fixed responsive height',()=>{
 const shell=read('components/shell/app-shell.tsx');
 assert.match(shell,/<header className="topbar">[\s\S]*?<\/header>\s*<main className="content-wrap">/);
 const css=read('app/styles/floating-navigation.css');
 assert.match(css,/--topbar-height:92px/);
 assert.match(css,/height:var\(--topbar-height\);\s*min-height:var\(--topbar-height\);\s*max-height:var\(--topbar-height\)/);
 assert.match(css,/\.floating-primary\[data-active=true\]::before/);
 assert.match(css,/prefers-reduced-motion: reduce/);
});
test('route transitions do not key or transform the shared shell or editor',()=>{
 const workspace=read('components/shell/workspace-presentation.tsx');
 assert.match(workspace,/previousPath\.current=pathname/);
 assert.match(workspace,/content\.animate\(\[\{opacity:\.82\},\{opacity:1\}\]/);
 assert.match(workspace,/dataset\.reduceMotion==='true'/);
 assert.doesNotMatch(workspace,/key=\{pathname\}[^\n]*\{children\}/);
 const progress=read('components/shell/navigation-progress.tsx');
 assert.match(progress,/setTimeout\(\(\) => setPending\(true\), 180\)/);
 assert.match(progress,/setTimeout\(\(\) => setPending\(false\), 12000\)/);
});
test('the dock and profile shortcut use prefetched client links',()=>{
 assert.match(read('components/shell/floating-navigation.tsx'),/<Link key=\{item.href\} href=\{item.href\} prefetch/);
 assert.match(read('components/shell/topbar-controls.tsx'),/<Link href="\/settings\/profile" prefetch className="floating-academic-context"/);
 assert.match(read('app/(student)/my-study-files/loading.tsx'),/\.\.\/resources\/loading/);
});
