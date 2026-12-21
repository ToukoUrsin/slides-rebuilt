// Formula bar, sheet tabs (rename, delete, reorder), status bar and the save badge.
import { rangeLabel } from '../state/app';
import { useState } from 'react';
import { Plus, ChevronDown, Cloud, CloudOff, Loader2 } from 'lucide-react';
import type { App } from '../state/app';
import { FormulaInput } from './FormulaInput';
import { keyRow, keyCol, colToName, MAX_COLS, MAX_ROWS } from '../engine/address';
import { keep, useOutside } from './SheetToolbar';

export function FormulaBar({ app }: { app: App }) {
  const [box, setBox] = useState<string | null>(null);
  const label = rangeLabel(app.sel);
  return (
    <div className="fbar">
      <input
        className="namebox"
        aria-label="Name box: type a cell or range to go there"
        value={box ?? label}
        spellCheck={false}
        onFocus={(e) => { const el = e.target; setBox(label); requestAnimationFrame(() => { if (document.activeElement === el) el.select(); }); }}
        onChange={(e) => setBox(e.target.value)}
        onBlur={() => setBox(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            if (app.editing) app.commitEdit();
            if (!app.goTo(box ?? '')) {
              const t = (box ?? '').trim();
              app.notify(/^(?:.*!)?\$?[A-Za-z]{1,3}\$?[0-9]+(?::\$?[A-Za-z]{1,3}\$?[0-9]+)?$/.test(t) && !t.includes('!')
                ? '"' + t + '" is outside this sheet, which has columns A to ' + colToName(MAX_COLS - 1) + ' and ' + MAX_ROWS.toLocaleString('en-US') + ' rows.'
                : '"' + t + '" is not a cell or range like B7 or A1:C10.');
            }
            setBox(null);
            // focus the grid now and again after React has drawn the new selection (a switched sheet redraws the grid)
            app.focusGrid(); requestAnimationFrame(() => app.focusGrid());
          } else if (e.key === 'Escape') { setBox(null); app.focusGrid(); }
        }}
      />
      <span className="fx" aria-hidden="true">fx</span>
      <FormulaInput app={app} source="bar" className="barinput" ariaLabel={'Contents of ' + label} />
    </div>
  );
}

export function SheetTabs({ app }: { app: App }) {
  const [menu, setMenuId] = useState<number | null>(null);
  const [menuAt, setMenuAt] = useState({ x: 0, y: 0 });
  // The tab list scrolls sideways, so its menu is placed in viewport coordinates instead of inside it (it would be clipped).
  const setMenu = (id: number | null, el?: Element | null, x?: number) => {
    if (id !== null && el) { const r = el.getBoundingClientRect(); setMenuAt({ x: Math.min(x ?? r.left, window.innerWidth - 200), y: r.top }); }
    setMenuId(id);
  };
  const [renaming, setRenaming] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  const ref = useOutside(menu !== null, () => setMenu(null));
  const wb = app.doc.wb;
  const finish = (ok: boolean) => {
    if (renaming === null) return;
    if (ok) {
      const e = app.renameSheet(renaming, draft);
      if (e) { setErr(e); return; }
    }
    setErr('');
    setRenaming(null);
    app.focusGrid();
  };
  const startRename = (id: number) => { setDraft(wb.sheet(id)!.name); setRenaming(id); setMenu(null); setErr(''); };
  return (
    <div className="tabs" ref={ref}>
      <button type="button" className="tb" aria-label="Add sheet" title="Add sheet" onMouseDown={keep} onClick={() => { if (app.editing) app.commitEdit(); app.addSheet(); app.focusGrid(); }}><Plus size={17} /></button>
      <div className="tablist" role="tablist">
        {wb.sheets.map((s) => (
          <div key={s.id} className={'tab' + (s.id === app.sheet ? ' on' : '')} role="tab" aria-selected={s.id === app.sheet}
            onPointerDown={(e) => { if (renaming === s.id) return; e.preventDefault(); if (s.id !== app.sheet) app.switchSheet(s.id); if (!app.editing) app.focusGrid(); }}
            onDoubleClick={() => startRename(s.id)}
            onContextMenu={(e) => { e.preventDefault(); setMenu(s.id, e.currentTarget, e.clientX); }}>
            {renaming === s.id ? (
              <input autoFocus className="tabedit" value={draft} aria-label="Sheet name" onChange={(e) => { setDraft(e.target.value); setErr(''); }}
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); }}
                onBlur={() => finish(true)} />
            ) : <span>{s.name}</span>}
            {s.id === app.sheet && renaming !== s.id && (
              <button type="button" className="tabmenu" aria-label={'Options for ' + s.name} onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); setMenu(menu === s.id ? null : s.id, e.currentTarget.closest('.tab')); }}><ChevronDown size={14} /></button>
            )}
          </div>
        ))}
      </div>
      {menu !== null && wb.sheet(menu) && (
        <div className="menu up" role="menu" style={{ position: 'fixed', left: menuAt.x, top: 'auto', bottom: window.innerHeight - menuAt.y + 4 }}>
          <button type="button" role="menuitem" onClick={() => startRename(menu)}>Rename</button>
          <button type="button" role="menuitem" disabled={wb.sheets.length < 2} title={wb.sheets.length < 2 ? 'A spreadsheet keeps at least one sheet' : undefined} onClick={() => { const id = menu; setMenu(null); app.deleteSheet(id); app.focusGrid(); }}>Delete</button>
        </div>
      )}
      {err && <div className="tab-err" role="alert">{err}</div>}
    </div>
  );
}

export function StatusBar({ app }: { app: App }) {
  const s = app.sel;
  let sum = 0, count = 0, nums = 0;
  const sh = app.doc.wb.sheet(app.sheet);
  if (sh && (s.r1 !== s.r2 || s.c1 !== s.c2)) {
    const area = (s.r2 - s.r1 + 1) * (s.c2 - s.c1 + 1);
    const visit = (r: number, c: number) => {
      const v = app.doc.wb.value(app.sheet, r, c);
      if (v === null || v === '') return;
      count++;
      if (typeof v === 'number') { sum += v; nums++; }
    };
    if (area > sh.cells.size) { for (const k of sh.cells.keys()) { const r = keyRow(k), c = keyCol(k); if (r >= s.r1 && r <= s.r2 && c >= s.c1 && c <= s.c2) visit(r, c); } }
    else for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) visit(r, c);
  }
  const f = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n);
  const rc = app.recalc;
  return (
    <div className="status" aria-live="polite">
      <span className="recalc" title="Measured in your browser on the last change: only the cells that depend on it were recalculated.">
        {app.recalcKind === 'open' ? 'Opened: ' + rc.recomputed.toLocaleString('en-US') + ' formulas calculated in' : 'Last change: ' + rc.recomputed.toLocaleString('en-US') + ' cell' + (rc.recomputed === 1 ? '' : 's') + ' recalculated in'} {rc.ms < 1 ? rc.ms.toFixed(2) : rc.ms.toFixed(1)} ms{rc.cycles ? ' · ' + rc.cycles + ' in a loop' : ''}
      </span>
      {count > 0 && (
        <span className="agg">
          {nums > 0 && <>Sum: <b>{f(sum)}</b> · Average: <b>{f(sum / nums)}</b> · </>}Count: <b>{count.toLocaleString('en-US')}</b>
        </span>
      )}
    </div>
  );
}

export function SaveBadge({ app }: { app: App }) {
  if (app.save === 'error') return <span className="save bad" title={app.saveError}><CloudOff size={15} /> Not saved</span>;
  if (app.save === 'saving' && app.otherTabChanged) return <span className="save bad" title="Another tab saved newer changes. Choose a copy in the banner."><CloudOff size={15} /> Saving paused</span>;
  if (app.save === 'saving') return <span className="save"><Loader2 size={15} className="spin" /> Saving…</span>;
  if (app.save === 'saved') return <span className="save" title="Saved in this browser (IndexedDB). Nothing is sent to a server."><Cloud size={15} /> Saved in this browser</span>;
  return <span className="save" title="Real CO2 data from Our World in Data. Edits are saved in this browser only."><Cloud size={15} /> OWID CO2 data</span>;
}
