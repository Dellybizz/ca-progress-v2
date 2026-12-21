import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFile,mkdir,mkdtemp,readFile,rename,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {prepareHlsAssets} from './prepare-hls-assets.mjs';
import {applyCompactVideoLayout} from './videojs-layout.mjs';

const version='10.10.0';
const integrity='sha512-X7He9lrQ/La4CFkuI77h3OXW3kF39UZIwWTpRH8jcN2ay+9CMgtxPms1kBZJvExtBDL2IiBpMYCgX0f7QY0z3Q==';
const build=version+'-cp5';
const destination=resolve('public/viewers/video',build);
const marker=integrity+'\n'+build;
const ready=join(destination,'.release-integrity');
export function configureVideoSkin(source){
 // Keep the original controls and license. Remove only external branding
 // and remote playback controls: protected CA Progress streams are local.
 function once(pattern){
  if((source.match(pattern)||[]).length!==1)throw Error('Unexpected Video.js skin structure');
  source=source.replace(pattern,'');
 }
 once(/<a href="https:\/\/videojs\.org\/[^>]*class="media-menu-item media-context-menu-item media-context-menu-about">[\s\S]*?<\/a>/g);
 for(const tag of ['cast','airplay']){
  const button=new RegExp('<media-'+tag+'-button\\b[^>]*id="([^"]+)"[^>]*>[\\s\\S]*?<\\/media-'+tag+'-button>','g');
  const id=[...source.matchAll(button)][0]?.[1];
  if(!id)throw Error('Missing Video.js remote control');
  once(button);
  const tooltip=new RegExp('<media-tooltip trigger="'+id+'"[^>]*>[\\s\\S]*?<\\/media-tooltip>','g');
  once(tooltip);
 }
 return source;
}
export async function prepareVideoAssets(){
 await prepareHlsAssets();
 const installed=await readFile(ready,'utf8').catch(()=>null);
 if(installed===marker&&(await Promise.all(['player.js','LICENSE'].map(name=>stat(join(destination,name)).then(s=>s.isFile()).catch(()=>false)))).every(Boolean))return;
 const temp=await mkdtemp(join(tmpdir(),'ca-videojs-'));
 const staging=destination+'.staging';
 try{
  const args=['pack','@videojs/cdn@'+version,'--ignore-scripts','--json'];
  const output=process.env.npm_execpath
   ?execFileSync(process.execPath,[process.env.npm_execpath,...args],{cwd:temp,encoding:'utf8'})
   :execFileSync('npm',args,{cwd:temp,encoding:'utf8'});
  const [packed]=JSON.parse(output),archive=join(temp,packed.filename);
  const actual='sha512-'+createHash('sha512').update(await readFile(archive)).digest('base64');
  if(actual!==integrity)throw Error('Video.js release failed integrity verification');
  execFileSync('tar',['-xzf',archive,'-C',temp]);
  const pkg=join(temp,'package'),manifest=JSON.parse(await readFile(join(pkg,'package.json'),'utf8'));
  if(manifest.name!=='@videojs/cdn'||manifest.version!==version||manifest.license!=='Apache-2.0')throw Error('Unexpected Video.js release');
  const entry=join(pkg,'video.js');
  await writeFile(entry,applyCompactVideoLayout(configureVideoSkin(await readFile(entry,'utf8'))));
  await mkdir(join(destination,'..'),{recursive:true});
  await rm(staging,{recursive:true,force:true});
  await mkdir(staging,{recursive:true});
  // Bundle exactly the upstream native video preset, not unrelated playback engines.
  execFileSync('esbuild',[entry,'--bundle','--format=esm','--platform=browser','--minify','--legal-comments=inline','--outfile='+join(staging,'player.js')],{stdio:'inherit'});
  await copyFile(join(pkg,'LICENSE'),join(staging,'LICENSE'));
  await writeFile(join(staging,'.release-integrity'),marker);
  await rm(destination,{recursive:true,force:true});
  await rename(staging,destination);
  console.log('Prepared Video.js '+version+' with licence');
 }finally{
  await rm(staging,{recursive:true,force:true});
  await rm(temp,{recursive:true,force:true});
 }
}
if(process.argv[1]&&resolve(process.argv[1])===new URL(import.meta.url).pathname)await prepareVideoAssets();
