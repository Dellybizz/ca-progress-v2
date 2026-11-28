import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs';
import path from 'node:path';

const inputs=['app','components','config','lib','packages','server','public','workers','d1','scripts','custom-worker.ts','community-coordinator.ts','open-next.config.ts','next.config.ts','next.config.mjs','proxy.ts','middleware.ts','instrumentation.ts','package.json','package-lock.json','tsconfig.json','wrangler.jsonc','.env','.env.local','.env.production','.env.production.local','.dev.vars'];
const generated=new Set(['node_modules','.git','.next','.open-next','.wrangler','.gradle','build','dry-run']);
function signature(root,entries,ignoreGenerated=false){
 const hash=createHash('sha256');
 const visit=relative=>{
  const file=path.join(root,relative);
  hash.update(relative.replaceAll('\\','/')+'\0');
  if(!existsSync(file)){hash.update('missing\0');return;}
  const stat=statSync(file);
  if(stat.isDirectory()){
   hash.update('directory\0');
   for(const child of readdirSync(file).sort()){
    const publicAsset=relative==='public'||relative.startsWith('public'+path.sep);
    if(ignoreGenerated&&!publicAsset&&(generated.has(child)||relative.startsWith('workers')&&child==='dist'))continue;
    visit(path.join(relative,child));
   }
  }
  else {hash.update('file:'+stat.size+'\0');hash.update(readFileSync(file));}
 };
 for(const entry of entries)visit(entry);
 return hash.digest('hex');
}
export const inputSignature=root=>{
 const environment=Object.fromEntries(Object.entries(process.env).filter(([key])=>key==='DEPLOY_SHA'||key.startsWith('NEXT_PUBLIC_')).sort(([a],[b])=>a.localeCompare(b)));
 return createHash('sha256').update(signature(root,inputs,true)).update(JSON.stringify(environment)).digest('hex');
};
const outputSignature=root=>signature(root,['.open-next/worker.js','.open-next/server-functions/default/handler.mjs','.open-next/middleware','.open-next/assets']);
const stateFile=root=>path.join(root,'.open-next','build-state.json');
function outputExists(root){return existsSync(path.join(root,'.open-next/worker.js'))&&existsSync(path.join(root,'.open-next/server-functions/default/handler.mjs'))&&existsSync(path.join(root,'.open-next/assets'));}
export function recordBuild(root,startedWith){
 if(startedWith!==inputSignature(root))throw Error('Sources changed during the Cloudflare build. Rebuild before packaging.');
 if(!outputExists(root))throw Error('Cloudflare build is missing its worker, server handler or assets.');
 writeFileSync(stateFile(root),JSON.stringify({version:1,inputs:startedWith,outputs:outputSignature(root)},null,2)+'\n');
}
export function hasCurrentBuild(root){
 try{const state=JSON.parse(readFileSync(stateFile(root),'utf8'));return state.version===1&&outputExists(root)&&state.inputs===inputSignature(root)&&state.outputs===outputSignature(root);}catch{return false;}
}
