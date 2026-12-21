// Dialogs: link a chart or table from the sheet, keyboard shortcuts, open a deck.
import { useEffect, useState } from 'react';
import { BarChart3, Table2, Keyboard } from 'lucide-react';
import { DeckStore } from './store';
import { sheetsDoc } from './linked';
import { MOD } from './useStore';

export function LinkDialog({ s }: { s: DeckStore }) {
  const [names, setNames] = useState<string[]>([]);
  const [kind, setKind] = useState<'chart' | 'table'>('chart');
  const [sheet, setSheet] = useState('Compare');
  const [range, setRange] = useState('A3:C29');
  const [header, setHeader] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { sheetsDoc(true).then((d) => setNames(d.wb.sheets.map((x) => x.name))).catch((e) => setErr(e.message)); }, []);
  // checked as you type, so a typo shows next to the field before Insert
  const bad = /^\s*[A-Za-z]{1,3}[1-9]\d*\s*:\s*[A-Za-z]{1,3}[1-9]\d*\s*$/.test(range) ? '' : range.trim() ? 'A range is two corners, like A3:C29.' : 'Type the range to show, like A3:C29.';
  const badH = kind === 'table' && header.trim() && !/^\s*[A-Za-z]{1,3}[1-9]\d*\s*$/.test(header) ? 'The header row is one cell, like A3.' : '';
  const go = async () => { if (bad || badH) return; setErr(''); const e = await s.insertLinked(kind, { sheet, range: range.trim(), ...(kind === 'table' && header.trim() ? { header: header.trim() } : {}) }); if (e) setErr(e); };
  return (
    <div className="dlg-back" onMouseDown={() => { s.dialog = null; s.emit(); }}>
      <div className="dlg" role="dialog" aria-modal="true" aria-labelledby="ld-h" onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') { s.dialog = null; s.emit(); } e.stopPropagation(); }}>
        <h2 id="ld-h">Insert from Sheets, rebuilt</h2>
        <p className="muted">The object stays linked to the spreadsheet in this browser. When the sheet changes, the slide shows Update.</p>
        <div className="seg" role="radiogroup" aria-label="Kind">
          <button type="button" role="radio" aria-checked={kind === 'chart'} className={kind === 'chart' ? 'on' : ''} onClick={() => { setKind('chart'); setRange('A3:C29'); }}><BarChart3 size={15} /> Chart</button>
          <button type="button" role="radio" aria-checked={kind === 'table'} className={kind === 'table' ? 'on' : ''} onClick={() => { setKind('table'); setRange('A24:D29'); setHeader('A3'); }}><Table2 size={15} /> Table</button>
        </div>
        <label>Sheet<select value={sheet} onChange={(e) => setSheet(e.target.value)}>{(names.length ? names : [sheet]).map((n) => <option key={n}>{n}</option>)}</select></label>
        <label>Range<input value={range} onChange={(e) => { setRange(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') void go(); }} placeholder="A3:C29" autoFocus spellCheck={false} aria-invalid={!!bad} aria-describedby="ld-rerr" /></label>
        {bad && <p className="err field-err" id="ld-rerr">{bad}</p>}
        {kind === 'table' && <label>Header row (optional)<input value={header} onChange={(e) => { setHeader(e.target.value); setErr(''); }} placeholder="A3" spellCheck={false} aria-invalid={!!badH} /></label>}
        {badH && <p className="err field-err">{badH}</p>}
        <p className="hint">{kind === 'chart' ? 'First row: series names. First column: labels. Up to 60 rows and 6 value columns.' : 'Up to 20 rows and 8 columns.'}</p>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="dlg-act"><button type="button" className="ghost" onClick={() => { s.dialog = null; s.emit(); }}>Cancel</button><button type="button" className="primary" onClick={go} disabled={!!(bad || badH)}>Insert</button></div>
      </div>
    </div>
  );
}

export const SHORTCUTS: [string, string][] = [
  ['Edit text in a box', 'Double-click, or Enter'], ['Stop editing', 'Esc'], ['Bold / italic / underline', MOD + 'B / I / U'], ['Undo / redo', MOD + 'Z / ' + MOD + 'Y'],
  ['Select all', MOD + 'A'], ['Duplicate', MOD + 'D'], ['Delete', 'Delete'], ['Nudge (1 px with Shift)', 'Arrow keys'], ['Move without snapping', 'Hold Alt while dragging'],
  ['Keep aspect ratio', 'Shift while resizing a corner'], ['Next / previous object', 'Tab / Shift+Tab'], ['Bring forward / send backward', MOD + '↑ / ' + MOD + '↓'],
  ['New slide', MOD + 'M'], ['Next / previous slide', 'Page Down / Page Up'], ['Move slide (filmstrip focused)', MOD + '↑ / ' + MOD + '↓'],
  ['Present', MOD + 'Enter'], ['Explode the slide into layers', 'Shift+X'], ['Export PDF', MOD + 'P'], ['This list', MOD + '/'],
];

export function Dialogs({ s }: { s: DeckStore }) {
  const close = () => { s.dialog = null; s.emit(); };
  if (s.dialog === 'link') return <LinkDialog s={s} />;
  if (s.dialog === 'shortcuts') return (
    <div className="dlg-back" onMouseDown={close}>
      <div className="dlg wide" role="dialog" aria-modal="true" aria-labelledby="sc-h" onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') close(); e.stopPropagation(); }}>
        <h2 id="sc-h"><Keyboard size={18} /> Keyboard shortcuts</h2>
        <dl className="keys">{SHORTCUTS.map(([a, b]) => <div key={a}><dt>{a}</dt><dd><kbd>{b}</kbd></dd></div>)}</dl>
        <div className="dlg-act"><button type="button" className="primary" autoFocus onClick={close}>Close</button></div>
      </div>
    </div>
  );
  if (s.dialog === 'open') return (
    <div className="dlg-back" onMouseDown={close}>
      <div className="dlg" role="dialog" aria-modal="true" aria-labelledby="op-h" onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') close(); e.stopPropagation(); }}>
        <h2 id="op-h">Your presentations in this browser</h2>
        <ul className="decklist">
          <li><a href="/">The dossier (original, read-only)</a></li>
          {s.decks.map((d) => <li key={d.id}><a href={'/d/' + d.id}>{d.deck.title}</a> <span className="muted">{d.deck.slides.length} slides · {new Date(d.savedAt).toLocaleString()}</span></li>)}
        </ul>
        <div className="dlg-act"><button type="button" className="primary" autoFocus onClick={close}>Close</button></div>
      </div>
    </div>
  );
  return null;
}

// ---------- present, explode, print ----------
