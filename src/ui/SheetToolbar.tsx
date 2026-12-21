// The spreadsheet toolbar: undo/redo, text style, colours, number formats, alignment.
import { useEffect, useRef, useState, ReactNode } from 'react';
import { Undo2, Redo2, Bold, Italic, Strikethrough, AlignLeft, AlignCenter, AlignRight, Percent, DollarSign, ChevronDown, Keyboard, Baseline, PaintBucket, Eraser } from 'lucide-react';
import type { App } from '../state/app';
import type { Fmt } from '../engine/format';

export const keep = (e: { preventDefault: () => void }) => e.preventDefault(); // keep focus where it is

export function Btn({ label, onClick, on, children, disabled }: { label: string; onClick: () => void; on?: boolean; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className={'tb' + (on ? ' on' : '')} aria-label={label} title={label} aria-pressed={on} disabled={disabled} onMouseDown={keep} onClick={onClick}>
      {children}
    </button>
  );
}

export function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('pointerdown', h);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('pointerdown', h); document.removeEventListener('keydown', k); };
  }, [open, close]);
  return ref;
}

export const PALETTE = ['#000000', '#434343', '#999999', '#d1242f', '#bc4c00', '#bf8700', '#1a7f37', '#0a7e8c', '#1f6feb', '#8250df', '#bf3989', '#ffffff'];
export const FILLS = ['#fde2e1', '#ffe8cc', '#fff7d6', '#dafbe1', '#d3f3f6', '#ddf4ff', '#eee6ff', '#ffe5f2', '#eef3f1', '#f2f2f2'];

export function ColorMenu({ app, kind }: { app: App; kind: 'color' | 'fill' }) {
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const cur = app.style(app.sel.ar, app.sel.ac)?.[kind];
  const set = (v: string | undefined) => { if (app.editing) app.commitEdit(); app.setStyle({ [kind]: v }, kind === 'color' ? 'Text colour' : 'Fill colour'); setOpen(false); app.focusGrid(); };
  return (
    <div className="pop-wrap" ref={ref}>
      <Btn label={kind === 'color' ? 'Text colour' : 'Fill colour'} onClick={() => setOpen(!open)}>
        {kind === 'color' ? <Baseline size={17} /> : <PaintBucket size={16} />}
        <span className="swatch-bar" style={{ background: cur || (kind === 'color' ? '#000' : 'transparent') }} />
      </Btn>
      {open && (
        <div className="menu palette" role="menu">
          <button type="button" className="reset" onMouseDown={keep} onClick={() => set(undefined)}>Reset</button>
          <div className="swatches">
            {(kind === 'color' ? PALETTE : FILLS).map((c) => (
              <button type="button" key={c} aria-label={c} title={c} className={'sw' + (cur === c ? ' on' : '')} style={{ background: c }} onMouseDown={keep} onClick={() => set(c)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export const FORMATS: [Fmt, string, string][] = [
  ['auto', 'Automatic', ''],
  ['number', 'Number', '1,000.12'],
  ['integer', 'Whole number', '1,000'],
  ['percent', 'Percent', '10.12%'],
  ['currency', 'Currency', '$1,000.12'],
  ['text', 'Plain text', ''],
];

export function Toolbar({ app }: { app: App }) {
  const st = app.style(app.sel.ar, app.sel.ac) || {};
  const run = (f: () => void) => () => { if (app.editing) app.commitEdit(); f(); app.focusGrid(); };
  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <Btn label="Undo (Ctrl+Z)" onClick={run(() => app.undo())} disabled={!app.history.canUndo()}><Undo2 size={17} /></Btn>
      <Btn label="Redo (Ctrl+Y)" onClick={run(() => app.redo())} disabled={!app.history.canRedo()}><Redo2 size={17} /></Btn>
      <span className="sep" />
      <Btn label="Format as currency" onClick={run(() => app.setStyle({ fmt: 'currency', dec: undefined }, 'Currency format'))} on={st.fmt === 'currency'}><DollarSign size={16} /></Btn>
      <Btn label="Format as percent" onClick={run(() => app.setStyle({ fmt: 'percent', dec: undefined }, 'Percent format'))} on={st.fmt === 'percent'}><Percent size={16} /></Btn>
      <Btn label="Fewer decimal places" onClick={run(() => app.bumpDecimals(-1))}><span className="txt">.0</span></Btn>
      <Btn label="More decimal places" onClick={run(() => app.bumpDecimals(1))}><span className="txt">.00</span></Btn>
      <label className="fmt-select" title="Number format">
        <span className="vh">Number format</span>
        <select value={st.fmt || 'auto'} onChange={(e) => { if (app.editing) app.commitEdit(); app.setStyle({ fmt: e.target.value as Fmt, dec: undefined }, 'Number format'); app.focusGrid(); }}>
          {FORMATS.map(([v, l, ex]) => <option key={v} value={v}>{l}{ex ? '  ' + ex : ''}</option>)}
        </select>
        <ChevronDown size={14} aria-hidden="true" />
      </label>
      <span className="sep" />
      <Btn label="Bold (Ctrl+B)" onClick={run(() => app.toggle('b', 'Bold'))} on={!!st.b}><Bold size={16} /></Btn>
      <Btn label="Italic (Ctrl+I)" onClick={run(() => app.toggle('i', 'Italic'))} on={!!st.i}><Italic size={16} /></Btn>
      <Btn label="Strikethrough (Alt+Shift+5)" onClick={run(() => app.toggle('s', 'Strikethrough'))} on={!!st.s}><Strikethrough size={16} /></Btn>
      <ColorMenu app={app} kind="color" />
      <ColorMenu app={app} kind="fill" />
      <span className="sep" />
      <Btn label="Align left" onClick={run(() => app.setStyle({ align: st.align === 'left' ? undefined : 'left' }, 'Align left'))} on={st.align === 'left'}><AlignLeft size={16} /></Btn>
      <Btn label="Align centre" onClick={run(() => app.setStyle({ align: st.align === 'center' ? undefined : 'center' }, 'Align centre'))} on={st.align === 'center'}><AlignCenter size={16} /></Btn>
      <Btn label="Align right" onClick={run(() => app.setStyle({ align: st.align === 'right' ? undefined : 'right' }, 'Align right'))} on={st.align === 'right'}><AlignRight size={16} /></Btn>
      <Btn label="Clear formatting" onClick={run(() => app.setStyle(() => ({ b: undefined, i: undefined, s: undefined, align: undefined, fmt: undefined, dec: undefined, color: undefined, fill: undefined }), 'Clear formatting'))}><Eraser size={16} /></Btn>
      <span className="sep" />
      <Btn label="Keyboard shortcuts (Ctrl+/)" onClick={() => { app.dialog = 'shortcuts'; app.emit(); }}><Keyboard size={17} /></Btn>
    </div>
  );
}
