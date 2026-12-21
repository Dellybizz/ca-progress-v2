import {copyFile,mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';

const destination='public/viewers/photo';
const libraries=[
 {name:'viewerjs',version:'1.11.7',entry:'dist/viewer.esm.js'},
 {name:'photoswipe',version:'5.4.4',entry:'dist/photoswipe.esm.js'},
];

await mkdir(destination,{recursive:true});
for(const {name,version,entry} of libraries){
 const installed=join('node_modules',name);
 const manifest=JSON.parse(await readFile(join(installed,'package.json'),'utf8'));
 if(manifest.name!==name||manifest.version!==version)throw new Error(`Unexpected ${name} release`);
 await copyFile(join(installed,entry),join(destination,`${name}-${version}.js`));
}
