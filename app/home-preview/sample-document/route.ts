// Original three-page sample for the public tour and its read-only PDF viewer.
const pages = [
  ["Study goal", "Revise one concept and practise one question.", "Use the spaces in CA Progress to plan, practise and review."],
  ["Practice", "A machine costs Rs. 1,00,000 and lasts five years.", "Work out the annual straight-line depreciation", "assuming no residual value."],
  ["Review", "Annual depreciation = Rs. 1,00,000 / 5", "Annual depreciation = Rs. 20,000", "Compare your working, then note a topic to revise."],
];

function pdfString(text: string) {
  return "(" + text.replace(/([()\\])/g, "\\$1") + ")";
}

function buildSample() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 3 /Kids [4 0 R 6 0 R 8 0 R] >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  for (const [index, [heading, ...lines]] of pages.entries()) {
    const content = [
      "0.19 0.25 0.40 rg",
      "BT /F1 14 Tf 40 350 Td " + pdfString("CA Progress | Study workspace sample") + " Tj",
      "/F1 30 Tf 0 -62 Td " + pdfString(heading) + " Tj",
      "/F1 16 Tf",
      ...lines.map(line => "0 -33 Td " + pdfString(line) + " Tj"),
      "ET",
    ].join("\n") + "\n";
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 540 400] /Resources << /Font << /F1 3 0 R >> >> /Contents " + (5 + index * 2) + " 0 R >>",
      "<< /Length " + content.length + " >>\nstream\n" + content + "endstream",
    );
  }

  let document = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = document.length;
    document += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
    return offset;
  });
  const xref = document.length;
  document += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  document += offsets.map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("");
  return document + "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
}

export function GET() {
  return new Response(buildSample(), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": 'inline; filename="ca-progress-sample.pdf"',
    "Cache-Control": "public, max-age=3600",
    "X-Robots-Tag": "noindex, nofollow",
  } });
}
