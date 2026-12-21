// The app controller: state, history and the command surface React calls. Each group of commands lives in its own file:
// selection, editing, clipboard, fill, sheets, formatting, lifecycle.
import { Doc } from './doc';
import { History, Entry, Patch, Sel } from './history';
import { Raw, RecalcStats } from '../engine/workbook';
import { MAX_ROWS, MAX_COLS } from '../engine/address';
import type { Style } from '../engine/format';
import { rangeLabel } from './cells';
import { goTo as goTo_, advance as advance_, move as move_, jumpTarget as jumpTarget_, filled as filled_, selectRow as selectRow_, selectColumn as selectColumn_, selectAll as selectAll_, select as select_ } from './selection';
import { commitEdit as commitEdit_, cancelEdit as cancelEdit_, updateEdit as updateEdit_, pointAt as pointAt_, startEdit as startEdit_ } from './editing';
import { paste as paste_, copyText as copyText_ } from './clipboard';
import { applyFillCopy as applyFillCopy_, fillDown as fillDown_, applyFill as applyFill_, setFillPreview as setFillPreview_ } from './fill';
import { setTitle as setTitle_, deleteSheet as deleteSheet_, renameSheet as renameSheet_, addSheet as addSheet_, switchSheet as switchSheet_ } from './sheets';
import { resizeColumn as resizeColumn_, bumpDecimals as bumpDecimals_, toggle as toggle_, style as style_, setStyle as setStyle_, cellsIn as cellsIn_, clearSelection as clearSelection_ } from './formatting';
import { replayStash as replayStash_, stash as stash_, flush as flush_, resetDemo as resetDemo_, init as init_ } from './lifecycle';

export interface Editing { sheet: number; r: number; c: number; text: string; source: 'cell' | 'bar'; fresh: boolean }
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';
interface Clip { sheet: number; r1: number; c1: number; r2: number; c2: number; cut: boolean; raws: (Raw | null)[][]; styles: (Style | undefined)[][]; text: string }

export class App {
  doc = new Doc();
  history = new History();
  mode: 'loading' | 'ready' | 'error' = 'loading';
  loadError = '';
  sheet = 1;
  sel: Sel = { r1: 0, c1: 0, r2: 0, c2: 0, ar: 0, ac: 0 };
  editing: Editing | null = null;
  save: SaveState = 'idle';
  saveError = '';
  otherTabChanged = false;
  recalc: RecalcStats = { recomputed: 0, ms: 0, cycles: 0 };
  /** 'open' while the status bar shows the first full calculation */
  recalcKind: 'open' | 'edit' = 'open';
  toast: { id: number; text: string } | null = null;
  dialog: 'shortcuts' | 'about' | null = null;
  fill: { r1: number; c1: number; r2: number; c2: number } | null = null;
  clip: Clip | null = null;
  version = 0;
  /** where the formula input should put its caret after a programmatic change */
  pendingCaret: number | null = null;
  /** the reference inserted by the last click in point mode (replaced by the next click or drag) */
  pointRef: { start: number; end: number; r: number; c: number } | null = null;
  /** set by the grid: moves keyboard focus back to the sheet */
  focusGrid: () => void = () => {};
  listeners = new Set<() => void>();
  saveTimer: ReturnType<typeof setTimeout> | null = null;
  // cell writes not yet in IndexedDB: kept so a reload or close in the save window cannot lose them (see stash)
  journal: [sheet: number, row: number, col: number, raw: Raw | null][] = [];
  base = 0; // savedAt of the copy in IndexedDB that the journal applies to
  dirtySince = 0;

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getVersion = () => this.version;
  emit() { this.version++; this.listeners.forEach((f) => f()); }

  // ---------- loading ----------
  inited = false;
  async init() { return init_(this); }

  async resetDemo() { return resetDemo_(this); }

  // ---------- saving ----------
  changed() {
    // the cell writes since the last save go to localStorage at once, so a reload in the next moment cannot lose them
    // (pagehide alone is not enough: WebKit can reload without firing it in time)
    this.stash();
    if (!this.dirtySince) this.dirtySince = Date.now();
    if (this.save !== 'error') this.save = 'saving';
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 400);
    this.emit();
  }

  /** "Keep this one" on the two-tab banner: this tab's copy wins and saving resumes. */
  keepThisCopy() {
    this.otherTabChanged = false;
    if (this.pausedWrite) { this.pausedWrite = false; void this.flush(); } else this.emit();
  }
  pausedWrite = false;

  async flush() { return flush_(this); }

  stash() { return stash_(this); }
  replayStash() { return replayStash_(this); }

  hasUnsaved() { return this.save === 'saving' || this.saveTimer !== null; }

  notify(text: string) {
    const id = Date.now();
    this.toast = { id, text };
    setTimeout(() => { if (this.toast?.id === id) { this.toast = null; this.emit(); } }, 3200);
    this.emit();
  }

  // ---------- geometry ----------
  rowCount(sheet = this.sheet) { return Math.min(MAX_ROWS, Math.max(1000, this.doc.wb.extent(sheet).rows + 101)); }
  colCount(sheet = this.sheet) { return Math.min(MAX_COLS, Math.max(26, this.doc.wb.extent(sheet).cols + 6)); }

  raw(r: number, c: number, sheet = this.sheet): Raw | null {
    return this.doc.wb.get(sheet, r, c)?.raw ?? null;
  }

  select(r: number, c: number, extend = false) { return select_(this, r, c, extend); }

  /** the moving end of a shift-selection */
  focusEnd = { r: 0, c: 0 };

  selectAll() { return selectAll_(this); }
  selectColumn(c: number, extend = false) { return selectColumn_(this, c, extend); }
  selectRow(r: number, extend = false) { return selectRow_(this, r, extend); }

  filled(r: number, c: number) { return filled_(this, r, c); }

  jumpTarget(r: number, c: number, dr: number, dc: number): [number, number] { return jumpTarget_(this, r, c, dr, dc); }

  move(dr: number, dc: number, extend: boolean, jump: boolean) { return move_(this, dr, dc, extend, jump); }

  advance(dr: number, dc: number) { return advance_(this, dr, dc); }

  goTo(ref: string): boolean { return goTo_(this, ref); }

  startEdit(source: 'cell' | 'bar', text?: string) { return startEdit_(this, source, text); }
  /** caret position in the active formula input (kept without re-rendering) */
  caret = 0;

  pointAt(ra: number, ca: number, rb = ra, cb = ca): boolean { return pointAt_(this, ra, ca, rb, cb); }

  updateEdit(text: string) { return updateEdit_(this, text); }
  cancelEdit() { return cancelEdit_(this); }
  commitEdit(dr = 0, dc = 0) { return commitEdit_(this, dr, dc); }

  // ---------- commands with history ----------
  entry(label: string, patches: Patch[], selAfter = this.sel, sheetAfter = this.sheet, selBefore = this.sel, sheetBefore = this.sheet): Entry {
    return { label, patches, selBefore, selAfter, sheetBefore, sheetAfter };
  }

  /** Writes cells, records undo, recalculates. items: [row, col, raw|null] */
  applyCells(sheet: number, items: [number, number, Raw | null][], label: string, extra: Patch[] = []) {
    const patch: Patch = { k: 'cells', sheet, items: items.map(([r, c, raw]) => [r, c, this.raw(r, c, sheet), raw]) };
    patch.items = patch.items.filter(([, , b, a]) => b !== a);
    if (!patch.items.length && !extra.length) return;
    this.history.push(this.entry(label, [patch, ...extra]));
    this.applyPatch(patch, false);
    for (const p of extra) this.applyPatch(p, false);
    this.changed();
  }

  applyPatch(p: Patch, undo: boolean) {
    const wb = this.doc.wb;
    switch (p.k) {
      case 'cells': {
        for (const [row, col, b, a] of p.items) this.journal.push([p.sheet, row, col, undo ? b : a]);
        const stats = wb.set(p.items.map(([row, col, b, a]) => ({ sheet: p.sheet, row, col, raw: undo ? b : a })));
        this.recalc = stats;
        this.recalcKind = 'edit';
        break;
      }
      case 'styles': {
        const u = this.doc.sheetUi(p.sheet);
        for (const [k, b, a] of p.items) { const v = undo ? b : a; if (v && Object.keys(v).length) u.styles.set(k, v); else u.styles.delete(k); }
        break;
      }
      case 'width': {
        const u = this.doc.sheetUi(p.sheet);
        const v = undo ? p.before : p.after;
        if (v === undefined) u.widths.delete(p.col); else u.widths.set(p.col, v);
        break;
      }
      case 'sheetAdd':
        if (undo) wb.deleteSheet(p.id);
        else wb.restoreSheet({ id: p.id, name: p.name, index: p.index, cells: [] });
        this.recalc = wb.lastStats;
        break;
      case 'sheetDelete':
        if (undo) {
          wb.restoreSheet({ ...p.data, index: p.index });
          this.doc.ui.set(p.data.id, { styles: new Map(p.data.styles), widths: new Map(p.data.widths) });
        } else wb.deleteSheet(p.data.id);
        this.recalc = wb.lastStats;
        break;
      case 'sheetRename':
        wb.renameSheet(p.id, undo ? p.before : p.after);
        this.recalc = wb.lastStats;
        break;
      case 'title':
        this.doc.title = undo ? p.before : p.after;
        break;
    }
  }

  undo() {
    if (this.editing) this.cancelEdit();
    const e = this.history.undoStack.pop();
    if (!e) return;
    for (const p of [...e.patches].reverse()) this.applyPatch(p, true);
    this.history.redoStack.push(e);
    this.sheet = this.doc.wb.sheet(e.sheetBefore) ? e.sheetBefore : this.doc.wb.sheets[0].id;
    this.sel = e.selBefore;
    this.focusEnd = { r: e.selBefore.ar, c: e.selBefore.ac };
    this.notify('Undid: ' + e.label);
    this.changed();
  }

  redo() {
    if (this.editing) this.cancelEdit();
    const e = this.history.redoStack.pop();
    if (!e) return;
    for (const p of e.patches) this.applyPatch(p, false);
    this.history.undoStack.push(e);
    this.sheet = this.doc.wb.sheet(e.sheetAfter) ? e.sheetAfter : this.doc.wb.sheets[0].id;
    this.sel = e.selAfter;
    this.notify('Redid: ' + e.label);
    this.changed();
  }

  clearSelection() { return clearSelection_(this); }

  cellsIn(s: Sel): [number, Raw][] { return cellsIn_(this, s); }

  setStyle(change: Partial<Style> | ((st: Style | undefined) => Partial<Style>), label: string) { return setStyle_(this, change, label); }

  style(r: number, c: number, sheet = this.sheet): Style | undefined { return style_(this, r, c, sheet); }

  toggle(key: 'b' | 'i' | 's', label: string) { return toggle_(this, key, label); }

  bumpDecimals(delta: number) { return bumpDecimals_(this, delta); }

  resizeColumn(col: number, width: number) { return resizeColumn_(this, col, width); }

  copyText(cut: boolean): string { return copyText_(this, cut); }

  paste(text: string) { return paste_(this, text); }

  setFillPreview(r: number, c: number) { return setFillPreview_(this, r, c); }

  applyFill() { return applyFill_(this); }

  fillDown() { return fillDown_(this); }

  applyFillCopy() { return applyFillCopy_(this); }
  copyOnly = false;

  switchSheet(id: number) { return switchSheet_(this, id); }

  addSheet() { return addSheet_(this); }

  renameSheet(id: number, name: string): string | null { return renameSheet_(this, id, name); }

  deleteSheet(id: number) { return deleteSheet_(this, id); }

  setTitle(t: string) { return setTitle_(this, t); }
}

export { shiftFormula, rawToText, parseTsv, cellLabel, rangeLabel } from './cells';

export const app = new App();
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __app: App }).__app = app;
