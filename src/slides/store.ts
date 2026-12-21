// The deck controller: state, selection, undo/redo and the command surface. Command groups live in
// deckio.ts, commands.ts, textedit.ts and linkops.ts; React reads the store through useSyncExternalStore.
import type { DeckRecord } from './db';
import { Deck, El, Slide, validDeck, text, W, H } from './model';
import { Flat, toFlat, slice } from './text';
import { getDeck, listDecks } from './db';
import { sameChart, sameTable } from './linked';
import type { ChartSnap, TableSnap, Link } from './model';
import { dossierDeck } from './dossier';
import { init as init_, reloadFromStorage as reloadFromStorage_, fork as fork_, makeCopy as makeCopy_, newDeck as newDeck_, flush as flush_ } from './deckio';
import { addShapeAt as addShapeAt_, addShape as addShape_, remove as remove_, duplicate as duplicate_, nudge as nudge_, order as order_, set as set_, addSlide as addSlide_, dupSlide as dupSlide_, delSlide as delSlide_, moveSlide as moveSlide_ } from './commands';
import { startEdit as startEdit_, stopEdit as stopEdit_, caret as caret_, replace as replace_, deleteDir as deleteDir_, toggle as toggle_, clipboard as clipboard_, type as type_ } from './textedit';
import { refreshLinks as refreshLinks_, updateLinked as updateLinked_, insertLinked as insertLinked_ } from './linkops';

export interface Edit { id: string; a: number; f: number; compose: string | null; pending: number | null; fresh?: boolean }
export interface Entry { label: string; before: string; after: string; cur: number; curAfter: number; edit: Edit | null; editAfter: Edit | null; merge?: string; t: number }
export type Live = { ok: true; chart?: ChartSnap; table?: TableSnap; stale: boolean } | { ok: false; error: string };

export const ORIGINAL = 'dossier';

export class DeckStore {
  deck: Deck = dossierDeck();
  id = ORIGINAL;
  mode: 'loading' | 'ready' | 'missing' = 'loading';
  cur = 0;
  sel = new Set<string>();
  editing: Edit | null = null;
  undoStack: Entry[] = [];
  redoStack: Entry[] = [];
  save: 'idle' | 'saving' | 'saved' | 'error' = 'idle';
  saveError = '';
  otherTab = false;
  toast: { id: number; text: string } | null = null;
  present: number | null = null;
  explode = false;
  drawTool: 'rect' | 'ellipse' | 'text' | null = null; // armed by the toolbar: the next drag on the slide draws this shape
  live = new Map<string, Live>();
  linkError = '';
  dialog: 'shortcuts' | 'link' | 'open' | null = null;
  decks: DeckRecord[] = [];
  version = 0;
  /** /?scratch: the /proof page drives this copy of the editor; nothing is saved to IndexedDB */
  scratch = typeof location !== 'undefined' && new URLSearchParams(location.search).has('scratch');
  listeners = new Set<() => void>();
  timer: ReturnType<typeof setTimeout> | null = null;
  dirty = false;

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  getVersion = () => this.version;
  emit() { this.version++; for (const l of this.listeners) l(); }

  get isOriginal() { return this.id === ORIGINAL; }
  get slide(): Slide { return this.deck.slides[this.cur]; }
  el(id: string | null | undefined): El | undefined { return id ? this.slide.els.find((e) => e.id === id) : undefined; }
  get selected(): El[] { return this.slide.els.filter((e) => this.sel.has(e.id)); }

  async init(path: string, hash: string) { return init_(this, path, hash); }

  async otherTabSaved() {
    if (this.dirty || this.editing) { this.otherTab = true; this.emit(); return; }
    const r = await getDeck(this.id).catch(() => undefined);
    if (r && validDeck(r.deck)) { this.deck = r.deck; this.cur = Math.min(this.cur, this.deck.slides.length - 1); this.sel = new Set([...this.sel].filter((i) => this.el(i))); this.emit(); }
  }
  async reloadFromStorage() { return reloadFromStorage_(this); }
  keepMine() { this.otherTab = false; this.dirty = true; this.flush(); this.emit(); }

  // ---------- history ----------
  /** Runs fn on the deck and records one undo step (merged with the last when merge keys match). */
  change(label: string, fn: (d: Deck) => void, o: { merge?: string; editAfter?: Edit | null } = {}): boolean {
    const before = JSON.stringify(this.deck), cur = this.cur, edit = this.editing && { ...this.editing, compose: null };
    fn(this.deck);
    const after = JSON.stringify(this.deck);
    if (o.editAfter !== undefined) this.editing = o.editAfter;
    if (before === after) { this.emit(); return false; }
    const last = this.undoStack[this.undoStack.length - 1], now = Date.now();
    const editAfter = this.editing && { ...this.editing, compose: null };
    if (o.merge && last && last.merge === o.merge && now - last.t < 1500 && !this.redoStack.length) {
      last.after = after; last.t = now; last.editAfter = editAfter; last.curAfter = this.cur;
    } else {
      this.undoStack.push({ label, before, after, cur, curAfter: this.cur, edit, editAfter, merge: o.merge, t: now });
      if (this.undoStack.length > 300) this.undoStack.shift();
    }
    this.redoStack = [];
    this.changed();
    return true;
  }
  /** For drags: take a snapshot at mousedown, mutate freely, then record once at mouseup. */
  gestureStart() { return JSON.stringify(this.deck); }
  gestureEnd(label: string, before: string) {
    const after = JSON.stringify(this.deck);
    if (after === before) { this.emit(); return; }
    this.undoStack.push({ label, before, after, cur: this.cur, curAfter: this.cur, edit: null, editAfter: null, t: Date.now() });
    this.redoStack = [];
    this.changed();
  }
  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }
  undo() {
    const e = this.undoStack.pop(); if (!e) return this.say('Nothing to undo');
    this.redoStack.push(e);
    this.restore(e.before, e.cur, e.edit);
    this.say('Undid: ' + e.label);
  }
  redo() {
    const e = this.redoStack.pop(); if (!e) return this.say('Nothing to redo');
    this.undoStack.push(e);
    this.restore(e.after, e.curAfter, e.editAfter);
    this.say('Redid: ' + e.label);
  }
  restore(json: string, cur: number, edit: Edit | null) {
    this.deck = JSON.parse(json);
    this.cur = Math.max(0, Math.min(cur, this.deck.slides.length - 1));
    this.editing = edit && this.el(edit.id) ? { ...edit, compose: null } : null;
    this.sel = this.editing ? new Set([this.editing.id]) : new Set([...this.sel].filter((i) => this.el(i)));
    if (this.editing) { const L = toFlat(this.el(this.editing.id)!.paras).s.length; this.editing.a = Math.min(this.editing.a, L); this.editing.f = Math.min(this.editing.f, L); }
    // an undone Update makes the object stale again (and a redone one fresh): compare with the last values read
    for (const s of this.deck.slides) for (const e of s.els) {
      const v = this.live.get(e.id); if (!v || !v.ok) continue;
      v.stale = v.chart ? !sameChart(v.chart, e.chart) : v.table ? !sameTable(v.table, e.table) : false;
    }
    this.changed();
  }

  /** grows a text box to fit its text (part of the typing step, so no undo entry of its own) */
  fitHeight(id: string, h: number) {
    const e = this.el(id); if (!e || this.isOriginal) return;
    const nh = Math.min(h, H - e.y);
    if (nh <= e.h) return;
    e.h = nh; this.changed();
  }

  // ---------- saving ----------
  changed() {
    this.dirty = true;
    if (this.isOriginal) this.fork(false);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 400);
    this.emit();
  }
  fork(explicit: boolean) { return fork_(this, explicit); }
  makeCopy() { return makeCopy_(this); }
  newDeck() { return newDeck_(this); }
  hasUnsaved() { return this.dirty; }
  async flush() { return flush_(this); }
  async openList() { this.decks = await listDecks().catch(() => []); this.dialog = 'open'; this.emit(); }

  // ---------- messages ----------
  toastTimer: ReturnType<typeof setTimeout> | null = null;
  say(text: string, ms = 2400) {
    this.toast = { id: (this.toast?.id ?? 0) + 1, text };
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toast = null; this.emit(); }, ms);
    this.emit();
  }

  // ---------- navigation and selection ----------
  go(i: number) {
    if (i < 0 || i >= this.deck.slides.length) return;
    this.stopEdit();
    this.cur = i; this.sel.clear();
    history.replaceState(null, '', location.pathname + '#slide=' + (i + 1));
    this.emit();
  }
  select(ids: string[]) { this.sel = new Set(ids); this.emit(); }

  // ---------- element commands ----------
  add(e: El) { this.stopEdit(); this.change('Insert ' + (e.type === 'text' ? 'text box' : e.type), (d) => d.slides[this.cur].els.push(e)); this.sel = new Set([e.id]); this.emit(); }
  addText() { const e = text(330, 230, 300, 56, [[{ t: '' }]], { size: 20 }); this.add(e); this.startEdit(e.id, 0, true); }
  addShapeAt(t: 'rect' | 'ellipse' | 'text', x: number, y: number, w: number, h: number) { return addShapeAt_(this, t, x, y, w, h); }
  addShape(t: 'rect' | 'ellipse') { return addShape_(this, t); }
  remove() { return remove_(this); }
  duplicate() { return duplicate_(this); }
  nudge(dx: number, dy: number) { return nudge_(this, dx, dy); }
  order(dir: 1 | -1 | 'front' | 'back') { return order_(this, dir); }
  set(props: Partial<El>, label = 'Format') { return set_(this, props, label); }
  setBg(bg: string) { this.change('Background', (d) => { d.slides[this.cur].bg = bg; }); }
  setTitle(t: string) { const v = t.trim() || 'Untitled presentation'; this.change('Rename', (d) => { d.title = v; }); }

  addSlide() { return addSlide_(this); }
  dupSlide() { return dupSlide_(this); }
  delSlide() { return delSlide_(this); }
  moveSlide(from: number, to: number) { return moveSlide_(this, from, to); }

  startEdit(id: string, pos?: number, fresh = false) { return startEdit_(this, id, pos, fresh); }
  stopEdit() { return stopEdit_(this); }
  flat(): Flat { const e = this.editing && this.el(this.editing.id); return e ? toFlat(e.paras) : { s: '', m: [] }; }
  range(): [number, number] { const ed = this.editing!; return [Math.min(ed.a, ed.f), Math.max(ed.a, ed.f)]; }
  caret(a: number, f = a, keepPending = false) { return caret_(this, a, f, keepPending); }
  replace(ins: Flat, label: string, merge?: string) { return replace_(this, ins, label, merge); }
  type(t: string) { return type_(this, t); }
  insertFlat(ins: Flat, label = 'Paste') { this.replace(ins, label); }
  newParagraph() { const ed = this.editing; if (!ed) return; this.replace({ s: '\n', m: [0] }, 'New paragraph'); }
  deleteDir(dir: -1 | 1, word = false) { return deleteDir_(this, dir, word); }
  toggle(bit: number, label: string) { return toggle_(this, bit, label); }
  selectedFlat(): Flat { const [a, b] = this.range(); return slice(this.flat(), a, b); }
  clipboard(): { plain: string; html: string } | null { return clipboard_(this); }
  setCompose(t: string | null) { if (this.editing) { this.editing = { ...this.editing, compose: t || null }; this.emit(); } }

  async refreshLinks(reload: boolean) { return refreshLinks_(this, reload); }
  staleCount() { let n = 0; for (const v of this.live.values()) if (v.ok && v.stale) n++; return n; }
  updateLinked(ids?: string[]) { return updateLinked_(this, ids); }
  async insertLinked(kind: 'chart' | 'table', link: Link): Promise<string | null> { return insertLinked_(this, kind, link); }
}

export const store = new DeckStore();
// read-only handle for the browser test suites (tests/e2e) and the curious
if (typeof window !== 'undefined') (window as unknown as { __slides: DeckStore }).__slides = store;
export { W, H };
