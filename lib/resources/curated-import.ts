// CSV exports from spreadsheets may contain quoted commas, quotes and line breaks.
export function readCuratedCsv(source: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  let closed = false;
  const input = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let index = 0; index <= input.length; index++) {
    const char = input[index] ?? '\n';
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') { value += '"'; index++; }
      else if (char === '"') { quoted = false; closed = true; }
      else value += char;
    } else if (char === ',' || char === '\n') {
      row.push(value);
      value = '';
      closed = false;
      if (char === '\n') {
        if (row.some(cell => cell.trim())) rows.push(row);
        row = [];
      }
    } else if (char === '"' && !value && !closed) quoted = true;
    else {
      if (closed || char === '"') throw new Error('Check the quotes in the CSV manifest.');
      value += char;
    }
  }
  if (quoted) throw new Error('Check the quotes in the CSV manifest.');
  const header = rows.shift()?.map(cell => cell.trim()) ?? [];
  if (!header.includes('paper') || new Set(header).size !== header.length || rows.some(row => row.length !== header.length)) {
    throw new Error('Use a CSV header with unique column names, including paper, and the same number of cells per row.');
  }
  return rows.map(row => Object.fromEntries(header.map((key, index) => [key, row[index].trim()])));
}
