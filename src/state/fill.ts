// The fill handle and Ctrl+D: number and text series, formulas shifted per cell.
import { Raw } from '../engine/workbook';
import { localKey } from '../engine/address';
import type { Style } from '../engine/format';
import type { App } from './app';
import { shiftFormula } from './cells';

// ---------- fill handle ----------
export function setFillPreview(app: App, r: number, c: number) {
  const s = app.sel;
  // extend along the axis with the larger distance, like the original
  const dDown = r - s.r2, dUp = s.r1 - r, dRight = c - s.c2, dLeft = s.c1 - c;
  const vert = Math.max(dDown, dUp), horiz = Math.max(dRight, dLeft);
  if (vert <= 0 && horiz <= 0) app.fill = null;
  else if (vert >= horiz) app.fill = dDown > 0 ? { r1: s.r1, c1: s.c1, r2: r, c2: s.c2 } : { r1: r, c1: s.c1, r2: s.r2, c2: s.c2 };
  else app.fill = dRight > 0 ? { r1: s.r1, c1: s.c1, r2: s.r2, c2: c } : { r1: s.r1, c1: c, r2: s.r2, c2: s.c2 };
  app.emit();
}

export function applyFill(app: App) {
  const f = app.fill;
  app.fill = null;
  if (!f) return app.emit();
  const s = app.sel;
  const items: [number, number, Raw | null][] = [];
  const vertical = f.c1 === s.c1 && f.c2 === s.c2;
  const srcLen = vertical ? s.r2 - s.r1 + 1 : s.c2 - s.c1 + 1;
  const lanes = vertical ? s.c2 - s.c1 + 1 : s.r2 - s.r1 + 1;
  const styleItems: [number, Style | undefined, Style | undefined][] = [];
  const u = app.doc.sheetUi(app.sheet);
  for (let lane = 0; lane < lanes; lane++) {
    const src: (Raw | null)[] = [];
    for (let i = 0; i < srcLen; i++) src.push(vertical ? app.raw(s.r1 + i, s.c1 + lane) : app.raw(s.r1 + lane, s.c1 + i));
    const nums = src.map((v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)) ? Number(v) : null));
    const series = !app.copyOnly && srcLen >= 2 && nums.every((n) => n !== null);
    const step = series ? (nums[srcLen - 1]! - nums[0]!) / (srcLen - 1) : 0;
    // "Item 1" continues as "Item 2", "Item 3" (same text, trailing whole number, even step)
    const tm = src.map((v) => (typeof v === 'string' && !v.startsWith('=') ? /^(.*?\D)(\d+)$/.exec(v) : null));
    const tSteps = tm.every((m) => m && m[1] === tm[0]![1]) ? (srcLen === 1 ? 1 : (Number(tm[srcLen - 1]![2]) - Number(tm[0]![2])) / (srcLen - 1)) : NaN;
    const textSeries = !app.copyOnly && !series && Number.isInteger(tSteps) && tSteps !== 0;
    const start = vertical ? f.r1 : f.c1, end = vertical ? f.r2 : f.c2;
    const srcStart = vertical ? s.r1 : s.c1, srcEnd = vertical ? s.r2 : s.c2;
    for (let p = start; p <= end; p++) {
      if (p >= srcStart && p <= srcEnd) continue;
      const off = p - srcStart;
      const idx = ((off % srcLen) + srcLen) % srcLen;
      const from = srcStart + idx;
      let raw: Raw | null = src[idx];
      if (series) raw = Number((nums[0]! + step * off).toPrecision(15));
      else if (textSeries) { const n = Number(tm[0]![2]) + tSteps * off; raw = n >= 0 ? tm[0]![1] + n : src[idx]; }
      else if (raw !== null) raw = vertical ? shiftFormula(raw, p - from, 0) : shiftFormula(raw, 0, p - from);
      const r = vertical ? p : s.r1 + lane, c = vertical ? s.c1 + lane : p;
      items.push([r, c, raw]);
      const k = localKey(r, c);
      const srcStyle = vertical ? app.style(from, c) : app.style(r, from);
      styleItems.push([k, u.styles.get(k), srcStyle]);
    }
  }
  app.applyCells(app.sheet, items, 'Fill', [{ k: 'styles', sheet: app.sheet, items: styleItems }]);
  app.sel = { ...s, r1: f.r1, c1: f.c1, r2: f.r2, c2: f.c2 };
  app.emit();
}

/** Ctrl+D: copy the top row of the selection down through it. */
export function fillDown(app: App) {
  const s = app.sel;
  if (s.r1 === s.r2) {
    if (s.r1 === 0) return;
    app.sel = { ...s, r1: s.r1 - 1, ar: s.r1 - 1 };
    app.fill = { r1: s.r1 - 1, c1: s.c1, r2: s.r2, c2: s.c2 };
    app.sel = { ...app.sel, r2: s.r1 - 1 };
  } else {
    app.fill = { r1: s.r1, c1: s.c1, r2: s.r2, c2: s.c2 };
    app.sel = { ...s, r2: s.r1 };
  }
  app.applyFillCopy();
}

/** like applyFill but always copies (no number series) */
export function applyFillCopy(app: App) {
  app.copyOnly = true;
  try { app.applyFill(); } finally { app.copyOnly = false; }
}
