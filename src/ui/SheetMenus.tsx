// Main menu, keyboard shortcuts and about dialogs, and the cell context menu.
import { useState } from 'react';
import { Keyboard, MoreVertical, RotateCcw, BookOpen, Gauge, Code2, X } from 'lucide-react';
import type { App } from '../state/app';
import { useOutside } from './SheetToolbar';
import { REPO_URL } from './Chrome';

export function MainMenu({ app }: { app: App }) {
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  return (
    <div className="pop-wrap" ref={ref}>
      <button type="button" className="tb" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}><MoreVertical size={18} /></button>
      {open && (
        <div className="menu right" role="menu">
          <a role="menuitem" href="/dossier"><BookOpen size={15} /> How it is built (dossier)</a>
          <a role="menuitem" href="/bench"><Gauge size={15} /> Run the recalculation benchmark</a>
          <a role="menuitem" href={REPO_URL} target="_blank" rel="noreferrer"><Code2 size={15} /> Source code</a>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); app.dialog = 'shortcuts'; app.emit(); }}><Keyboard size={15} /> Keyboard shortcuts</button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); if (confirm('Throw away your changes and load the original sample data?')) app.resetDemo(); }}><RotateCcw size={15} /> Reset sample data</button>
        </div>
      )}
    </div>
  );
}

export const SHORTCUTS: [string, string][] = [
  ['Arrow keys', 'Move'], ['Shift + arrows', 'Extend the selection'], ['Ctrl + arrows', 'Jump to the edge of the data'],
  ['Enter / F2', 'Edit the cell'], ['Enter / Tab (while editing)', 'Save and move down / right'], ['Esc', 'Cancel the edit'],
  ['Delete', 'Clear the selection'], ['Ctrl + C / X / V', 'Copy, cut, paste (formulas shift)'], ['Ctrl + D', 'Fill down'],
  ['Ctrl + Z / Ctrl + Y', 'Undo / redo'], ['Ctrl + A', 'Select all'], ['Ctrl + B / I', 'Bold / italic'],
  ['Ctrl + Shift + 1 / 4 / 5', 'Number / currency / percent'], ['Alt + Shift + 5', 'Strikethrough'],
  ['Ctrl + Home / End', 'First / last cell with data'], ['Page Up / Down', 'One screen up / down'],
  ['Click a cell while typing =', 'Insert its reference'], ['Tab in the function list', 'Insert the function'],
];

export function Dialogs({ app }: { app: App }) {
  const close = () => { app.dialog = null; app.emit(); app.focusGrid(); };
  const ref = useOutside(app.dialog !== null, close);
  if (app.dialog !== 'shortcuts') return null;
  return (
    <div className="scrim">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="sc-title" ref={ref}>
        <div className="dlg-head"><h2 id="sc-title">Keyboard shortcuts</h2><button type="button" className="tb" aria-label="Close" onClick={close} autoFocus><X size={18} /></button></div>
        <dl className="shortcuts">{SHORTCUTS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <p className="muted">On a Mac, Cmd works wherever Ctrl is listed.</p>
      </div>
    </div>
  );
}

export function ContextMenu({ app, at, close }: { app: App; at: { x: number; y: number }; close: () => void }) {
  const ref = useOutside(true, close);
  const act = (f: () => void) => () => { close(); f(); app.focusGrid(); };
  const pasteFromClipboard = async () => {
    try {
      const t = await navigator.clipboard.readText();
      app.paste(t);
    } catch {
      app.notify('The browser blocked reading the clipboard here. Use Ctrl+V (Cmd+V) to paste.');
    }
  };
  const copy = async (cut: boolean) => {
    const t = app.copyText(cut);
    try { await navigator.clipboard.writeText(t); } catch { /* the in-app clipboard still works for pasting here */ }
  };
  const x = Math.min(at.x, window.innerWidth - 220), y = Math.min(at.y, window.innerHeight - 230);
  return (
    <div className="menu ctx" role="menu" ref={ref} style={{ left: x, top: y }}>
      <button type="button" role="menuitem" onClick={act(() => copy(true))}>Cut<kbd>Ctrl+X</kbd></button>
      <button type="button" role="menuitem" onClick={act(() => copy(false))}>Copy<kbd>Ctrl+C</kbd></button>
      <button type="button" role="menuitem" onClick={act(pasteFromClipboard)}>Paste<kbd>Ctrl+V</kbd></button>
      <hr />
      <button type="button" role="menuitem" onClick={act(() => app.fillDown())}>Fill down<kbd>Ctrl+D</kbd></button>
      <button type="button" role="menuitem" onClick={act(() => app.clearSelection())}>Delete values<kbd>Del</kbd></button>
    </div>
  );
}
