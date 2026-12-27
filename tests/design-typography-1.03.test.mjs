import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';

const read=path=>readFileSync(path,'utf8');
const registry='app/styles/tokens.css';

function sourceFiles(directory){
 return readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
  const path=join(directory,entry.name);
  return entry.isDirectory()?sourceFiles(path):/\.(css|tsx?)$/.test(path)?[path]:[];
 });
}

test('Inter uses one local variable face with its registered binary and license',()=>{
 const catalog=JSON.parse(read('config/assets/catalog.json'));
 const entry=catalog.entries['font.filesInter'];
 assert.equal(entry.source,'fonts/inter-latin.woff2');
 assert.ok(existsSync(join('public',entry.source)));
 assert.match(read('public/fonts/inter-OFL.txt'),/The Inter Project Authors[\s\S]+SIL Open Font License/);
 for(const path of ['app/styles/framework.css','public/design/tokens.css']){
  const css=read(path);
  assert.match(css,/@font-face\s*\{[^}]*\/fonts\/inter-latin\.woff2[^}]*font-weight:\s*400 700;[^}]*font-display:\s*swap;/);
  assert.ok(css.includes(`url("${entry.url}")`));
 }
 for(const path of [...sourceFiles('app'),...sourceFiles('components')]){
  if(path.replaceAll('\\','/')==='app/styles/framework.css')continue;
  assert.doesNotMatch(read(path),/@font-face\s*\{[^}]*\binter\b|font-family\s*:\s*["']?(?:CA Progress )?Inter\b|My Files Inter|fonts\/inter-latin\.woff2/i,path);
 }
});

test('the app inherits its typography and text roles use semantic tokens',()=>{
 const css=read(registry);
 assert.match(css,/body\s*\{[^}]*font-family: var\(--font-sans\);[^}]*font-size: var\(--font-size-body\);[^}]*line-height: var\(--line-height-body\);/);
 for(const role of ['caption','label','body','title','heading','display']){
  assert.match(css,new RegExp(`\\.text-${role}\\s*\\{[^}]*font-size: var\\(--font-size-${role}\\)`));
 }
 assert.match(read('app/styles/notes-editor.css'),/font-family:var\(--font-document\)/);
});
