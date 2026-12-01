import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {check, validateTaxonomy, validateQuestionTopics, validateSource} from './validate.mjs';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const taxonomy=read('./academic-taxonomy.json');
const definitions=read('./source-types.json');
const attempts=read('./attempts.json');
test('ICAI seed, references and invalid-record rejection', () => {
const snapshot = validateTaxonomy(taxonomy, definitions, attempts);
const chapterCounts = [15,15,24,15,11,14];
chapterCounts.forEach((count,index) => check(taxonomy.nodes.filter(n => n.kind === 'chapter' && n.id.startsWith(taxonomy.schemeId + '.p' + (index + 1) + '.')).length === count,'Chapter count changed'));
check(taxonomy.nodes.filter(n=>n.kind==='unit').length===40,'Unit count changed');
check(snapshot.attemptIds.size===9,'Attempt count changed');
const prefix = taxonomy.schemeId + '.p3.b.c8.blocked-credits';
validateQuestionTopics([prefix],prefix,[prefix+'.cgst-17-5'],snapshot.byId);
validateQuestionTopics([],null,[],snapshot.byId);
const mock = {type:'MTP',attemptId:'2026-05',paperNumber:3,sourceDesignation:'Series III',seriesNumber:3,seriesStatus:'verified'};
validateSource(mock,definitions,snapshot.attemptIds);
validateSource({...mock,sourceDesignation:'Mock Test Paper',seriesNumber:null,seriesStatus:'not-stated'},definitions,snapshot.attemptIds);
const rejects = f => {try{f();}catch{return;}throw new Error('Expected validation failure');};
rejects(()=>validateSource({...mock,attemptId:'2026-13'},definitions,snapshot.attemptIds));
rejects(()=>validateSource({...mock,type:'PYQ'},definitions,snapshot.attemptIds));
rejects(()=>validateSource({...mock,seriesNumber:null},definitions,snapshot.attemptIds));
rejects(()=>validateQuestionTopics([prefix],null,[],snapshot.byId));
rejects(()=>validateTaxonomy({...taxonomy,nodes:[...taxonomy.nodes,taxonomy.nodes[0]]},definitions,attempts));
rejects(()=>validateTaxonomy({...taxonomy,nodes:taxonomy.nodes.map((n,i)=>i===1?{...n,parentId:n.id}:n)},definitions,attempts));

});
