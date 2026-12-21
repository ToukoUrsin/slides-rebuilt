// Formatting and clearing commands: bold, italic, strike, decimals, column widths.
import { Patch, Sel } from './history';
import { Raw } from '../engine/workbook';
import { localKey, keyRow, keyCol } from '../engine/address';
import type { Style } from '../engine/format';
import { rangeLabel } from './cells';
import type { App } from './app';

export function clearSelection(app: App) {
  const s = app.sel;
  const items: [number, number, Raw | null][] = [];
  for (const [k] of app.cellsIn(s)) items.push([keyRow(k), keyCol(k), null]);
  app.applyCells(app.sheet, items, 'Clear ' + rangeLabel(s));
}

/** existing cells inside a range (sparse; never walks a whole 65k-row column) */
export function cellsIn(app: App, s: Sel): [number, Raw][] {
  const out: [number, Raw][] = [];
  const sh = app.doc.wb.sheet(app.sheet);
  if (!sh) return out;
  const area = (s.r2 - s.r1 + 1) * (s.c2 - s.c1 + 1);
  if (area > sh.cells.size) {
    for (const [k, c] of sh.cells) { const r = keyRow(k), col = keyCol(k); if (r >= s.r1 && r <= s.r2 && col >= s.c1 && col <= s.c2) out.push([k, c.raw]); }
  } else {
    for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) { const cell = sh.cells.get(localKey(r, c)); if (cell) out.push([localKey(r, c), cell.raw]); }
  }
  return out;
}

export function setStyle(app: App, change: Partial<Style> | ((st: Style | undefined) => Partial<Style>), label: string) {
  const s = app.sel;
  const area = (s.r2 - s.r1 + 1) * (s.c2 - s.c1 + 1);
  if (area > 200000) { app.notify('Select a smaller range to format (at most 200,000 cells).'); return; }
  const u = app.doc.sheetUi(app.sheet);
  const items: [number, Style | undefined, Style | undefined][] = [];
  for (let r = s.r1; r <= s.r2; r++)
    for (let c = s.c1; c <= s.c2; c++) {
      const k = localKey(r, c);
      const before = u.styles.get(k);
      const ch = typeof change === 'function' ? change(before) : change;
      const after: Style = { ...before, ...ch };
      for (const key of Object.keys(after) as (keyof Style)[]) if (after[key] === undefined) delete after[key];
      items.push([k, before, Object.keys(after).length ? after : undefined]);
    }
  const patch: Patch = { k: 'styles', sheet: app.sheet, items };
  app.history.push(app.entry(label, [patch]));
  app.applyPatch(patch, false);
  app.changed();
}

export function style(app: App, r: number, c: number, sheet = app.sheet): Style | undefined {
  return app.doc.ui.get(sheet)?.styles.get(localKey(r, c));
}

export function toggle(app: App, key: 'b' | 'i' | 's', label: string) {
  const cur = app.style(app.sel.ar, app.sel.ac)?.[key];
  app.setStyle({ [key]: cur ? undefined : true }, label);
}

export function bumpDecimals(app: App, delta: number) {
  app.setStyle((st) => {
    const v = app.doc.wb.value(app.sheet, app.sel.ar, app.sel.ac);
    let base = st?.dec;
    if (base === undefined) {
      const t = typeof v === 'number' ? String(v) : '';
      base = st?.fmt === 'percent' ? 1 : st?.fmt === 'number' || st?.fmt === 'currency' ? 2 : t.includes('.') ? t.split('.')[1].length : 0;
    }
    return { dec: Math.max(0, Math.min(10, base + delta)) };
  }, delta > 0 ? 'More decimals' : 'Fewer decimals');
}

export function resizeColumn(app: App, col: number, width: number) {
  const u = app.doc.sheetUi(app.sheet);
  const before = u.widths.get(col);
  const after = Math.max(24, Math.min(1000, Math.round(width)));
  if (before === after) return;
  const patch: Patch = { k: 'width', sheet: app.sheet, col, before, after };
  app.history.push(app.entry('Resize column', [patch]));
  app.applyPatch(patch, false);
  app.changed();
}
