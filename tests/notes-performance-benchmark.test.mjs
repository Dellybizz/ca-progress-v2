import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundle=await build({stdin:{contents:`
export {Schema} from '@tiptap/pm/model';
export {noteTreeMetrics} from './lib/notes/benchmark';
export {NoteBenchmarkRecorder} from './lib/notes/performance-benchmark';
`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false});
const {Schema,noteTreeMetrics,NoteBenchmarkRecorder}=await import(
 'data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64')
);
test('per-edit counts match serialized document tree bytes without exposing contents',()=>{
 const schema=new Schema({nodes:{doc:{content:'block+'},paragraph:{content:'text*',group:'block'},text:{}}});
 const measure=noteTreeMetrics();
 const first=schema.node('paragraph',{},schema.text('नोट ₹'));
 const before=schema.node('doc',{},[first]);
 const after=schema.node('doc',{},[first,schema.node('paragraph',{},schema.text('secret'))]);
 for(const doc of [before,after])assert.equal(measure(doc).bytes,Buffer.byteLength(JSON.stringify(doc.toJSON())));
 const recorder=new NoteBenchmarkRecorder();
 recorder.edit({...measure(after),deltaBytes:measure(after).bytes-measure(before).bytes});
 assert.equal(recorder.report().events[0].data.edit,1);
 assert.doesNotMatch(JSON.stringify(recorder.report()),/secret|नोट/);
});
test('the report retains the latest events and counts the full session',()=>{
 const recorder=new NoteBenchmarkRecorder();
 for(let i=0;i<2100;i++)recorder.edit({i});
 recorder.time('eraser release',18);
 const report=recorder.report();
 assert.equal(report.eventCounts.edit,2100);
 assert.equal(report.eventsDropped,100);
 assert.equal(report.events[0].data.edit,101);
 assert.equal(report.timings['eraser release'].maxMs,18);
 recorder.reset();
 assert.equal(recorder.report().events.length,0);
});
