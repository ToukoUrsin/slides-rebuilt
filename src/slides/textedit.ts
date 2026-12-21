// Text editing on the flat model: caret, typing, word and grapheme deletes, marks, copy.
import { Flat, toFlat, fromFlat, splice, plainFlat, markAt, toggleMark, prevChar, nextChar, prevWord, nextWord, plainText, toHtml } from './text';
import type { DeckStore } from './store';

// ---------- text editing ----------
export function startEdit(st: DeckStore, id: string, pos?: number, fresh = false) {
  const e = st.el(id); if (!e) return;
  const L = toFlat(e.paras).s.length, p = pos === undefined ? L : Math.max(0, Math.min(L, pos));
  st.editing = { id, a: p, f: p, compose: null, pending: null, fresh };
  st.sel = new Set([id]);
  st.emit();
}

export function stopEdit(st: DeckStore) {
  const ed = st.editing; if (!ed) return;
  st.editing = null;
  const e = st.el(ed.id);
  if (e && e.type === 'text' && ed.fresh && !plainText(e.paras).trim()) {
    // an empty new text box goes away, as in the reference; the insert step is undone with it
    const last = st.undoStack[st.undoStack.length - 1];
    if (last && last.label === 'Insert text box') { st.undoStack.pop(); st.deck = JSON.parse(last.before); st.changed(); }
    st.sel.clear();
  }
  st.emit();
}

export function caret(st: DeckStore, a: number, f = a, keepPending = false) {
  if (!st.editing) return;
  st.editing = { ...st.editing, a, f, pending: keepPending ? st.editing.pending : null };
  st.emit();
}

/** Replaces the selection with ins and puts the caret after it. */
export function replace(st: DeckStore, ins: Flat, label: string, merge?: string) {
  const ed = st.editing; if (!ed) return;
  const f = st.flat(), [a, b] = st.range();
  if (ins.s.length + f.s.length - (b - a) > 100000) { st.say('A text box holds up to 100,000 characters'); return; }
  const nf = splice(f, a, b, ins), p = a + ins.s.length;
  const id = ed.id;
  st.change(label, (d) => { const e = d.slides[st.cur].els.find((x) => x.id === id); if (e) e.paras = fromFlat(nf); }, { merge, editAfter: { ...ed, a: p, f: p, compose: null, pending: null } });
}

export function type(st: DeckStore, t: string) {
  const ed = st.editing; if (!ed || !t) return;
  const f = st.flat(), [a] = st.range();
  const mark = ed.a === ed.f && ed.pending !== null ? ed.pending : markAt(f, a);
  st.replace(plainFlat(t, mark), 'Typing', (/\s/.test(t) && t.length === 1 ? 'type-space:' : 'type:') + ed.id);
}

export function deleteDir(st: DeckStore, dir: -1 | 1, word = false) {
  const ed = st.editing; if (!ed) return;
  const f = st.flat();
  let [a, b] = st.range();
  if (a === b) {
    if (dir < 0) a = word ? prevWord(f.s, a) : prevChar(f.s, a);
    else b = word ? nextWord(f.s, b) : nextChar(f.s, b);
    if (a === b) return;
  }
  const nf = splice(f, a, b, { s: '', m: [] }), id = ed.id;
  st.change('Delete text', (d) => { const e = d.slides[st.cur].els.find((x) => x.id === id); if (e) e.paras = fromFlat(nf); }, { merge: 'del:' + id, editAfter: { ...ed, a, f: a, compose: null, pending: null } });
}

export function toggle(st: DeckStore, bit: number, label: string) {
  const ed = st.editing;
  if (!ed) {
    // whole boxes selected: toggle over all their text
    const ids = new Set(st.sel); if (!ids.size) return;
    const els = st.selected.filter((e) => e.type !== 'chart' && e.type !== 'table');
    const allOn = els.every((e) => { const f = toFlat(e.paras); return f.s.replace(/\n/g, '').length > 0 && f.m.every((m, i) => f.s[i] === '\n' || (m & bit)); });
    st.change(label, (d) => d.slides[st.cur].els.forEach((e) => {
      if (!ids.has(e.id)) return;
      const f = toFlat(e.paras);
      e.paras = fromFlat({ s: f.s, m: f.m.map((m, i) => (f.s[i] === '\n' ? 0 : allOn ? m & ~bit : m | bit)) });
    }));
    return;
  }
  const f = st.flat(), [a, b] = st.range();
  if (a === b) { const base = ed.pending ?? markAt(f, a); st.editing = { ...ed, pending: base ^ bit }; st.emit(); return; }
  const nf = toggleMark(f, a, b, bit), id = ed.id;
  st.change(label, (d) => { const e = d.slides[st.cur].els.find((x) => x.id === id); if (e) e.paras = fromFlat(nf); });
}

export function clipboard(st: DeckStore): { plain: string; html: string } | null {
  if (!st.editing) return null;
  const s = st.selectedFlat(); if (!s.s) return null;
  return { plain: s.s, html: toHtml(s) };
}
