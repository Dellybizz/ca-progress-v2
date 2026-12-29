import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('student navigation stays outside routed content and uses a fixed responsive height',()=>{
 const shell=read('components/shell/app-shell.tsx');
 assert.match(shell,/<header className="topbar">[\s\S]*?<\/header>\s*<main\b[^>]*className="content-wrap"[^>]*>/);
 const css=read('app/styles/floating-navigation.css');
 assert.match(read('app/styles/tokens.css'),/--topbar-height:\s*(?:92px|var\(--size-92\))/);
 assert.match(css,/height:var\(--topbar-height\);\s*min-height:var\(--topbar-height\);\s*max-height:var\(--topbar-height\)/);
 assert.match(css,/\.floating-primary\[data-active=true\]::before/);
 assert.match(css,/prefers-reduced-motion: reduce/);
});
test('route transitions do not key or transform the shared shell or editor',()=>{
 const workspace=read('components/shell/workspace-presentation.tsx');
 const runtime=read('components/shell/navigation-progress.tsx');
 const css=read('app/styles/navigation-progress.css');
 assert.doesNotMatch(workspace,/\.animate\(/);
 assert.match(read('app/layout.tsx'),/<PageTransitionRuntime\/>/);
 assert.match(runtime,/previous\.current=\{key,eligible\}/);
 assert.match(runtime,/prefersImmediatePage\(document,window\)/);
 assert.match(runtime,/playPageTransition\(document,window,content\)/);
 assert.doesNotMatch(runtime,/addEventListener\("click"|setPending/);
 assert.match(css,/pointer-events:none/);
 assert.doesNotMatch(css,/infinite|transform:/);
});
test('the dock and profile shortcut use prefetched client links',()=>{
 assert.match(read('components/shell/floating-navigation.tsx'),/<Link key=\{item.href\} href=\{item.href\} prefetch/);
 assert.match(read('components/shell/topbar-controls.tsx'),/<Link href="\/settings\/profile" prefetch className="floating-academic-context"/);
 assert.match(read('app/(student)/my-study-files/loading.tsx'),/\.\.\/resources\/loading/);
});

test("calm collection navigation shares one route policy for the workspace, dock and static placeholders",()=>{
 const policy=read("lib/shell/page-motion-eligibility.ts");
 const dock=read("components/shell/floating-navigation.tsx");
 assert.match(policy,/!usesImmediateNavigation\(pathname\)/);
 assert.match(policy,/usesImmediateNavigation\(previous.path\) \|\| usesImmediateNavigation\(path\)/);
 assert.match(policy,/slide:next.slide&&!instant/);
 assert.match(dock,/nextDockPresentation\(indicator,dockIndex,visualPath\)/);
 assert.match(dock,/data-instant=\{indicator.instant\}/);
 assert.match(read("app/styles/floating-navigation.css"),/\.floating-primary\[data-instant=true\]::before\s*\{transition:none;/);
 for(const path of ["progress","planner","resources-preview"]) assert.match(read("app/(student)/"+path+"/loading.tsx"),/<LoadingRegion staticMotion/);
 assert.match(read("components/ui/skeleton.tsx"),/data-static-loading=\{staticMotion\|\|undefined\}/);
});

test("Next suppresses CSS smooth scrolling during route changes and history restoration",()=>{assert.match(read("app/layout.tsx"),/<html[^>]*data-scroll-behavior="smooth"/);});
