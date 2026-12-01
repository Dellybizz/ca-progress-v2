export const taxonomyRevisionId = "intermediate.new-scheme.bos-2026-05.r1";
export const chapterId = "intermediate.new-scheme.p1.c1";
export const paragraph = text => ({ type: "paragraph", text });
const option = (key, text) => ({ key, label: key.toUpperCase(), blocks: [paragraph(text)] });
export const options = [option("a","INR 9,000"), option("b","INR 18,000")];

export function example(format, scenario) {
  const root = { key: "root", label: "4", format, marksHalf: 4, blocks: [paragraph("Explain the treatment of equipment.")],
    independent: true };
  if (format === "mcq" || format === "case-mcq") {
    root.options = options;
    root.blocks = [paragraph("Calculate depreciation on equipment costing INR 90,000.")];
  }
  if (format === "case-mcq") root.scenario = scenario;
  if (format === "true-false") root.options = [option("true","True"), option("false","False")];
  if (format === "practical") root.blocks.push({ type: "formula", latex: "\\frac{90000-0}{5}" });
  if (format === "legal-case") root.blocks = [paragraph("Apply the applicable statutory provision to Atlas Ltd's case facts.")];
  if (format === "table") root.blocks.push({ type: "table", rows: [["Particulars","Amount"],["Equipment","90,000"]] });
  if (format === "descriptive") root.blocks.push({ type: "diagram", assetId: "diagram-1", alt: "Equipment movement" },
    { type: "image", assetId: "image-1", alt: "Asset register extract" });
  const parts = [root];
  if (format === "multi-part") {
    root.marksHalf = 28;
    const part = (key, parentKey, label, marksHalf, independent = false) =>
      ({ key, parentKey, label, format: "descriptive", marksHalf, independent, blocks: [paragraph("Show the working for " + label)] });
    parts.push(part("a","root","4(a)",12,true), part("b","root","4(b)",16), part("bi","b","4(b)(i)",8), part("bii","b","4(b)(ii)",8));
  }
  return { title: "Fixture " + format, format, taxonomyRevisionId, chapterId, parts };
}
