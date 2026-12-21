// Cell helpers shared by the spreadsheet controller and its command modules.
import { Raw, isFormula } from '../engine/workbook';
import { parseFormula } from '../engine/parser';
import { print } from '../engine/refs';

export function shiftFormula(raw: Raw, dr: number, dc: number): Raw {
  if (!isFormula(raw) || (dr === 0 && dc === 0)) return raw;
  try {
    return '=' + print(parseFormula(raw.slice(1)), { dr, dc });
  } catch {
    return raw;
  }
}

export function rawToText(raw: Raw | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'boolean') return raw ? 'TRUE' : 'FALSE';
  return String(raw);
}

/** Splits clipboard text (tab-separated, quotes allowed) into rows of cells. */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', i = 0, quoted = false;
  const t = text.replace(/\r\n?/g, '\n');
  while (i < t.length) {
    const ch = t[i];
    if (quoted) {
      if (ch === '"' && t[i + 1] === '"') { cell += '"'; i += 2; continue; }
      if (ch === '"') { quoted = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === '') { quoted = true; i++; continue; }
    if (ch === '\t') { row.push(cell); cell = ''; i++; continue; }
    if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
    cell += ch; i++;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export const tsvCell = (s: string) => (/[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);

export function cellLabel(r: number, c: number) {
  let s = '', n = c + 1;
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s + (r + 1);
}
export function rangeLabel(s: { r1: number; c1: number; r2: number; c2: number }) {
  return s.r1 === s.r2 && s.c1 === s.c2 ? cellLabel(s.r1, s.c1) : cellLabel(s.r1, s.c1) + ':' + cellLabel(s.r2, s.c2);
}
