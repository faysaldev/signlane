/** Reads CSV as spreadsheets write it: quotes, commas and line breaks inside cells, comma or semicolon. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, ''), head = src.slice(0, (src.indexOf('\n') + 1 || src.length + 1) - 1);
  const sep = (head.match(/;/g)?.length ?? 0) > (head.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  const endRow = () => { row.push(cell); cell = ''; if (row.some((c) => c.trim())) rows.push(row); row = []; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; endRow(); }
    else cell += c;
  }
  if (cell || row.length) endRow();
  return rows.map((r) => r.map((c) => c.trim()));
}
/** A leading = + - or @ would run as a formula in a spreadsheet, so such cells get an apostrophe. Plain numbers are left alone. */
export const toCsv = (rows: (string | number | null)[][]): string => '\uFEFF' + rows.map((r) => r.map((c) => {
  let s = String(c ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(',')).join('\r\n') + '\r\n';
