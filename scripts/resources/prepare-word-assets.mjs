import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cp,mkdir,mkdtemp,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const version='0.91.0';
const destination=resolve('public/viewers/word',version);
const packages=[
 {name:'@silurus/ooxml',directory:'',entry:'docx.mjs'},
 {name:'@silurus/ooxml-legacy-office',directory:'legacy',entry:'doc.mjs',
  assets:/^(?:doc\.mjs|legacy-doc-source-module\.mjs|legacy_doc_direct_bg\.wasm|legacy-source-[\w-]+\.js)$/},
 {name:'@silurus/ooxml-opendocument',directory:'opendocument',entry:'odt.mjs',
  assets:/^(?:odt\.mjs|odt-source-module\.mjs|opendocument_odt_bg\.wasm|odf-source-[\w-]+\.js)$/},
];

for(const {name,directory,entry,assets} of packages){
 const target=join(destination,directory);
 const marker=directory?'LICENSE.txt':'docx.mjs';
 if(await stat(join(target,marker)).then(file=>file.isFile()).catch(()=>false))continue;
 const temp=await mkdtemp(join(tmpdir(),'ca-word-'));
 try{
  const args=['pack',name+'@'+version,'--ignore-scripts','--json'];
  const output=process.env.npm_execpath
   ?execFileSync(process.execPath,[process.env.npm_execpath,...args],{cwd:temp,encoding:'utf8'})
   :execFileSync('npm',args,{cwd:temp,encoding:'utf8'});
  const [packed]=JSON.parse(output);
  const archive=join(temp,packed.filename);
  const integrity='sha512-'+createHash('sha512').update(await readFile(archive)).digest('base64');
  if(packed.name!==name||packed.version!==version||integrity!==packed.integrity)throw Error('Unexpected package: '+name);
  execFileSync('tar',['-xzf',archive,'-C',temp]);
  const pkg=join(temp,'package');
  const dist=join(pkg,'dist');
  const manifest=JSON.parse(await readFile(join(pkg,'package.json'),'utf8'));
  if(manifest.license!=='MIT'||directory&&manifest.peerDependencies?.['@silurus/ooxml']!==version)throw Error('Unexpected package metadata: '+name);
  await mkdir(target,{recursive:true});
  if(!assets){
   await cp(dist,target,{recursive:true,filter:path=>!(/(?:\.map$|[/\\]types(?:[/\\]|$))/.test(path))});
  }else{
   const files=(await readdir(dist)).filter(file=>assets.test(file));
   if(!files.includes(entry)||files.length!==4)throw Error('Unexpected Word adapter assets: '+name);
   for(const file of files){
    if(file.endsWith('.wasm')){
     await cp(join(dist,file),join(target,file));
    }else{
     const code=(await readFile(join(dist,file),'utf8')).replaceAll('@silurus/ooxml/internal/companion','../internal-companion.mjs');
     await writeFile(join(target,file),code);
    }
   }
  }
  await cp(join(pkg,'THIRD_PARTY_NOTICES.md'),join(target,'THIRD_PARTY_NOTICES.md'));
  if(directory)await cp(join(pkg,'LICENSE'),join(target,'LICENSE.txt'));
 }finally{await rm(temp,{recursive:true,force:true});}
}
