import {mkdirSync,writeFileSync,copyFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {inputSignature,recordBuild} from './cloudflare-build-state.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
// OpenNext constructs a file URL for its compiled configuration. Some Windows
// sandbox TEMP paths contain '#', which turns the file name into a URL fragment.
const temporary=path.join(root,'.release-tmp','opennext');
mkdirSync(temporary,{recursive:true});
const cli=path.join(root,'node_modules','@opennextjs','cloudflare','dist','cli','index.js');
const startedWith=inputSignature(root);
const result=spawnSync(process.execPath,[cli,'build',...process.argv.slice(2)],{
 cwd:root,stdio:'inherit',env:{...process.env,TEMP:temporary,TMP:temporary,TMPDIR:temporary},
});
if(result.error)throw result.error;
if(result.status===0){
 const assets=path.join(root,'.open-next','assets');
 mkdirSync(assets,{recursive:true});
 writeFileSync(path.join(assets,'.gitkeep'),'');
 // Cloudflare parses these rules at the static-assets boundary, before invoking the Worker.
 copyFileSync(path.join(root,'public','_headers'),path.join(assets,'_headers'));
 const finalize=spawnSync(process.execPath,[path.join(root,'scripts/patch-opennext-vercel-og.mjs')],{cwd:root,stdio:'inherit',env:process.env});
 if(finalize.error)throw finalize.error;
 if(finalize.status!==0)process.exit(finalize.status??1);
 recordBuild(root,startedWith);
}
process.exit(result.status??1);
