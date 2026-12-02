export function vettedOriginalPdf(input) {
  if (typeof input!=="string") return null;
  try {
    const url=new URL(input);
    return url.protocol==="https:"&&url.hostname==="resource.cdn.icai.org"&&!url.username&&!url.password
      &&!url.port&&url.pathname.toLowerCase().endsWith(".pdf")?url.href:null;
  } catch { return null; }
}
