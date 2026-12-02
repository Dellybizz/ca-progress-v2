import { getDocumentProxy } from "unpdf";

async function withPdf(bytes, read) {
  const pdf = await getDocumentProxy(new Uint8Array(bytes), { disableFontFace: true, useSystemFonts: false, disableAutoFetch: true, isEvalSupported: false });
  try {
    if (pdf.numPages < 1 || pdf.numPages > 300 || await pdf.getJSActions()) throw new Error("Unsupported PDF");
    return await read(pdf);
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export const edgeExtractor = {
  inspect: bytes => withPdf(bytes, pdf => ({ pageCount: pdf.numPages })),
  suggestBoundaries: bytes => withPdf(bytes, async pdf => {
    const roles = new Map([["cover","cover"],["examination instructions","instructions"],
      ["rewritten questions","questions"],["rewritten answers","answers"],["original icai reference","original"]]);
    const starts = [];
    for (const entry of await pdf.getOutline() ?? []) {
      const role = roles.get(entry.title.trim().toLowerCase());
      if (!role) continue;
      const destination = typeof entry.dest === "string" ? await pdf.getDestination(entry.dest) : entry.dest;
      if (!Array.isArray(destination) || destination[0] == null) continue;
      const ref = destination[0];
      const index = typeof ref === "number" ? ref : await pdf.getPageIndex(ref);
      if (Number.isInteger(index) && index >= 0 && index < pdf.numPages) starts.push({from:index+1,role});
    }
    starts.sort((a,b)=>a.from-b.from);
    const reliable = starts[0]?.from === 1 && new Set(starts.map(item=>item.from)).size === starts.length;
    return {confirmed:false,pageCount:pdf.numPages,ranges:reliable
      ? starts.map((item,index)=>({...item,to:(starts[index+1]?.from ?? pdf.numPages+1)-1})) : []};
  }),
  page: (bytes, number) => withPdf(bytes, async pdf => {
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const lines = [];
    let current = null;
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const y = Math.round(viewport.convertToViewportPoint(item.transform[4], item.transform[5])[1]);
      if (!current || Math.abs(current.y - y) > 2) {
        current = { y, text: "" };
        lines.push(current);
      }
      const x = viewport.convertToViewportPoint(item.transform[4], item.transform[5])[0];
      const right = current.right;
      if (current.text && /\S$/.test(current.text) && /^\S/.test(item.str) && x - right > 2) current.text += x - right > 18 ? "  " : " ";
      current.text += item.str;
      current.right = x + item.width;
      if (item.hasEOL) current = null;
    }
    const labels = await pdf.getPageLabels();
    return {
      page: number, printedLabel: labels?.[number - 1] ?? null,
      method: lines.some(line => line.text.trim()) ? "edge-native" : "edge-no-text",
      lines: lines.filter(line => line.text.trim()).sort((a, b) => a.y - b.y).map(({y,text}) => ({y,text})),
      graphics: [], tables: [], width: viewport.width, height: viewport.height,
    };
  }),
};
