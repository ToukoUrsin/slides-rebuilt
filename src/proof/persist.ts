// Saving checks on the real app in two frames (two "tabs" of the same deck): reload, a second tab picking up
// a save, a tab with unsaved changes that is not overwritten, and storage that refuses to save.
// They use this browser's real IndexedDB; the deck they make is deleted at the end.
import type { DeckStore } from '../slides/store';
import { deleteDeck } from '../slides/db';

type W = Window & typeof globalThis & { __slides: DeckStore };
export interface PersistCase { id: string; title: string }
export const PERSIST: PersistCase[] = [
  { id: 'reload', title: 'An edit survives a reload' },
  { id: 'tab', title: 'A second tab on the same deck picks up the saved change' },
  { id: 'draft', title: 'A tab with unsaved changes is not overwritten; it asks' },
  { id: 'full', title: 'When storage refuses to save, the tab says so and keeps the text' },
];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const textOf = (s: DeckStore, id: string) => (s.slide.els.find((e) => e.id === id)?.paras ?? []).map((p) => p.map((r) => r.t).join('')).join('\n');
const input = (w: W, data: string) => (w.document.querySelector('textarea.ime') as HTMLTextAreaElement).dispatchEvent(new w.InputEvent('beforeinput', { inputType: 'insertText', data, bubbles: true, cancelable: true }));

async function load(f: HTMLIFrameElement, path: string): Promise<W> {
  const loaded = new Promise((r) => f.addEventListener('load', r, { once: true }));
  f.src = path; await loaded;
  const w = f.contentWindow as W;
  for (let t = 0; t < 100 && w.__slides?.mode !== 'ready'; t++) await wait(50);
  return w;
}

/** Runs the four cases in order; report(i, null) = pass, report(i, why) = fail. */
export async function runPersist(a: HTMLIFrameElement, b: HTMLIFrameElement, report: (i: number, why: string | null) => void) {
  let wa = await load(a, '/');
  let s = wa.__slides;
  s.newDeck(); await wait(80);
  const id = s.id, box = s.slide.els.filter((e) => e.type === 'text')[1].id;
  try {
    // 1 reload
    s.startEdit(box, 0); for (const c of 'kept after reload') input(wa, c); s.stopEdit(); await s.flush();
    wa = await load(a, '/d/' + id); s = wa.__slides;
    report(0, textOf(s, box) === 'kept after reload' ? null : 'after reload: "' + textOf(s, box) + '"');
    // 2 a second tab picks up a save
    const wb = await load(b, '/d/' + id), t = wb.__slides;
    s.startEdit(box, textOf(s, box).length); for (const c of ' (tab A)') input(wa, c); s.stopEdit(); await s.flush();
    for (let i = 0; i < 40 && !textOf(t, box).endsWith('(tab A)'); i++) await wait(50);
    report(1, textOf(t, box).endsWith('(tab A)') ? null : 'tab B shows "' + textOf(t, box) + '"');
    // 3 unsaved changes in tab B, then tab A saves
    t.startEdit(box, textOf(t, box).length); for (const c of ' draft in B') input(wb, c);
    s.startEdit(box, textOf(s, box).length); for (const c of '!') input(wa, c); s.stopEdit(); await s.flush();
    for (let i = 0; i < 40 && !t.otherTab; i++) await wait(50);
    const asks = t.otherTab && !!wb.document.body.innerText.match(/another tab|other tab/i);
    report(2, asks && textOf(t, box).endsWith('draft in B') ? null : 'tab B: otherTab=' + t.otherTab + ', text "' + textOf(t, box) + '"');
    t.stopEdit();
    // 4 storage refuses
    const put = wa.IDBObjectStore.prototype.put;
    wa.IDBObjectStore.prototype.put = function () { throw new wa.DOMException('The quota has been exceeded.', 'QuotaExceededError'); };
    try {
      s.startEdit(box, textOf(s, box).length); for (const c of ' unsaved') input(wa, c); s.stopEdit(); await s.flush(); await wait(50);
      const says = s.save === 'error' && /not saved/i.test(wa.document.body.innerText);
      report(3, says && textOf(s, box).endsWith(' unsaved') ? null : 'save=' + s.save + ', text "' + textOf(s, box) + '"');
    } finally { wa.IDBObjectStore.prototype.put = put; }
  } finally {
    a.src = 'about:blank'; b.src = 'about:blank';
    await deleteDeck(id).catch(() => {});
  }
}
