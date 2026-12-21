// Selection and navigation commands of the spreadsheet controller.
import { parseCellName } from '../engine/address';
import type { App } from './app';

// ---------- selection ----------
export function select(app: App, r: number, c: number, extend = false) {
  r = Math.max(0, Math.min(app.rowCount() - 1, r));
  c = Math.max(0, Math.min(app.colCount() - 1, c));
  if (extend) app.sel = { ...app.sel, r1: Math.min(app.sel.ar, r), r2: Math.max(app.sel.ar, r), c1: Math.min(app.sel.ac, c), c2: Math.max(app.sel.ac, c) };
  else app.sel = { r1: r, c1: c, r2: r, c2: c, ar: r, ac: c };
  app.focusEnd = { r, c };
  app.emit();
}

export function selectAll(app: App) {
  app.sel = { r1: 0, c1: 0, r2: app.rowCount() - 1, c2: app.colCount() - 1, ar: app.sel.ar, ac: app.sel.ac };
  app.emit();
}

export function selectColumn(app: App, c: number, extend = false) {
  const from = extend ? app.sel.ac : c;
  app.sel = { r1: 0, r2: app.rowCount() - 1, c1: Math.min(from, c), c2: Math.max(from, c), ar: 0, ac: from };
  app.emit();
}

export function selectRow(app: App, r: number, extend = false) {
  const from = extend ? app.sel.ar : r;
  app.sel = { c1: 0, c2: app.colCount() - 1, r1: Math.min(from, r), r2: Math.max(from, r), ar: from, ac: 0 };
  app.emit();
}

export function filled(app: App, r: number, c: number) { const v = app.raw(r, c); return v !== null && v !== ''; }

/** Ctrl+arrow: jump to the edge of the current block of data. */
export function jumpTarget(app: App, r: number, c: number, dr: number, dc: number): [number, number] {
  const maxR = app.rowCount() - 1, maxC = app.colCount() - 1;
  const inside = (rr: number, cc: number) => rr >= 0 && cc >= 0 && rr <= maxR && cc <= maxC;
  let nr = r + dr, nc = c + dc;
  if (!inside(nr, nc)) return [r, c];
  if (app.filled(r, c) && app.filled(nr, nc)) {
    while (inside(nr + dr, nc + dc) && app.filled(nr + dr, nc + dc)) { nr += dr; nc += dc; }
    return [nr, nc];
  }
  while (inside(nr, nc) && !app.filled(nr, nc)) {
    if (!inside(nr + dr, nc + dc)) return [nr, nc];
    nr += dr; nc += dc;
  }
  return [nr, nc];
}

export function move(app: App, dr: number, dc: number, extend: boolean, jump: boolean) {
  const from = extend ? app.focusEnd : { r: app.sel.ar, c: app.sel.ac };
  let [r, c] = jump ? app.jumpTarget(from.r, from.c, dr, dc) : [from.r + dr, from.c + dc];
  r = Math.max(0, Math.min(app.rowCount() - 1, r));
  c = Math.max(0, Math.min(app.colCount() - 1, c));
  if (extend) {
    app.sel = { ...app.sel, r1: Math.min(app.sel.ar, r), r2: Math.max(app.sel.ar, r), c1: Math.min(app.sel.ac, c), c2: Math.max(app.sel.ac, c) };
    app.focusEnd = { r, c };
    app.emit();
  } else app.select(r, c);
}

/** Enter/Tab inside a multi-cell selection cycles through it, like the original. */
export function advance(app: App, dr: number, dc: number) {
  const s = app.sel;
  if (s.r1 === s.r2 && s.c1 === s.c2) return app.move(dr, dc, false, false);
  let r = s.ar + dr, c = s.ac + dc;
  if (dc) { if (c > s.c2) { c = s.c1; r++; } if (c < s.c1) { c = s.c2; r--; } if (r > s.r2) r = s.r1; if (r < s.r1) r = s.r2; }
  if (dr) { if (r > s.r2) { r = s.r1; c++; } if (r < s.r1) { r = s.r2; c--; } if (c > s.c2) c = s.c1; if (c < s.c1) c = s.c2; }
  app.sel = { ...s, ar: r, ac: c };
  app.emit();
}

export function goTo(app: App, ref: string): boolean {
  // optional sheet prefix: Sheet2!A1 or 'CO2 by country'!B3:C9
  const sm = /^\s*(?:'((?:[^']|'')+)'|([^!'\s][^!]*?))!(.*)$/.exec(ref);
  let sheetId = app.sheet;
  if (sm) {
    const name = sm[1] !== undefined ? sm[1].replace(/''/g, "'") : sm[2];
    const sh = app.doc.wb.sheetByName(name);
    if (!sh) return false;
    sheetId = sh.id;
    ref = sm[3];
  }
  const m = /^\s*([A-Za-z]{1,3}[0-9]{1,7})(?::([A-Za-z]{1,3}[0-9]{1,7}))?\s*$/.exec(ref);
  if (!m) return false;
  const a = parseCellName(m[1]);
  const b = m[2] ? parseCellName(m[2]) : a;
  if (!a || !b) return false;
  if (sheetId !== app.sheet) { app.editing = null; app.sheet = sheetId; }
  app.sel = { r1: Math.min(a.row, b.row), r2: Math.max(a.row, b.row), c1: Math.min(a.col, b.col), c2: Math.max(a.col, b.col), ar: a.row, ac: a.col };
  app.focusEnd = { r: b.row, c: b.col };
  app.emit();
  return true;
}
