// Incremental recalculation against recomputing every formula, on the real sample workbook, in this browser.
import { buildSeed } from '../data/seed';

export interface BenchResult { inc: number[]; full: number[]; cells: number[]; fullCells: number; mismatches: number; openMs: number }
export const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export async function runBench(edits: number, progress: (text: string) => void): Promise<BenchResult> {
  progress('Loading the workbook…');
  await new Promise((r) => setTimeout(r, 30));
  const t0 = performance.now();
  const doc = await buildSeed();
  const openMs = performance.now() - t0;
  const wb = doc.wb, sheet = wb.sheets[0].id;
  let seed = (Date.now() & 0xffff) + 1;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const rows = wb.extent(sheet).rows;
  const out: BenchResult = { inc: [], full: [], cells: [], fullCells: 0, mismatches: 0, openMs };
  const snap = () => { const v: unknown[] = []; for (const s of wb.sheets) for (const c of s.cells.values()) if (c.ast) v.push(typeof c.value === 'object' && c.value ? (c.value as { code: string }).code : c.value); return v; };
  for (let i = 0; i < edits + 3; i++) {
    progress(i < 3 ? 'Warm-up ' + (i + 1) + ' of 3…' : 'Edit ' + (i - 2) + ' of ' + edits + '…');
    await new Promise((r) => setTimeout(r, 0));
    const row = 1 + Math.floor(rand() * rows);
    const old = wb.get(sheet, row, 4)!.raw as number;
    const a = performance.now();
    const st = wb.set([{ sheet, row, col: 4, raw: Math.round(old * (0.8 + 0.4 * rand()) * 1000) / 1000 }]);
    const incMs = performance.now() - a;
    const after = snap();
    const b = performance.now();
    const fs = wb.recalcEverything();
    const fullMs = performance.now() - b;
    const again = snap();
    if (i < 3) continue; // warm-up
    out.inc.push(incMs); out.full.push(fullMs); out.cells.push(st.recomputed); out.fullCells = fs.recomputed;
    if (after.length !== again.length || after.some((x, j) => x !== again[j])) out.mismatches++;
  }
  progress('');
  return out;
}
