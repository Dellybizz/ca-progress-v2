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
      current.text += item.str;
      if (item.hasEOL) current = null;
    }
    const labels = await pdf.getPageLabels();
    return {
      page: number, printedLabel: labels?.[number - 1] ?? null,
      method: lines.some(line => line.text.trim()) ? "edge-native" : "edge-no-text",
      lines: lines.filter(line => line.text.trim()).sort((a, b) => a.y - b.y),
      graphics: [], tables: [], width: viewport.width, height: viewport.height,
    };
  }),
};
