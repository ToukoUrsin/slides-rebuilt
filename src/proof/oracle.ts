// The held-out formula cases and LibreOffice's answers, compared the same way here (in the browser) and in Vitest.
import { Workbook } from '../engine/workbook';
import { parseCellName } from '../engine/address';
import { isError, CellError } from '../engine/values';

export type Case = { id: string; note: string; sheets: Record<string, Record<string, string | number | boolean>>; check: [string, string][] };
export type Want = string | number | boolean | null | { error: string };
export interface OracleResult { id: string; note: string; ok: boolean; got: unknown[]; want: Want[] }

/** LibreOffice's value against ours: numbers to 1e-9 relative, errors by code (any error for LibreOffice-only codes). */
export function same(got: unknown, want: unknown): boolean {
  if (want !== null && typeof want === 'object' && 'error' in (want as object)) {
    if (!isError(got)) return false;
    const w = (want as { error: string }).error;
    const g = got as CellError;
    if (w === 'CIRCULAR') return g.message.startsWith('Circular');
    if (w.startsWith('Err:')) return true;
    return g.code === w;
  }
  if (want === null) return got === null || got === '';
  if (typeof want === 'number') {
    if (typeof got !== 'number') return false;
    return Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want));
  }
  return got === want;
}

/** Builds the case's sheets in a fresh workbook, recalculates, and returns the checked cells' values. */
export function runCase(c: Case): unknown[] {
  const wb = new Workbook();
  const ids: Record<string, number> = {};
  for (const name of Object.keys(c.sheets)) ids[name] = wb.addSheet(name).id;
  for (const [name, cells] of Object.entries(c.sheets)) {
    const list: [number, number, string | number | boolean][] = [];
    for (const [ref, raw] of Object.entries(cells)) { const a = parseCellName(ref)!; list.push([a.row, a.col, raw]); }
    wb.load(ids[name], list);
  }
  wb.recalcAll();
  return c.check.map(([s, ref]) => { const a = parseCellName(ref)!; return wb.value(ids[s], a.row, a.col); });
}

export const shown = (v: unknown) => (isError(v) ? { error: (v as CellError).code } : v);

export function check(c: Case, want: Want[]): OracleResult {
  const got = runCase(c);
  const ok = got.length === want.length && got.every((g, i) => same(g, want[i]));
  return { id: c.id, note: c.note, ok, got: got.map(shown), want };
}
