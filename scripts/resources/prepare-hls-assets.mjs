import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFile,mkdir,mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
const version='1.6.13';
const expectedIntegrity='sha512-hNEzjZNHf5bFrUNvdS4/1RjIanuJ6szpWNfTaX5I6WfGynWXGT7K/YQLYtemSvFExzeMdgdE4SsyVLJbd5PcZA==';
const destination=resolve('public/viewers/hls',version);
export async function prepareHlsAssets(){
 if((await Promise.all(['hls.mjs','hls.worker.js','LICENSE'].map(name=>stat(join(destination,name)).then(s=>s.isFile()).catch(()=>false)))).every(Boolean))return;
 const temp=await mkdtemp(join(tmpdir(),'ca-hls-'));
 try{
  const args=['pack','hls.js@'+version,'--ignore-scripts','--json'];
  const [packed]=JSON.parse(execFileSync('npm',args,{cwd:temp,encoding:'utf8'}));
  const archive=join(temp,packed.filename);
  const integrity='sha512-'+createHash('sha512').update(await readFile(archive)).digest('base64');
  if(integrity!==expectedIntegrity||integrity!==packed.integrity)throw Error('HLS.js integrity mismatch');
  execFileSync('tar',['-xzf',archive,'-C',temp]);
  const pkg=join(temp,'package'),manifest=JSON.parse(await readFile(join(pkg,'package.json'),'utf8'));
  if(manifest.name!=='hls.js'||manifest.version!==version||manifest.license!=='Apache-2.0')throw Error('Unexpected HLS.js package');
  await mkdir(destination,{recursive:true});
  await copyFile(join(pkg,'dist','hls.mjs'),join(destination,'hls.mjs'));
  await copyFile(join(pkg,'dist','hls.worker.js'),join(destination,'hls.worker.js'));
  await copyFile(join(pkg,'LICENSE'),join(destination,'LICENSE'));
 }finally{await rm(temp,{recursive:true,force:true});}
}
