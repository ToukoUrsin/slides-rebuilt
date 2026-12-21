// The Slides editor shell: title bar, menus, stage, filmstrip, dialogs; keyboard shortcuts for the whole app.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Play, FileDown, Copy, ChevronDown, Cloud, CloudOff, Check } from 'lucide-react';
import { store, DeckStore, ORIGINAL } from './store';
import { Stage } from './Stage';
import { El, uid, clone, text } from './model';
import { B, I, U, plainText, plainFlat } from './text';
import { MOD, useStore } from './useStore';
import { type Item, Menu, Toolbar } from './Toolbar';
import { Filmstrip } from './Filmstrip';
import { Dialogs } from './Dialogs';
import { Present, Explode, PrintPages } from './Present';
import './slides.css';
import './slides-modes.css';

function SaveBadge({ s }: { s: DeckStore }) {
  if (s.scratch) return <span className="badge">Scratch copy · nothing is saved</span>;
  if (s.isOriginal) return <span className="badge orig">Original · your first edit makes your own copy</span>;
  if (s.save === 'error') return <span className="badge err"><CloudOff size={13} /> Not saved</span>;
  if (s.save === 'saving' || s.hasUnsaved()) return <span className="badge"><Cloud size={13} /> Saving…</span>;
  return <span className="badge ok"><Check size={13} /> Saved in this browser</span>;
}

// ---------- the app ----------
export function SlidesApp() {
  const s = useStore(store);
  const [menu, setMenu] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const clip = useRef<{ els: El[]; marker: string } | null>(null);

  useEffect(() => {
    s.init(location.pathname.replace(/\/+$/, ''), location.hash);
    const unload = (e: BeforeUnloadEvent) => { if (s.hasUnsaved()) { s.flush(); e.preventDefault(); } };
    const hide = () => { if (s.hasUnsaved()) s.flush(); };
    const vis = () => { if (document.visibilityState === 'hidden') hide(); else s.refreshLinks(true); };
    const focus = () => s.refreshLinks(true);
    const before = () => { flushSync(() => s.stopEdit()); document.title = s.deck.title; };
    addEventListener('beforeunload', unload); addEventListener('pagehide', hide); document.addEventListener('visibilitychange', vis);
    addEventListener('focus', focus); addEventListener('beforeprint', before);
    return () => { removeEventListener('beforeunload', unload); removeEventListener('pagehide', hide); document.removeEventListener('visibilitychange', vis); removeEventListener('focus', focus); removeEventListener('beforeprint', before); };
  }, [s]);

  useEffect(() => { document.title = s.deck.title + ' · Slides, rebuilt'; }, [s.deck.title]);
  useEffect(() => { if (!menu) return; const c = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.smenu')) setMenu(null); }; addEventListener('mousedown', c); return () => removeEventListener('mousedown', c); }, [menu]);

  const printing = useRef(0);
  const exportPdf = () => {
    if (performance.now() - printing.current < 1500) return; // one click, one print dialog
    printing.current = performance.now();
    s.stopEdit(); document.title = s.deck.title; setTimeout(() => { window.print(); document.title = s.deck.title + ' · Slides, rebuilt'; }, 30);
  };
  const present = (from = s.cur) => { s.stopEdit(); s.present = from; s.emit(); const el = document.documentElement; if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); };

  // keyboard outside text editing
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (s.present !== null || s.explode || s.dialog || s.editing) return;
      const t = e.target as HTMLElement;
      if (t.closest('input,textarea,select,[contenteditable="true"]')) return;
      const mod = e.ctrlKey || e.metaKey, key = e.key, low = key.toLowerCase();
      const step = e.shiftKey ? 1 : 8;
      let ok = true;
      if (mod && low === 'z') e.shiftKey ? s.redo() : s.undo();
      else if (mod && low === 'y') s.redo();
      else if (mod && low === 'd') s.duplicate();
      else if (mod && low === 'a') s.select(s.slide.els.map((x) => x.id));
      else if (mod && low === 'm') s.addSlide();
      else if (mod && key === 'Enter') present();
      else if (mod && low === 'p') exportPdf();
      else if (mod && key === '/') { s.dialog = 'shortcuts'; s.emit(); }
      else if (mod && low === 'b') s.toggle(B, 'Bold');
      else if (mod && low === 'i') s.toggle(I, 'Italic');
      else if (mod && low === 'u') s.toggle(U, 'Underline');
      else if (mod && key === 'ArrowUp') s.order(e.shiftKey ? 'front' : 1);
      else if (mod && key === 'ArrowDown') s.order(e.shiftKey ? 'back' : -1);
      else if (key.startsWith('Arrow') && s.sel.size && !mod) s.nudge(key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0, key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0);
      else if ((key === 'Delete' || key === 'Backspace') && s.sel.size) s.remove();
      else if (key === 'Enter' && s.drawTool) { const dt = s.drawTool; s.drawTool = null; if (dt === 'text') s.addText(); else s.addShape(dt); }
      else if (key === 'Enter' && s.sel.size === 1 && s.selected[0].type !== 'chart' && s.selected[0].type !== 'table') s.startEdit([...s.sel][0]);
      else if (key === 'Escape') { if (s.drawTool) { s.drawTool = null; s.emit(); } else s.select([]); setMenu(null); }
      else if (key === 'Tab' && s.sel.size && (t === document.body || !!t.closest('.stage'))) { const a = s.slide.els; if (!a.length) return; const i = s.sel.size === 1 ? a.findIndex((x) => s.sel.has(x.id)) : -1; s.select([a[(i + (e.shiftKey ? -1 : 1) + a.length + (i < 0 && e.shiftKey ? 1 : 0)) % a.length].id]); }
      else if (key === 'PageDown') s.go(s.cur + 1);
      else if (key === 'PageUp') s.go(s.cur - 1);
      else if (key.length === 1 && !mod && !e.altKey && s.sel.size === 1 && s.selected[0].type === 'text') { s.startEdit(s.selected[0].id); s.type(key); }
      else if (low === 'x' && e.shiftKey && !mod && !e.altKey) { s.explode = true; s.emit(); }
      else if (key === 'F5') present(e.shiftKey ? s.cur : 0);
      else ok = false;
      if (ok) e.preventDefault();
    };
    // objects on the clipboard: text for other apps, the objects themselves for this tab
    const copy = (e: ClipboardEvent) => {
      if (s.editing || !s.sel.size || (e.target as HTMLElement).closest?.('input,textarea,select')) return;
      const els = clone(s.selected), marker = els.map((x) => plainText(x.paras)).join('\n').trim() || '[' + els.length + ' slide objects]';
      clip.current = { els, marker };
      e.clipboardData?.setData('text/plain', marker); e.preventDefault();
      if (e.type === 'cut') s.remove();
    };
    const paste = (e: ClipboardEvent) => {
      if (s.editing || s.dialog || (e.target as HTMLElement).closest?.('input,textarea:not(.ime),select')) return;
      const t = e.clipboardData?.getData('text/plain') ?? '';
      e.preventDefault();
      if (clip.current && (t === clip.current.marker || !t)) {
        const n = clip.current.els.map((x) => ({ ...clone(x), id: uid(), x: x.x + 16, y: x.y + 16 }));
        clip.current.els = n;
        s.change('Paste', (d) => d.slides[s.cur].els.push(...n)); s.select(n.map((x) => x.id));
      } else if (t.length > 100000) {
        s.say('A text box holds up to 100,000 characters; that paste has ' + t.length.toLocaleString('en-US') + '.');
      } else if (t.trim()) {
        const f = plainFlat(t, 0);
        const e2 = text(120, 120, 720, 48, [], { size: 18 });
        e2.paras = (f.s.split('\n').map((l) => [{ t: l }]));
        s.add(e2);
        // the new box grows to fit the pasted text, up to the bottom of the slide
        requestAnimationFrame(() => {
          const tx = document.querySelector<HTMLElement>('.stage .slide [data-id="' + e2.id + '"] .tx'); if (!tx) return;
          let need = 16; for (const c of Array.from(tx.children)) need += (c as HTMLElement).offsetHeight;
          s.fitHeight(e2.id, Math.ceil(need));
        });
      }
    };
    // Back and Forward between the original and a copy: save, then open what the address now names
    const pop = () => { void s.flush().finally(() => location.reload()); };
    addEventListener('popstate', pop);
    addEventListener('keydown', k); document.addEventListener('copy', copy); document.addEventListener('cut', copy); document.addEventListener('paste', paste);
    return () => { removeEventListener('popstate', pop); removeEventListener('keydown', k); document.removeEventListener('copy', copy); document.removeEventListener('cut', copy); document.removeEventListener('paste', paste); };
  }, [s]);

  if (s.mode === 'loading') return null;
  if (s.mode === 'missing') return (
    <div className="fatal" role="alert">
      <h1>This presentation is not in this browser</h1>
      <p>Copies are saved only in the browser that made them (IndexedDB). Open the original dossier, or make a new copy from it.</p>
      <a className="primary" href="/">Open the dossier</a>
      <p className="fatal-label">Clone Hackathon build · not affiliated with Google</p>
    </div>
  );

  const one = s.sel.size === 1;
  const menus: [string, Item[]][] = [
    ['File', [
      { label: 'New presentation', run: () => s.newDeck() },
      { label: 'Make a copy', run: () => s.makeCopy() },
      { label: 'Open…', run: () => s.openList() },
      'sep',
      { label: 'Export PDF', keys: MOD + 'P', run: exportPdf },
    ]],
    ['Edit', [
      { label: 'Undo', keys: MOD + 'Z', run: () => s.undo(), off: !s.canUndo() },
      { label: 'Redo', keys: MOD + 'Y', run: () => s.redo(), off: !s.canRedo() },
      'sep',
      { label: 'Duplicate', keys: MOD + 'D', run: () => s.duplicate(), off: !s.sel.size },
      { label: 'Delete', keys: 'Del', run: () => s.remove(), off: !s.sel.size },
      { label: 'Select all', keys: MOD + 'A', run: () => s.select(s.slide.els.map((x) => x.id)) },
    ]],
    ['Insert', [
      { label: 'Text box', run: () => { s.drawTool = 'text'; s.emit(); s.say('Click or drag on the slide to place the text box; Enter puts it in the middle.', 3000); } },
      { label: 'Rectangle', run: () => { s.drawTool = 'rect'; s.emit(); s.say('Drag on the slide to draw; click or press Enter for the default size.', 3000); } },
      { label: 'Ellipse', run: () => { s.drawTool = 'ellipse'; s.emit(); s.say('Drag on the slide to draw; click or press Enter for the default size.', 3000); } },
      'sep',
      { label: 'Chart or table from Sheets…', run: () => { s.dialog = 'link'; s.emit(); } },
      { label: 'Update linked objects', run: () => s.updateLinked(), off: !s.staleCount() },
    ]],
    ['Slide', [
      { label: 'New slide', keys: MOD + 'M', run: () => s.addSlide() },
      { label: 'Duplicate slide', run: () => s.dupSlide() },
      { label: 'Delete slide', run: () => s.delSlide(), off: s.deck.slides.length < 2 },
      'sep',
      { label: 'Move slide up', run: () => s.moveSlide(s.cur, s.cur - 1), off: s.cur === 0 },
      { label: 'Move slide down', run: () => s.moveSlide(s.cur, s.cur + 1), off: s.cur === s.deck.slides.length - 1 },
    ]],
    ['Arrange', [
      { label: 'Bring to front', keys: MOD + '⇧↑', run: () => s.order('front'), off: !one },
      { label: 'Bring forward', keys: MOD + '↑', run: () => s.order(1), off: !one },
      { label: 'Send backward', keys: MOD + '↓', run: () => s.order(-1), off: !one },
      { label: 'Send to back', keys: MOD + '⇧↓', run: () => s.order('back'), off: !one },
    ]],
    ['View', [
      { label: 'Present', keys: MOD + 'Enter', run: () => present() },
      { label: 'Present from the start', keys: 'F5', run: () => present(0) },
      { label: 'Explode the slide into layers', keys: 'X', run: () => { s.explode = true; s.emit(); } },
    ]],
    ['Help', [
      { label: 'Keyboard shortcuts', keys: MOD + '/', run: () => { s.dialog = 'shortcuts'; s.emit(); } },
      { label: 'Source code on GitHub', run: () => window.open('https://github.com/ToukoUrsin/slides-rebuilt', '_blank', 'noopener') },
    ]],
  ];

  return (
    <div className="sapp">
      <header className="s-top">
        <div className="s-logo" aria-hidden="true"><span /></div>
        <div className="s-titles">
          <div className="s-row1">
            <input className="s-title" aria-label="Presentation name" value={title ?? s.deck.title}
              onFocus={() => setTitle(s.deck.title)} onChange={(e) => setTitle(e.target.value)}
              onBlur={() => { if (title !== null && title !== s.deck.title) s.setTitle(title); setTitle(null); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { if (e.key === 'Escape') setTitle(null); (e.target as HTMLInputElement).blur(); } }} />
            <SaveBadge s={s} />
          </div>
          <div className="menubar" role="menubar">{menus.map(([l, it]) => <Menu key={l} label={l} items={it} open={menu} setOpen={setMenu} />)}</div>
        </div>
        <div className="s-actions">
          <span className="s-clone">Clone Hackathon build · not affiliated with Google</span>
          <nav className="s-links"><a href="/sheets">Sheets</a><a href="/bench">Benchmark</a></nav>
          {s.isOriginal && <button type="button" className="ghost-btn" onClick={() => s.makeCopy()}><Copy size={15} /> Make a copy</button>}
          <button type="button" className="ghost-btn" onClick={exportPdf} title={'Export PDF (' + MOD + 'P)'} aria-label="Export PDF"><FileDown size={15} /> <span className="hide-s">Export PDF</span></button>
          <button type="button" className="present-btn" onClick={() => present()}><Play size={15} /> Present <ChevronDown size={0} /></button>
        </div>
      </header>
      <div className="mobile-label">Clone Hackathon build · not affiliated with Google</div>
      {s.otherTab && (
        <div className="s-banner" role="alert">This presentation was changed in another tab. Saving here is paused so neither version is lost.
          <button type="button" onClick={() => s.reloadFromStorage()}>Load the newer version</button>
          <button type="button" className="ghost" onClick={() => s.keepMine()}>Keep this one</button>
        </div>
      )}
      {s.save === 'error' && <div className="s-banner warn" role="alert">{s.saveError}</div>}
      {s.linkError && <div className="s-banner warn" role="alert">Linked charts cannot read the spreadsheet: {s.linkError}</div>}
      <Toolbar s={s} />
      <main className="s-body">
        <Filmstrip s={s} />
        <Stage s={s} />
      </main>
      <Dialogs s={s} />
      {s.present !== null && <Present s={s} />}
      {s.explode && <Explode s={s} />}
      {s.toast && <div className="s-toast" role="status" key={s.toast.id}>{s.toast.text}</div>}
      <PrintPages s={s} />
    </div>
  );
}

export { ORIGINAL };
