import { newId, newNotebook } from '$lib/engine/doc';
import type { Stroke } from '$lib/engine/types';

// Small original pen paths with ascenders, descenders and different letter widths.
// Every mark is an editable native ink stroke, not a raster image or text overlay.
const glyphs: Record<string, number[][]> = {"0":[[4,0,1,2,0,6,1,10,4,12,7,10,8,6,7,2,4,0]],"1":[[1,3,4,0,4,12]],"2":[[0,2,3,0,6,1,8,4,6,7,0,12,8,12]],"3":[[0,1,5,0,8,2,6,6,3,6,7,7,8,10,5,12,0,11]],"4":[[6,0,0,8,8,8],[6,0,6,12]],"5":[[8,0,1,0,0,6,4,5,7,7,8,10,5,12,0,11]],"6":[[7,1,4,0,1,4,0,9,3,12,6,11,8,9,7,6,4,5,1,7]],"7":[[0,0,8,0,3,12]],"8":[[4,0,1,1,0,4,4,6,7,4,8,2,4,0],[4,6,0,8,1,11,4,12,7,11,8,8,4,6]],"9":[[7,7,3,7,0,4,1,1,4,0,7,2,8,6,7,10,3,12]],"A":[[0,12,4,0,8,12],[2,8,6,8]],"D":[[0,0,0,12,3,12,7,10,8,6,7,2,3,0,0,0]],"C":[[8,2,5,0,2,1,0,5,0,9,3,12,7,11,8,10]],"R":[[0,12,0,0,5,0,8,2,8,5,5,6,0,6],[4,6,8,12]],"S":[[8,2,6,0,2,1,0,4,2,6,6,7,8,9,6,12,2,12,0,10]],"N":[[0,12,0,0,8,12,8,0]],"E":[[8,0,0,0,0,12,8,12],[0,6,6,6]],"L":[[0,0,0,12,8,12]],"Y":[[0,0,4,6,8,0],[4,6,4,12]],"a":[[6,5,4,4,1,5,0,8,1,11,4,12,6,9,6,4,6,12]],"b":[[0,0,0,12,0,7,3,4,6,5,7,8,5,12,2,12,0,10]],"c":[[6,5,3,4,0,6,0,10,3,12,6,11]],"d":[[6,0,6,12,6,7,4,4,1,5,0,8,1,11,4,12,6,10]],"e":[[0,8,6,8,5,5,3,4,0,6,0,10,3,12,6,11]],"f":[[5,1,3,0,1,3,1,12],[0,5,5,5]],"g":[[6,5,3,4,0,6,0,10,3,12,6,9,6,4,6,15,4,17,0,16]],"h":[[0,0,0,12,0,7,3,4,5,5,6,8,6,12]],"i":[[2,4,2,12],[2,1,2.2,1]],"j":[[4,4,4,14,2,17,0,16],[4,1,4.2,1]],"k":[[0,0,0,12],[6,4,0,8,7,12]],"l":[[2,0,2,10,4,12]],"m":[[0,12,0,4,0,7,2,4,4,5,4,12,4,7,6,4,8,5,9,8,9,12]],"n":[[0,12,0,4,0,7,3,4,5,5,6,8,6,12]],"o":[[3,4,1,5,0,8,1,11,3,12,5,11,6,8,5,5,3,4]],"p":[[0,17,0,4,0,7,3,4,6,5,7,8,5,12,2,12,0,10]],"q":[[6,17,6,4,6,7,3,4,0,6,0,10,3,12,6,9]],"r":[[0,12,0,4,0,7,3,4,5,5]],"s":[[6,5,3,4,0,6,2,8,5,9,6,10,4,12,1,12,0,11]],"t":[[2,1,2,10,4,12,6,11],[0,5,6,5]],"u":[[0,4,0,9,2,12,4,12,6,9,6,4,6,12]],"v":[[0,4,3,12,6,4]],"w":[[0,4,2,12,5,6,7,12,9,4]],"x":[[0,4,6,12],[6,4,0,12]],"y":[[0,4,3,12,6,4,3,15,1,17]],"z":[[0,4,6,4,0,12,6,12]],":":[[2,4,2.2,4],[2,10,2.2,10]],",":[[3,11,2,14]],".":[[2,12,2.2,12]],"-":[[0,7,7,7]],"=":[[0,5,8,5],[0,9,8,9]],"/":[[0,13,7,0]],"(":[[5,0,2,3,1,7,2,11,5,14]],")":[[1,0,4,3,5,7,4,11,1,14]],"₹":[[0,1,8,1],[0,4,8,4],[0,1,4,1,6,3,5,6,1,7,7,13]]};
function writeLine(text: string, x: number, baseline: number, color: string, scale = 1): Stroke[] {
  const strokes: Stroke[] = [];
  for (const [index, letter] of [...text].entries()) {
    if (letter === ' ') { x += 6 * scale; continue; }
    const paths = glyphs[letter] ?? glyphs[letter.toLowerCase()] ?? [];
    const width = Math.max(3, ...paths.flatMap(path => path.filter((_, i) => i % 2 === 0)));
    for (const path of paths) {
      const points: number[] = [];
      for (let i = 0; i < path.length; i += 2) {
        const y = path[i + 1];
        points.push(x + (path[i] + (12-y)*0.07) * scale, baseline + (y-12)*scale + Math.sin(index*1.7)*0.13, 0.54);
      }
      strokes.push({ type: 'stroke', id: newId(), pen: 'ballpoint', color, size: 1.25 * scale, pts: new Float32Array(points) });
    }
    x += (width + 2.1) * scale;
  }
  return strokes;
}
export function publicNotebookDemo() {
  const notebook = newNotebook('paper', 'Accounting revision', { size: 'a4', style: 'lines', color: 'white', spacing: 21 });
  const page = notebook.pages[0];
  const ink = '#23467c';
  const items = [
    ...writeLine('Straight-line depreciation', 62, 63, ink, 1.15),
    ...writeLine('Cost of machine = Rs. 1,00,000', 62, 105, ink),
    ...writeLine('Residual value = Nil', 62, 126, ink),
    ...writeLine('Useful life = 5 years', 62, 147, ink),
    ...writeLine('Annual depreciation = (Cost - Residual value) / Life', 62, 189, ink),
    ...writeLine('= 1,00,000 / 5', 83, 210, ink),
    ...writeLine('= Rs. 20,000 per year', 83, 231, ink),
    { type: 'stroke' as const, id: newId(), pen: 'ballpoint' as const, color: ink, size: 1.25, pts: new Float32Array([62, 68, .54, 174, 68.2, .54, 275, 68, .54]) },
  ];
  return { notebook, items: { [page.id]: items } };
}
