// Copy, cut and paste: our own clipboard for formulas and styles, tab-separated text for everything else.
import { Patch } from './history';
import { Raw } from '../engine/workbook';
import { localKey, MAX_ROWS, MAX_COLS } from '../engine/address';
import type { Style } from '../engine/format';
import type { App } from './app';
import { shiftFormula, parseTsv, tsvCell, rangeLabel } from './cells';

// ---------- clipboard ----------
export function copyText(app: App, cut: boolean): string {
  const s = app.sel;
  const raws: (Raw | null)[][] = [], styles: (Style | undefined)[][] = [], lines: string[] = [];
  if ((s.r2 - s.r1 + 1) * (s.c2 - s.c1 + 1) > 500000) { app.notify('That range is too large to copy (at most 500,000 cells).'); return ''; }
  const ext = app.doc.wb.extent(app.sheet);
  const r2 = Math.min(s.r2, Math.max(s.r1, ext.rows)), c2 = Math.min(s.c2, Math.max(s.c1, ext.cols));
  for (let r = s.r1; r <= r2; r++) {
    const rr: (Raw | null)[] = [], ss: (Style | undefined)[] = [], tt: string[] = [];
    for (let c = s.c1; c <= c2; c++) {
      rr.push(app.raw(r, c));
      ss.push(app.style(r, c));
      const v = app.doc.wb.value(app.sheet, r, c);
      tt.push(tsvCell(v === null ? '' : typeof v === 'object' ? String(v) : String(v)));
    }
    raws.push(rr); styles.push(ss); lines.push(tt.join('\t'));
  }
  const text = lines.join('\n');
  app.clip = { sheet: app.sheet, r1: s.r1, c1: s.c1, r2, c2, cut, raws, styles, text };
  app.notify(cut ? 'Cut ' + rangeLabel({ ...s, r2, c2 }) + '. Paste to move it.' : 'Copied ' + rangeLabel({ ...s, r2, c2 }) + '.');
  return text;
}

export function paste(app: App, text: string) {
  const s = app.sel;
  const items: [number, number, Raw | null][] = [];
  const extra: Patch[] = [];
  const clip = app.clip && app.clip.text === text ? app.clip : null;
  if (clip) {
    const h = clip.raws.length, w = clip.raws[0]?.length || 0;
    // paste fills the selection when it is a multiple of the copied block
    const reps = (n: number, size: number) => (n % size === 0 ? n / size : 1);
    const ry = reps(s.r2 - s.r1 + 1, h), rx = reps(s.c2 - s.c1 + 1, w);
    const styleItems: [number, Style | undefined, Style | undefined][] = [];
    const u = app.doc.sheetUi(app.sheet);
    if (clip.cut) for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) items.push([clip.r1 + r, clip.c1 + c, null]);
    for (let y = 0; y < ry; y++) for (let x = 0; x < rx; x++)
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
        const tr = s.r1 + y * h + r, tc = s.c1 + x * w + c;
        if (tr >= MAX_ROWS || tc >= MAX_COLS) continue;
        const raw = clip.raws[r][c];
        const out = raw === null ? null : clip.cut ? raw : shiftFormula(raw, tr - (clip.r1 + r), tc - (clip.c1 + c));
        const i = items.findIndex(([a, b]) => a === tr && b === tc);
        if (i >= 0) items.splice(i, 1);
        items.push([tr, tc, out]);
        const k = localKey(tr, tc);
        styleItems.push([k, u.styles.get(k), clip.styles[r][c]]);
      }
    extra.push({ k: 'styles', sheet: app.sheet, items: styleItems });
    if (clip.cut) app.clip = null;
    app.applyCells(app.sheet, items, clip.cut ? 'Move' : 'Paste', extra);
    app.sel = { ...s, r2: Math.min(MAX_ROWS - 1, s.r1 + h * ry - 1), c2: Math.min(MAX_COLS - 1, s.c1 + w * rx - 1) };
  } else {
    // checked before any work, so a huge clipboard can not freeze the tab
    if (text.length > 4_000_000) { app.notify('That paste is too large (at most 50,000 cells).'); return; }
    const rows = parseTsv(text);
    if (!rows.length) return;
    let cells = 0; for (const r of rows) cells += r.length;
    if (cells > 50000) { app.notify('That paste is too large (at most 50,000 cells).'); return; }
    rows.forEach((row, r) => row.forEach((cell, c) => { if (s.r1 + r < MAX_ROWS && s.c1 + c < MAX_COLS) items.push([s.r1 + r, s.c1 + c, cell === '' ? null : cell]); }));
    app.applyCells(app.sheet, items, 'Paste');
    app.sel = { ...s, r2: Math.min(MAX_ROWS - 1, s.r1 + rows.length - 1), c2: Math.min(MAX_COLS - 1, s.c1 + Math.max(...rows.map((r) => r.length)) - 1) };
  }
  app.emit();
}
