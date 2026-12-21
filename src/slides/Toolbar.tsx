// Menus and the toolbar pill.
import { useEffect, useRef, useState } from 'react';
import { Undo2, Redo2, Type, Square, Circle, BarChart3, Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, Layers, Minus, Plus, Palette, PaintBucket, RefreshCw } from 'lucide-react';
import { DeckStore } from './store';
import { SWATCHES } from './model';
import { B, I, U, hasMark, toFlat } from './text';
import { MOD } from './useStore';

// ---------- menus ----------
export type Item = { label: string; keys?: string; run: () => void; off?: boolean } | 'sep';
export function Menu({ label, items, open, setOpen }: { label: string; items: Item[]; open: string | null; setOpen: (v: string | null) => void }) {
  const on = open === label;
  const btn = useRef<HTMLButtonElement>(null);
  // fixed to the button's rect, so the sideways-scrolling menu bar on a phone cannot clip it
  const r = on && btn.current ? btn.current.getBoundingClientRect() : null;
  const pos = r ? { position: 'fixed' as const, top: r.bottom, left: Math.max(4, Math.min(r.left, innerWidth - 254)), maxHeight: innerHeight - r.bottom - 8, overflowY: 'auto' as const } : undefined;
  return (
    <div className="smenu">
      <button ref={btn} type="button" className={'smenu-btn' + (on ? ' on' : '')} aria-haspopup="menu" aria-expanded={on}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen(on ? null : label)} onMouseEnter={() => open && setOpen(label)}>{label}</button>
      {on && (
        <div className="smenu-pop" role="menu" style={pos}>
          {items.map((it, i) => it === 'sep' ? <div key={i} className="smenu-sep" /> : (
            <button key={i} type="button" role="menuitem" disabled={it.off} onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen(null); it.run(); }}>
              <span>{it.label}</span>{it.keys && <kbd>{it.keys}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Swatch({ icon, label, value, pick }: { icon: React.ReactNode; label: string; value?: string; pick: (c: string) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!open) return; const c = () => setOpen(false); setTimeout(() => addEventListener('mousedown', c, { once: true })); return () => removeEventListener('mousedown', c); }, [open]);
  return (
    <div className="swatch">
      <button type="button" className="stb" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        {icon}<span className="sw-bar" style={{ background: value || 'transparent' }} />
      </button>
      {open && (
        <div className="sw-pop" onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}>
          {SWATCHES.map((c) => <button key={c} type="button" aria-label={c} title={c} style={{ background: c }} className={c === value ? 'on' : ''} onClick={() => { pick(c); setOpen(false); }} />)}
          <button type="button" className="none" aria-label="None" title="None" onClick={() => { pick(''); setOpen(false); }}>∅</button>
        </div>
      )}
    </div>
  );
}

export function Toolbar({ s }: { s: DeckStore }) {
  const one = s.editing ? s.el(s.editing.id) : s.selected[0];
  const textish = one && one.type !== 'chart';
  const f = s.editing ? s.flat() : one ? toFlat(one.paras) : null;
  const [a, b] = s.editing ? s.range() : [0, f ? f.s.length : 0];
  const on = (bit: number) => (f ? (s.editing && s.editing.a === s.editing.f && s.editing.pending !== null ? !!(s.editing.pending & bit) : hasMark(f, a, b, bit)) : false);
  const keep = (e: React.MouseEvent) => e.preventDefault();
  const stale = s.staleCount();
  const T = (p: { t: string; icon: React.ReactNode; run: () => void; off?: boolean; pressed?: boolean }) => (
    <button type="button" className={'stb' + (p.pressed ? ' on' : '')} title={p.t} aria-label={p.t} aria-pressed={p.pressed} disabled={p.off} onMouseDown={keep} onClick={p.run}>{p.icon}</button>
  );
  return (
    <div className="stoolbar" role="toolbar" aria-label="Formatting">
      {T({ t: 'Undo (' + MOD + 'Z)', icon: <Undo2 size={17} />, run: () => s.undo(), off: !s.canUndo() })}
      {T({ t: 'Redo (' + MOD + 'Y)', icon: <Redo2 size={17} />, run: () => s.redo(), off: !s.canRedo() })}
      <span className="tsep" />
      {T({ t: 'Text box (click or drag on the slide)', icon: <Type size={17} />, run: () => { s.drawTool = s.drawTool === 'text' ? null : 'text'; s.emit(); }, pressed: s.drawTool === 'text' })}
      {T({ t: 'Rectangle (drag on the slide)', icon: <Square size={17} />, run: () => { s.drawTool = s.drawTool === 'rect' ? null : 'rect'; s.emit(); }, pressed: s.drawTool === 'rect' })}
      {T({ t: 'Ellipse (drag on the slide)', icon: <Circle size={17} />, run: () => { s.drawTool = s.drawTool === 'ellipse' ? null : 'ellipse'; s.emit(); }, pressed: s.drawTool === 'ellipse' })}
      {T({ t: 'Chart from Sheets', icon: <BarChart3 size={17} />, run: () => { s.dialog = 'link'; s.emit(); } })}
      <span className="tsep" />
      {T({ t: 'Bold (' + MOD + 'B)', icon: <Bold size={17} />, run: () => s.toggle(B, 'Bold'), off: !textish, pressed: on(B) })}
      {T({ t: 'Italic (' + MOD + 'I)', icon: <Italic size={17} />, run: () => s.toggle(I, 'Italic'), off: !textish, pressed: on(I) })}
      {T({ t: 'Underline (' + MOD + 'U)', icon: <Underline size={17} />, run: () => s.toggle(U, 'Underline'), off: !textish, pressed: on(U) })}
      <div className="size" aria-label="Font size">
        {T({ t: 'Smaller text', icon: <Minus size={15} />, run: () => one && s.set({ size: Math.max(6, one.size - (one.size > 24 ? 4 : 2)) }, 'Font size'), off: !one })}
        <span className="size-v">{one ? one.size : '–'}</span>
        {T({ t: 'Bigger text', icon: <Plus size={15} />, run: () => one && s.set({ size: Math.min(200, one.size + (one.size >= 24 ? 4 : 2)) }, 'Font size'), off: !one })}
      </div>
      <Swatch icon={<Palette size={16} />} label="Text colour" value={one?.color} pick={(c) => s.set({ color: c || '#1f2328' }, 'Text colour')} />
      <Swatch icon={<PaintBucket size={16} />} label="Fill colour" value={one ? one.fill : s.slide.bg} pick={(c) => (one ? s.set({ fill: c }, 'Fill colour') : s.setBg(c || '#ffffff'))} />
      {T({ t: 'Align left', icon: <AlignLeft size={17} />, run: () => s.set({ align: 'left' }, 'Align'), off: !textish, pressed: one?.align === 'left' })}
      {T({ t: 'Align centre', icon: <AlignCenter size={17} />, run: () => s.set({ align: 'center' }, 'Align'), off: !textish, pressed: one?.align === 'center' })}
      {T({ t: 'Align right', icon: <AlignRight size={17} />, run: () => s.set({ align: 'right' }, 'Align'), off: !textish, pressed: one?.align === 'right' })}
      {stale > 0 && <button type="button" className="stale-btn" onMouseDown={keep} onClick={() => s.updateLinked()}><RefreshCw size={15} /> Update {stale} linked {stale === 1 ? 'object' : 'objects'}</button>}
      <span className="tgrow" />
      {T({ t: 'Explode the slide into layers (Shift+X)', icon: <Layers size={17} />, run: () => { s.stopEdit(); s.explode = true; s.emit(); } })}
    </div>
  );
}
