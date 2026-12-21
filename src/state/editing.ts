// Cell editing: start, point mode, commit (with typed numbers and auto-closed parentheses).
import { Patch } from './history';
import { Raw } from '../engine/workbook';
import { localKey, quoteSheetName } from '../engine/address';
import { canPoint } from '../ui/formulaText';
import { parseTyped } from '../engine/values';
import type { App } from './app';
import { rawToText, cellLabel, rangeLabel } from './cells';

// ---------- editing ----------
export function startEdit(app: App, source: 'cell' | 'bar', text?: string) {
  const { ar, ac } = app.sel;
  app.editing = { sheet: app.sheet, r: ar, c: ac, text: text ?? rawToText(app.raw(ar, ac)), source, fresh: text !== undefined };
  app.pointRef = null;
  app.caret = app.editing.text.length;
  app.pendingCaret = app.caret;
  app.emit();
}

/** Point mode: while a formula is typed, clicking a cell inserts its reference. Returns true when it did. */
export function pointAt(app: App, ra: number, ca: number, rb = ra, cb = ca): boolean {
  const e = app.editing;
  if (!e) return false;
  const text = e.text, caret = Math.min(app.caret, text.length);
  let start: number, end: number;
  if (app.pointRef && caret === app.pointRef.end) ({ start, end } = app.pointRef);
  else if (canPoint(text, caret)) start = end = caret;
  else return false;
  let ref = rangeLabel({ r1: Math.min(ra, rb), c1: Math.min(ca, cb), r2: Math.max(ra, rb), c2: Math.max(ca, cb) });
  if (app.sheet !== e.sheet) ref = quoteSheetName(app.doc.wb.sheet(app.sheet)!.name) + '!' + ref;
  app.editing = { ...e, text: text.slice(0, start) + ref + text.slice(end) };
  app.pointRef = { start, end: start + ref.length, r: ra, c: ca };
  app.pendingCaret = app.caret = start + ref.length;
  app.emit();
  return true;
}

export function updateEdit(app: App, text: string) {
  if (!app.editing) return;
  app.pointRef = null;
  app.editing = { ...app.editing, text };
  app.emit();
}

export function cancelEdit(app: App) {
  app.editing = null;
  app.emit();
}

export function commitEdit(app: App, dr = 0, dc = 0) {
  const e = app.editing;
  if (!e) return;
  app.editing = null;
  let text = e.text;
  // close unbalanced parentheses like the original does
  if (text.startsWith('=')) {
    let depth = 0, inStr = false;
    for (const ch of text) { if (ch === '"') inStr = !inStr; else if (!inStr && ch === '(') depth++; else if (!inStr && ch === ')') depth--; }
    if (depth > 0 && !inStr) text += ')'.repeat(depth);
  }
  const before = app.raw(e.r, e.c, e.sheet);
  let after: Raw | null = text === '' ? null : text;
  const extra: Patch[] = [];
  // "$5", "1,200" and "10%" become numbers with a matching format, unless the cell already has one
  const typed = text.startsWith('=') || text.startsWith("'") ? null : parseTyped(text);
  if (typed) {
    const k = localKey(e.r, e.c);
    const st = app.doc.sheetUi(e.sheet).styles.get(k);
    after = typed.fmt === 'percent' ? text.trim() : String(typed.n);
    if (!st?.fmt || st.fmt === 'auto') extra.push({ k: 'styles', sheet: e.sheet, items: [[k, st, { ...st, fmt: typed.fmt, dec: typed.dec }]] });
  }
  if (rawToText(before) !== rawToText(after) || extra.length) app.applyCells(e.sheet, [[e.r, e.c, after]], 'Edit ' + cellLabel(e.r, e.c), extra);
  if (app.sheet !== e.sheet) app.sheet = e.sheet;
  if (dr || dc) app.advance(dr, dc); else app.emit();
}
