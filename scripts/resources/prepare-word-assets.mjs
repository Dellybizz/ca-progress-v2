import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cp,mkdir,mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const version='0.91.0';
const destination=resolve('public/viewers/word',version);
if(!await stat(join(destination,'docx.mjs')).then(file=>file.isFile()).catch(()=>false)){
 const temp=await mkdtemp(join(tmpdir(),'ca-word-'));
 try{
  const args=['pack','@silurus/ooxml@'+version,'--ignore-scripts','--json'];
  const output=process.env.npm_execpath
   ?execFileSync(process.execPath,[process.env.npm_execpath,...args],{cwd:temp,encoding:'utf8'})
   :execFileSync('npm',args,{cwd:temp,encoding:'utf8'});
  const [packed]=JSON.parse(output);
  const archive=join(temp,packed.filename);
  const integrity='sha512-'+createHash('sha512').update(await readFile(archive)).digest('base64');
  if(packed.name!=='@silurus/ooxml'||packed.version!==version||integrity!==packed.integrity)throw Error('Unexpected Word viewer package');
  execFileSync('tar',['-xzf',archive,'-C',temp]);
  const pkg=join(temp,'package');
  const manifest=JSON.parse(await readFile(join(pkg,'package.json'),'utf8'));
  if(manifest.license!=='MIT')throw Error('Unexpected Word viewer license');
  await mkdir(destination,{recursive:true});
  await cp(join(pkg,'dist'),destination,{recursive:true,filter:path=>!(/(?:\.map$|[/\\]types(?:[/\\]|$))/.test(path))});
  await cp(join(pkg,'THIRD_PARTY_NOTICES.md'),join(destination,'THIRD_PARTY_NOTICES.md'));
 }finally{await rm(temp,{recursive:true,force:true});}
}
