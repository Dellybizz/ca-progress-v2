import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cp,copyFile,mkdir,mkdtemp,readFile,rename,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {patchPdfPointerBundle} from './pdf-pointer-compat.mjs';

const version='3.6.0';
const integrity='sha512-tdbEsqU8m8/MGutXXhPvWIAj63Ws7Y89xlOeZMY1V5aJvuKyTUvrEIsUn5FiE45gUmHr952pIs+gK8VNw60/Eg==';
const build=version+'-cp-pointer1';
const releaseIntegrity=integrity+'\n'+build;
const pointerChunk='chunks/wasm-url-asset-Dc0HnHB_.js';
const destination=resolve('public/viewers/pdf',build);
const ready=join(destination,'.release-integrity');
const required=['embedpdf.js','embedpdf.wasm','embedpdf-worker.js','encoder-worker.js','LICENSE',pointerChunk];
const installed=await readFile(ready,'utf8').catch(()=>null);
if(installed===releaseIntegrity&&(await Promise.all(required.map(name=>stat(join(destination,name)).then(s=>s.isFile()).catch(()=>false)))).every(Boolean)){
  console.log('EmbedPDF viewer '+version+' already prepared');
} else {
  const temp=await mkdtemp(join(tmpdir(),'ca-embedpdf-'));
  const staging=destination+'.staging';
  try {
    const args=['pack','@embedpdf/viewer@'+version,'--ignore-scripts','--json'];
    const output=process.env.npm_execpath
      ?execFileSync(process.execPath,[process.env.npm_execpath,...args],{cwd:temp,encoding:'utf8'})
      :execFileSync('npm',args,{cwd:temp,encoding:'utf8'});
    const [packed]=JSON.parse(output);
    const archive=join(temp,packed.filename);
    const actual='sha512-'+createHash('sha512').update(await readFile(archive)).digest('base64');
    if(actual!==integrity)throw Error('EmbedPDF release failed integrity verification');
    execFileSync('tar',['-xzf',archive,'-C',temp]);
    const pkg=join(temp,'package');
    const manifest=JSON.parse(await readFile(join(pkg,'package.json'),'utf8'));
    if(manifest.name!=='@embedpdf/viewer'||manifest.version!==version||manifest.license!=='Apache-2.0')throw Error('Unexpected EmbedPDF release');
    await mkdir(join(destination,'..'),{recursive:true});
    await rm(staging,{recursive:true,force:true});
    await cp(join(pkg,'dist'),staging,{recursive:true});
    const pointerBundle=join(staging,pointerChunk);
    await writeFile(pointerBundle,patchPdfPointerBundle(await readFile(pointerBundle,'utf8')));
    await copyFile(join(pkg,'LICENSE'),join(staging,'LICENSE'));
    await copyFile(join(pkg,'README.md'),join(staging,'README.md'));
    await writeFile(join(staging,'.release-integrity'),releaseIntegrity);
    await rm(destination,{recursive:true,force:true});
    await rename(staging,destination);
    console.log('Prepared pointer-corrected EmbedPDF viewer '+version+' with licence');
  } finally {
    await rm(staging,{recursive:true,force:true});
    await rm(temp,{recursive:true,force:true});
  }
}
