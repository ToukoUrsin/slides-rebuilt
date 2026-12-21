// Object and slide commands: insert, delete, duplicate, nudge, order, format, slides.
import { El, Slide, uid, clone, text, shape, para } from './model';
import { splice } from './text';
import type { DeckStore } from './store';

export function addShapeAt(st: DeckStore, t: 'rect' | 'ellipse' | 'text', x: number, y: number, w: number, h: number) {
  st.drawTool = null;
  if (t === 'text') { const e = text(Math.round(x), Math.round(y), Math.round(w), Math.round(h), [[{ t: '' }]], { size: 20 }); st.add(e); st.startEdit(e.id, 0, true); return; }
  st.add(shape(t, Math.round(x), Math.round(y), Math.round(w), Math.round(h), t === 'rect' ? '#1f6feb' : '#be185d')); }

export function addShape(st: DeckStore, t: 'rect' | 'ellipse') { st.add(shape(t, t === 'rect' ? 380 : 410, 200, t === 'rect' ? 200 : 140, 140, t === 'rect' ? '#1f6feb' : '#be185d')); }

export function remove(st: DeckStore) {
  if (!st.sel.size) return;
  const ids = new Set(st.sel);
  st.change(ids.size > 1 ? 'Delete ' + ids.size + ' objects' : 'Delete', (d) => { d.slides[st.cur].els = d.slides[st.cur].els.filter((e) => !ids.has(e.id)); });
  st.sel.clear(); st.emit();
}

export function duplicate(st: DeckStore) {
  if (!st.sel.size) return;
  const n = st.selected.map((e) => ({ ...clone(e), id: uid(), x: e.x + 12, y: e.y + 12 }));
  st.change('Duplicate', (d) => d.slides[st.cur].els.push(...n));
  st.sel = new Set(n.map((e) => e.id)); st.emit();
}

export function nudge(st: DeckStore, dx: number, dy: number) {
  if (!st.sel.size) return;
  const ids = new Set(st.sel);
  st.change('Move', (d) => d.slides[st.cur].els.forEach((e) => { if (ids.has(e.id)) { e.x += dx; e.y += dy; } }), { merge: 'nudge' });
}

export function order(st: DeckStore, dir: 1 | -1 | 'front' | 'back') {
  if (st.sel.size !== 1) return;
  const id = [...st.sel][0];
  st.change(dir === 'front' ? 'Bring to front' : dir === 'back' ? 'Send to back' : dir === 1 ? 'Bring forward' : 'Send backward', (d) => {
    const a = d.slides[st.cur].els, i = a.findIndex((e) => e.id === id), [e] = a.splice(i, 1);
    const j = dir === 'front' ? a.length : dir === 'back' ? 0 : Math.max(0, Math.min(a.length, i + dir));
    a.splice(j, 0, e);
  });
}

export function set(st: DeckStore, props: Partial<El>, label = 'Format') {
  const ids = new Set(st.editing ? [st.editing.id] : st.sel);
  if (!ids.size) return;
  st.change(label, (d) => d.slides[st.cur].els.forEach((e) => { if (ids.has(e.id)) Object.assign(e, props); }));
}

// ---------- slide commands ----------
export function addSlide(st: DeckStore) {
  st.stopEdit();
  const s: Slide = { id: uid(), bg: '#ffffff', els: [text(64, 40, 832, 64, [para('', { b: true })], { size: 34, ph: 'Click to add title' }), text(64, 120, 832, 360, [para('')], { size: 20, ph: 'Click to add text' })] };
  st.change('New slide', (d) => d.slides.splice(st.cur + 1, 0, s));
  st.go(st.cur + 1);
}

export function dupSlide(st: DeckStore) {
  st.stopEdit();
  const s = clone(st.slide); s.id = uid(); s.els.forEach((e) => (e.id = uid()));
  st.change('Duplicate slide', (d) => d.slides.splice(st.cur + 1, 0, s));
  st.go(st.cur + 1);
}

export function delSlide(st: DeckStore) {
  if (st.deck.slides.length < 2) return st.say('A presentation keeps at least one slide');
  st.stopEdit();
  const i = st.cur;
  st.change('Delete slide', (d) => d.slides.splice(i, 1));
  st.cur = Math.min(i, st.deck.slides.length - 1); st.sel.clear(); st.emit();
}

export function moveSlide(st: DeckStore, from: number, to: number) {
  if (from === to || to < 0 || to >= st.deck.slides.length) return;
  st.change('Move slide', (d) => { const [s] = d.slides.splice(from, 1); d.slides.splice(to, 0, s); });
  st.cur = to; st.emit();
}
