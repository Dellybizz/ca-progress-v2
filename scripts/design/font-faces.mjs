import {readFileSync} from 'node:fs';

const {entries}=JSON.parse(readFileSync(new URL('../../config/assets/catalog.json',import.meta.url),'utf8'));
const inter=entries['font.filesInter'];
export const interAssetPath=inter.url;

// This exact catalogued WOFF2 has a single wght axis spanning 400–700.
export const fontFaces=[
 '@font-face {',
 '  font-family: "CA Progress Inter";',
 `  src: url("${interAssetPath}") format("woff2");`,
 '  font-style: normal;',
 '  font-weight: 400 700;',
 '  font-display: swap;',
 '}',
].join('\n');
