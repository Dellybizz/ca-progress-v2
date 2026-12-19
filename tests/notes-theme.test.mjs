import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveNotesTheme} from '../scripts/notes/notes-theme.ts';

test('Notes inherits the active CA Progress site theme by default',()=>{
 assert.equal(resolveNotesTheme('system','{"theme":"dark"}',false),'dark');
 assert.equal(resolveNotesTheme('system','{"theme":"light"}',true),'light');
 assert.equal(resolveNotesTheme('system','{"theme":"system"}',true),'dark');
 assert.equal(resolveNotesTheme('system','{"theme":"system"}',false),'light');
 assert.equal(resolveNotesTheme(undefined,null,true),'dark');
 assert.equal(resolveNotesTheme('system','invalid',false),'light');
});
test('Explicit Notes theme overrides the site and the OS',()=>{
 for(const site of ['light','dark','system']) {
  assert.equal(resolveNotesTheme('light',JSON.stringify({theme:site}),true),'light');
  assert.equal(resolveNotesTheme('dark',JSON.stringify({theme:site}),false),'dark');
 }
});
test('Editor defaults to inheritance and listens for site and system changes',()=>{
 const patch=readFileSync('scripts/notes/brainotes-product.patch','utf8');
 assert.match(patch,/\+    theme: 'system',/);
 assert.match(patch,/Follow site theme/);
 assert.match(patch,/window.addEventListener\('storage', syncSiteTheme\)/);
 assert.match(patch,/media.addEventListener\('change', applyTheme\)/);
 assert.match(readFileSync('scripts/build-notes-v2.mjs','utf8'),/notes-theme\.ts/);
});
