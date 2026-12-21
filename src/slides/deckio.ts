// Loading and saving decks: IndexedDB, fork-on-first-edit of the original dossier, the two-tab rule.
import { uid, clone, validDeck, text, para } from './model';
import { getDeck, putDeck, announce, onOtherTab } from './db';
import { onSheetsSaved } from './linked';
import type { DeckStore } from './store';
import { ORIGINAL } from './store';

// ---------- loading ----------
export async function init(st: DeckStore, path: string, hash: string) {
  const m = /^\/d\/([a-z0-9]{4,20})$/.exec(path);
  if (m) {
    try {
      const r = await getDeck(m[1]);
      if (r && validDeck(r.deck)) { st.deck = r.deck; st.id = r.id; }
      else { st.mode = 'missing'; st.emit(); return; }
    } catch (e) { st.saveError = (e as Error).message; st.save = 'error'; }
  }
  const n = parseInt(hash.replace(/^#(slide=)?/, ''), 10);
  if (n >= 1 && n <= st.deck.slides.length) st.cur = n - 1;
  st.mode = 'ready';
  st.emit();
  onOtherTab((id) => { if (id === st.id) st.otherTabSaved(); });
  onSheetsSaved(() => st.refreshLinks(true));
  st.refreshLinks(false);
}

export async function reloadFromStorage(st: DeckStore) {
  const r = await getDeck(st.id).catch(() => undefined);
  if (r && validDeck(r.deck)) { st.deck = r.deck; st.editing = null; st.sel.clear(); st.cur = Math.min(st.cur, st.deck.slides.length - 1); st.undoStack = []; st.redoStack = []; }
  st.otherTab = false; st.dirty = false; st.emit();
}

export function fork(st: DeckStore, explicit: boolean) {
  const from = st.id;
  st.id = uid();
  history.pushState(null, '', '/d/' + st.id + location.hash); // Back returns to the original
  st.say(explicit ? 'Copy made. The original is unchanged.' : 'You are now editing your own copy. The original dossier is unchanged.', 5000);
  void from;
}

export function makeCopy(st: DeckStore) {
  const d = clone(st.deck);
  st.deck = d; st.undoStack = []; st.redoStack = [];
  if (!st.isOriginal) st.deck.title = 'Copy of ' + st.deck.title;
  st.fork(true);
  st.dirty = true; st.flush(); st.emit();
}

export function newDeck(st: DeckStore) {
  st.stopEdit();
  st.deck = { v: 1, title: 'Untitled presentation', slides: [{ id: uid(), bg: '#ffffff', els: [text(80, 180, 800, 90, [para('', { b: true })], { size: 44, align: 'center', ph: 'Click to add title' }), text(80, 290, 800, 50, [para('')], { size: 22, color: '#59636e', align: 'center', ph: 'Click to add subtitle' })] }] };
  st.cur = 0; st.sel.clear(); st.undoStack = []; st.redoStack = [];
  st.id = uid(); history.pushState(null, '', '/d/' + st.id);
  st.dirty = true; st.flush(); st.refreshLinks(false); st.emit();
}

export async function flush(st: DeckStore) {
  if (st.scratch) { st.dirty = false; return; }
  if (st.timer) { clearTimeout(st.timer); st.timer = null; }
  if (!st.dirty || st.isOriginal || st.otherTab) return;
  st.dirty = false; st.save = 'saving'; st.emit();
  const savedAt = Date.now();
  try {
    await putDeck({ id: st.id, deck: st.deck, savedAt, from: ORIGINAL });
    announce(st.id, savedAt);
    if (!st.dirty) st.save = 'saved';
  } catch (e) {
    st.dirty = true; st.save = 'error';
    st.saveError = 'Not saved: ' + ((e as Error).message || 'storage failed') + '. Your changes stay in this tab; export a PDF to keep them.';
  }
  st.emit();
}
