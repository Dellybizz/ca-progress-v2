import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resourceBrowseDefaults, restoreResourceBrowse, swapResourceOrder, hasResourceQuery, resourceSessionKey } from '../lib/resources/collection-state.ts';

test('session state restores filters, layout, page, list and scroll; deep links take precedence', () => {
 const initial = resourceBrowseDefaults('intermediate');
 const state = {...initial, filters:{...initial.filters,subject:'Accounts'}, query:'PYQ', layout:'list', page:3, saved:['a','b'], tab:'study', scroll:430, sidebarDesktop:false,sidebarMobile:true};
 assert.deepEqual(restoreResourceBrowse(state,initial,false),state);
 const link = resourceBrowseDefaults('intermediate',{level:'all',subject:'Audit',page:'2'});
 assert.equal(link.filters.level,'');
 assert.equal(link.page,2);
 const restored = restoreResourceBrowse(state,link,true);
 assert.equal(restored.filters.subject,'Audit');
 assert.equal(restored.scroll,0);
 assert.equal(restored.layout,'list');
 assert.equal(hasResourceQuery({tab:'icai'}),false);
 assert.notEqual(resourceSessionKey('account-a'),resourceSessionKey('account-b'));
});
test('invalid reorder does not mutate and nonadjacent swap matches shared sortable strategy', () => {
 const ids=['a','b','c'];
 assert.deepEqual(swapResourceOrder(ids,'a','c'),['c','b','a']);
 assert.equal(swapResourceOrder(ids,'a','x'),ids);
 assert.deepEqual(ids,['a','b','c']);
});
test('new default preserves special destinations and uses the existing preview component', () => {
 const page=readFileSync('app/(student)/resources/page.tsx','utf8');
 assert.match(page,/studyFilesDestination/);
 assert.match(page,/view==='weightage'/);
 assert.match(page,/view==='classic'/);
 assert.match(page,/<ResourcesPreview/);
 assert.match(page,/route="\/resources"/);
});
