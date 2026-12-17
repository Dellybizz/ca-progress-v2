import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

// Build the entire imported source snapshot with the upstream lockfile and build command.
// CA Progress configuration and API connections remain separate.
const sourceCommit = 'ffa28def19ba0f528025166c598150cd92e2e577';
const upstreamCommit = 'c2e1a30994f6bb9c8983c8569108669d0c658369';
const expectedTree = 'ef1198fd04a98832c7cd4ba1be098adda006b611';
const source = resolve(process.env.CA_MY_FILES_2_SOURCE || 'vendor/opencloud-web');
const sourcePath = 'vendor/opencloud-web';
const git = (...args) => execFileSync('git',['-C',source,...args],{encoding:'utf8'}).trim();
if (!existsSync(join(source,'pnpm-lock.yaml')) || git('rev-parse','HEAD:'+sourcePath) !== expectedTree) {
  throw new Error('The complete verified OpenCloud source tree is required. Check out the imported source branch.');
}
execFileSync('git',['-C',source,'diff','--quiet','HEAD','--',':(top)'+sourcePath]);
const manifest = JSON.parse(readFileSync(join(source,'package.json'),'utf8'));
if (manifest.version !== '9.0.0' || manifest.packageManager !== 'pnpm@12.25.1') throw new Error('Unexpected OpenCloud source version or package manager.');
const themeFiles = {
  'theme.json':'32999bbd9f1a6c1670f3b5957be8adf4bf84f44d',
  'assets/favicon.svg':'08f2fecc5de15e80f28a9832fd326eade227558c',
  'assets/logo-lilac-mobile.svg':'54675e6071417996d042a18effd2862171f0229b',
  'assets/logo-lilac.svg':'c8e40ea36439d9e12974f9fb017a62e848c8653e',
  'assets/logo-petrol-mobile.svg':'0d3711dd0b23edc3705ee753194560d5aeda68c3',
  'assets/logo-petrol.svg':'7d7fb04c11a360a943a11e795f5b35fac3acceb3'
};
const destination = resolve('public/my-files-2/app');
const parent = dirname(destination);
mkdirSync(parent,{recursive:true});
const temporary = mkdtempSync(join(parent,'.opencloud-'));
function download(url,path,accept) {
  execFileSync('curl',['--fail','--silent','--show-error','--location','--max-time','90',
    ...(accept?['--header',`Accept: ${accept}`]:[]),'--output',path,url],{stdio:'inherit'});
}
try {
  const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
  if (execFileSync(pnpm,['--version'],{cwd:source,encoding:'utf8'}).trim() !== '12.25.1') throw new Error('Install the pinned pnpm@12.25.1 before building.');
  execFileSync(pnpm,['install','--frozen-lockfile'],{cwd:source,stdio:'inherit'});
  execFileSync(pnpm,['build'],{cwd:source,stdio:'inherit',env:{...process.env,DIST_DIR:'dist',TITLE:'OpenCloud',NODE_OPTIONS:'--max-old-space-size=8192'}});
  const dist = join(source,'dist');
  if (!['index.html','oidc-callback.html','oidc-silent-redirect.html'].every(file=>existsSync(join(dist,file)))) throw new Error('Incomplete OpenCloud source build.');
  cpSync(dist,temporary,{recursive:true});
  cpSync(join(source,'config','config.json.dist'),join(temporary,'config.json.dist'));
  cpSync(join(source,'LICENSE'),join(temporary,'LICENSE.txt'));
  writeFileSync(join(temporary,'source-info.json'),JSON.stringify({version:manifest.version,upstreamCommit,sourceCommit,tree:expectedTree,source:'https://github.com/Dellybizz/ca-progress-v2/tree/'+sourceCommit+'/'+sourcePath,license:'AGPL-3.0'},null,2)+'\n');
  for (const [path,hash] of Object.entries(themeFiles)) {
    const file = join(temporary,'themes','opencloud',path);
    mkdirSync(dirname(file),{recursive:true});
    const url = 'https://raw.githubusercontent.com/opencloud-eu/opencloud/main/services/web/assets/themes/opencloud/'+path;
    download(url,file);
    const bytes = readFileSync(file);
    if (createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex') !== hash) {
      throw new Error(`OpenCloud theme checksum mismatch: ${path}`);
    }
  }
  rmSync(destination,{recursive:true,force:true});
  renameSync(temporary,destination);
  console.log('Built and staged verified OpenCloud Web v9.0.0 from the complete source tree.');
} finally {
  rmSync(temporary,{recursive:true,force:true});
}
