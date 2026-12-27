import {readFileSync,writeFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';

const source=new URL('../../lib/preferences/appearance-controller.ts',import.meta.url);
const output=new URL('../../lib/preferences/appearance-bootstrap.generated.ts',import.meta.url);
const standalone=stripTypeScriptTypes(readFileSync(source,'utf8'))
 .replace(/^import type [^\n]+\r?\n/m,'')
 .replace(/^export function /m,'function ')
 .split(/\r?\n/).map(line=>line.trimEnd()).join('\n').trim();
if(!standalone.startsWith('/**')||!standalone.includes('function createAppearanceController('))throw Error('Appearance controller is missing from the bootstrap source.');
const tokens=readFileSync(new URL('../../app/styles/tokens.css',import.meta.url),'utf8');
const surfaces=[...tokens.matchAll(/^  --color-surface:\s*(#[a-f\d]{6});/gim)].map(match=>match[1]);
if(surfaces.length!==2)throw Error('Expected one light and one dark interface surface.');
const expected='// Generated from appearance-controller.ts by npm run design:sync.\n'+
 `export const appearanceControllerSource=${JSON.stringify(standalone)};\n`+
 `export const browserThemeColors=${JSON.stringify({light:surfaces[0],dark:surfaces[1]})} as const;\n`;
if(process.argv.includes('--sync'))writeFileSync(output,expected);
else if(readFileSync(output,'utf8').replace(/\r\n/g,'\n')!==expected)throw Error('Appearance bootstrap is stale. Run npm run design:sync.');
else console.log('Appearance bootstrap matches the canonical controller.');
