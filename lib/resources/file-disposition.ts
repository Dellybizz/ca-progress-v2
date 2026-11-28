export function fileDisposition(mode: 'inline' | 'attachment', name: unknown) {
  const filename = String(name || 'resource').replace(/[\x00-\x1f\x7f]/g, '_').slice(0, 180).replace(/[\uD800-\uDFFF]/gu, '_');
  const fallback = filename.replace(/[^a-zA-Z0-9 ._-]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase());
  return mode + '; filename="' + fallback + '"; filename*=UTF-8' + "''" + encoded;
}
