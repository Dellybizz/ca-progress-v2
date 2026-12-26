import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFile,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

// Use the published, versioned upstream distributions, with their notices.
const release='5.0.4-0.20.3-cp1';
const destination=resolve('public/viewers/spreadsheet',release);
const packages=[
 {name:'jspreadsheet-ce',version:'5.0.4',license:'MIT',files:{'dist/index.js':'jspreadsheet.js','dist/jspreadsheet.css':'jspreadsheet.css'}},
 {name:'jsuites',version:'5.12.0',license:'MIT',files:{'dist/jsuites.js':'jsuites.js','dist/jsuites.css':'jsuites.css'}},
 {name:'xlsx',version:'0.20.3',license:'Apache-2.0',url:'https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz',files:{'dist/xlsx.full.min.js':'xlsx.js'}},
 // Chart.js is the actual chart engine used by Odoo o-spreadsheet 20.0; no second worksheet grid.
 {name:'chart.js',version:'4.5.0',license:'MIT',integrity:'sha512-aYeC/jDgSEx8SHWZvANYMioYMZ2KX02W6f6uVfyteuCGcadDLcYVHdfdygsTQkQ4TKn5lghoojAsPj5pu0SnvQ==',files:{'dist/chart.umd.min.js':'chartjs-4.5.0.js'}}
];
export async function prepareSpreadsheetAssets(){
 const marker=join(destination,'.release');
 const files=packages.flatMap(p=>Object.values(p.files));
 if(await readFile(marker,'utf8').catch(()=>null)===release&&(await Promise.all(files.map(f=>stat(join(destination,f)).then(s=>s.isFile()).catch(()=>false)))).every(Boolean))return;
 const temp=await mkdtemp(join(tmpdir(),'ca-spreadsheet-')),staging=destination+'.staging';
 try{
  await rm(staging,{recursive:true,force:true});await mkdir(staging,{recursive:true});
  for(const [index,p] of packages.entries()){
   const dir=join(temp,String(index));await mkdir(dir);
   const args=['pack',p.url||p.name+'@'+p.version,'--ignore-scripts','--json'];
   const output=process.env.npm_execpath?execFileSync(process.execPath,[process.env.npm_execpath,...args],{cwd:dir,encoding:'utf8'}):execFileSync('npm',args,{cwd:dir,encoding:'utf8'});
   const [packed]=JSON.parse(output),archive=join(dir,packed.filename);
   if('sha512-'+createHash('sha512').update(await readFile(archive)).digest('base64')!==(p.integrity||packed.integrity)||p.integrity&&p.integrity!==packed.integrity)throw Error('Spreadsheet archive integrity mismatch');
   execFileSync('tar',['-xzf',archive,'-C',dir]);
   const pkg=join(dir,'package'),manifest=JSON.parse(await readFile(join(pkg,'package.json'),'utf8'));
   if(packed.name!==p.name||packed.version!==p.version||manifest.name!==p.name||manifest.version!==p.version)throw Error('Unexpected upstream spreadsheet package: '+JSON.stringify({requested:p.name,version:p.version,packed:packed.name,packedVersion:packed.version,manifest:manifest.name,manifestVersion:manifest.version,license:manifest.license}));
   const notices=(await readdir(pkg)).filter(f=>/^(license|notice|copying)(\.|$)/i.test(f));
   if(!notices.some(f=>/^license|^copying/i.test(f)))throw Error('Missing upstream license: '+p.name);
   const licenseText=(await Promise.all(notices.map(file=>readFile(join(pkg,file),'utf8')))).join('\n');
   const allowed=Array.isArray(p.license)?p.license:[p.license];
   const detected=allowed.includes('Apache-2.0')&&/Apache License[\s\S]*Version 2\.0/i.test(licenseText)?'Apache-2.0':allowed.includes('MIT')&&/Permission is hereby granted, free of charge/i.test(licenseText)?'MIT':null;
   if(!allowed.includes(detected))throw Error('Unexpected upstream spreadsheet license: '+p.name+' ('+JSON.stringify(manifest.license)+')');
   for(const [from,to] of Object.entries(p.files)){
    const normal=join(pkg,from),min=join(pkg,from.replace(/\.(js|css)$/i,'.min.$1'));
    await copyFile(await stat(normal).then(s=>s.isFile()).catch(()=>false)?normal:min,join(staging,to));
   }
   for(const file of notices)await copyFile(join(pkg,file),join(staging,p.name.replace(/[^a-z0-9-]/gi,'_')+'-'+file));
   console.log('Prepared '+p.name+' '+p.version+' ('+detected+')');
  }
  await writeFile(join(staging,'.release'),release);
  await rm(destination,{recursive:true,force:true});await rename(staging,destination);
 }finally{await rm(temp,{recursive:true,force:true});await rm(staging,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===new URL(import.meta.url).pathname)await prepareSpreadsheetAssets();

