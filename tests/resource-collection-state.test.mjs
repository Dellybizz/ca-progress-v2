import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { academicResourceGroup, resourceGroups } from '../lib/resources/material-rows.ts';
import { resourceBrowseDefaults, restoreResourceBrowse, swapResourceOrder, hasResourceQuery, resourceSessionKey } from '../lib/resources/collection-state.ts';

test('session state restores filters, layout, page, list and scroll; deep links take precedence', () => {
 const initial = resourceBrowseDefaults('intermediate');
 const state = {...initial, filters:{...initial.filters,subject:'Accounts'}, query:'PYQ', layout:'list', page:3, saved:['a','b'], tab:'study', scroll:430, sidebarDesktop:false,sidebarMobile:true};
 assert.deepEqual(restoreResourceBrowse(state,initial,false),state);
 const link = resourceBrowseDefaults('intermediate',{level:'all',subject:'Audit',page:'2'});
 assert.equal(link.filters.level,'intermediate');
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


test('academic scope remains valid for old all-level links and Roman group labels', () => {
 const initial=resourceBrowseDefaults('final',{level:'all',group:'Group II'});
 assert.equal(initial.filters.level,'final');
 assert.equal(initial.filters.group,'Group 2');
 assert.equal(resourceBrowseDefaults('foundation',{group:'Group I'}).filters.group,'');
 assert.equal(restoreResourceBrowse({...initial,filters:{...initial.filters,level:''}},initial,false).filters.level,'final');
});

test('resources expose both groups regardless of available materials and correct known intermediate paper labels', () => {
 assert.deepEqual(resourceGroups('intermediate'),['Group 1','Group 2']);
 assert.deepEqual(resourceGroups('final'),['Group 1','Group 2']);
 assert.deepEqual(resourceGroups('foundation'),[]);
 assert.equal(academicResourceGroup({level:'intermediate',subject:'Auditing and Ethics',group:'Group I'}),'Group 2');
 assert.equal(academicResourceGroup({level:'intermediate',subject:'Advanced Accounting',group:'Group II'}),'Group 1');
 assert.equal(academicResourceGroup({level:'final',subject:'Other',group:'Group II'}),'Group 2');
});
