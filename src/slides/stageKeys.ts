// Keys inside a text box (lines, words, IME) and the object shortcuts on the stage.
import { useEffect } from 'react';
import { B, I, U, nextChar, prevChar, nextWord, prevWord, snapChar, paraAt, htmlNodeToFlat, plainFlat, markAt, HNode } from './text';
import { txOf, rectAt, hit } from './stageGeom';
import type { StageState } from './stageState';

export function useStageKeys(st: StageState) {
  const { s, ta, caret, goalX, composing, mirror, total } = st;
  // ---------- keyboard inside a text box ----------
  const lineMove = (dir: -1 | 1, extend: boolean) => {
    const e = s.editing!; const tx = txOf(e.id)!; const L = total();
    const r = rectAt(tx, e.f); if (!r) return;
    if (goalX.current === null) goalX.current = r.left;
    const y = dir < 0 ? r.top - r.height * 0.5 : r.bottom + r.height * 0.5;
    let pos = hit(tx, goalX.current, y, L);
    const pr = pos === null ? null : rectAt(tx, pos);
    if (pos === null || (pr && Math.abs(pr.top - r.top) < 2)) pos = dir < 0 ? 0 : L;
    pos = snapChar(s.flat().s, pos);
    const keep = goalX.current;
    s.caret(extend ? e.a : pos, pos);
    goalX.current = keep;
  };
  const lineEdge = (end: boolean, extend: boolean) => {
    const e = s.editing!; const tx = txOf(e.id)!; const L = total(), str = s.flat().s;
    const r = rectAt(tx, e.f); if (!r) return;
    const box = tx.getBoundingClientRect();
    let pos = hit(tx, end ? box.right - 2 : box.left + 2, r.top + r.height / 2, L);
    const [pa, pb] = paraAt(str, e.f);
    if (pos === null || pos < pa || pos > pb) pos = end ? pb : pa;
    s.caret(extend ? e.a : pos, pos);
  };

  const onKeyDown = (ev: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const e = s.editing; if (!e) return;
    if (ev.nativeEvent.isComposing || ev.keyCode === 229) return;
    const mod = ev.ctrlKey || ev.metaKey, k = ev.key, str = s.flat().s, sh = ev.shiftKey;
    const word = ev.altKey || (ev.ctrlKey && !ev.metaKey);
    const go = (pos: number) => { goalX.current = null; s.caret(sh ? e.a : pos, pos); };
    const collapsed = e.a === e.f, lo = Math.min(e.a, e.f), hi = Math.max(e.a, e.f);
    let handled = true;
    if (mod && k.toLowerCase() === 'z') sh ? s.redo() : s.undo();
    else if (mod && k.toLowerCase() === 'y') s.redo();
    else if (mod && k.toLowerCase() === 'b') s.toggle(B, 'Bold');
    else if (mod && k.toLowerCase() === 'i') s.toggle(I, 'Italic');
    else if (mod && k.toLowerCase() === 'u') s.toggle(U, 'Underline');
    else if (mod && k.toLowerCase() === 'a') { goalX.current = null; s.caret(0, str.length); }
    else if (mod && (k.toLowerCase() === 'c' || k.toLowerCase() === 'x' || k.toLowerCase() === 'v')) handled = false; // native clipboard events
    else if (k === 'Escape') { const id = e.id; s.stopEdit(); if (s.el(id)) s.select([id]); }
    else if (k === 'Enter') s.newParagraph();
    else if (k === 'Tab') s.type('\t');
    else if (k === 'Backspace') s.deleteDir(-1, word);
    else if (k === 'Delete') s.deleteDir(1, word);
    else if (k === 'ArrowLeft') go(!sh && !collapsed && !word ? lo : word ? prevWord(str, e.f) : prevChar(str, e.f));
    else if (k === 'ArrowRight') go(!sh && !collapsed && !word ? hi : word ? nextWord(str, e.f) : nextChar(str, e.f));
    else if (k === 'ArrowUp') { if (mod) go(0); else lineMove(-1, sh); }
    else if (k === 'ArrowDown') { if (mod) go(str.length); else lineMove(1, sh); }
    else if (k === 'Home') { goalX.current = null; if (mod) go(0); else lineEdge(false, sh); }
    else if (k === 'End') { goalX.current = null; if (mod) go(str.length); else lineEdge(true, sh); }
    else if (k === 'PageUp') go(0);
    else if (k === 'PageDown') go(str.length);
    else handled = false;
    if (handled) { ev.preventDefault(); ev.stopPropagation(); }
  };

  useEffect(() => {
    const t = ta.current!;
    const bi = (ev: InputEvent) => {
      if (!s.editing) return;
      const it = ev.inputType;
      if (it === 'insertCompositionText' || it === 'insertFromComposition' || it === 'deleteCompositionText' || ev.isComposing) return;
      ev.preventDefault();
      if (it === 'insertText' || it === 'insertReplacementText') { const d = ev.data ?? ev.dataTransfer?.getData('text/plain') ?? ''; if (d) s.type(d); }
      else if (it === 'insertParagraph' || it === 'insertLineBreak') s.newParagraph();
      else if (it === 'deleteContentBackward') s.deleteDir(-1);
      else if (it === 'deleteContentForward') s.deleteDir(1);
      else if (it.startsWith('deleteWordBackward') || it === 'deleteSoftLineBackward' || it === 'deleteHardLineBackward') s.deleteDir(-1, true);
      else if (it.startsWith('deleteWordForward') || it === 'deleteSoftLineForward' || it === 'deleteHardLineForward') s.deleteDir(1, true);
      else if (it === 'deleteByCut') s.deleteDir(-1);
      else if (it === 'historyUndo') s.undo();
      else if (it === 'historyRedo') s.redo();
      else if (it === 'formatBold') s.toggle(B, 'Bold');
      else if (it === 'formatItalic') s.toggle(I, 'Italic');
      else if (it === 'formatUnderline') s.toggle(U, 'Underline');
    };
    const input = () => { if (!composing.current) { t.value = mirror.current; if (mirror.current) t.select(); } };
    const cs = () => {
      composing.current = true;
      const e = s.editing; if (e && e.a !== e.f) s.deleteDir(-1);
      s.setCompose('');
    };
    const cu = (ev: CompositionEvent) => { s.setCompose(ev.data || ''); };
    const ce = (ev: CompositionEvent) => {
      composing.current = false;
      s.setCompose(null);
      if (ev.data) s.type(ev.data);
      t.value = ''; mirror.current = '';
    };
    const copy = (ev: ClipboardEvent) => {
      const c = s.clipboard(); if (!c) return;
      ev.preventDefault();
      ev.clipboardData?.setData('text/plain', c.plain);
      ev.clipboardData?.setData('text/html', c.html);
      if (ev.type === 'cut') s.deleteDir(-1);
    };
    const paste = (ev: ClipboardEvent) => {
      if (!s.editing) return;
      ev.preventDefault();
      const dt = ev.clipboardData; if (!dt) return;
      const html = dt.getData('text/html'), plain = dt.getData('text/plain');
      let ins;
      if (html) {
        // DOMParser builds an inert document: scripts do not run and images do not load
        const doc = new DOMParser().parseFromString(html, 'text/html');
        ins = htmlNodeToFlat(doc.body as unknown as HNode);
        if (!ins.s && plain) ins = null;
      }
      if (!ins) { const f = s.flat(); ins = plainFlat(plain, markAt(f, Math.min(s.editing.a, s.editing.f))); }
      if (ins.s) s.insertFlat(ins, ins.s.length > 2000 ? 'Paste ' + ins.s.length.toLocaleString('en-US') + ' characters' : 'Paste');
    };
    t.addEventListener('beforeinput', bi);
    t.addEventListener('input', input);
    t.addEventListener('compositionstart', cs);
    t.addEventListener('compositionupdate', cu);
    t.addEventListener('compositionend', ce);
    t.addEventListener('copy', copy);
    t.addEventListener('cut', copy);
    t.addEventListener('paste', paste);
    return () => {
      t.removeEventListener('beforeinput', bi); t.removeEventListener('input', input);
      t.removeEventListener('compositionstart', cs); t.removeEventListener('compositionupdate', cu); t.removeEventListener('compositionend', ce);
      t.removeEventListener('copy', copy); t.removeEventListener('cut', copy); t.removeEventListener('paste', paste);
    };
  }, [s]);

  return { lineMove, lineEdge, onKeyDown };
}
