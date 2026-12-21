// The stage: the slide fitted to the workspace, its overlay (selection, handles, guides, caret) and the hidden textarea.
import { useEffect, useLayoutEffect } from 'react';
import { DeckStore, Edit } from './store';
import { SlideView } from './SlideView';
import { W, H, bbox } from './model';
import { HANDLES, txOf, rectAt, rangeRects } from './stageGeom';
import { useStageState } from './stageState';
import { makePointer } from './stagePointer';
import { useStageKeys } from './stageKeys';
// The canvas: pointer gestures (select, move, resize, marquee, smart guides), and text editing
// through one hidden textarea. The caret and selection are drawn by us from the model,
// so typing behaves the same in Chromium, WebKit and Firefox.

export function Stage({ s }: { s: DeckStore }) {
  const st = useStageState(s);
  const { ws, ta, scale, setScale, off, setOff, guides, marquee, drawBox, caret, setCaret, selRects, setSelRects, goalX, composing, mirror, ed, slideRect, fitFor } = st;
  // fit the 960x540 slide into the workspace
  useLayoutEffect(() => {
    const el = ws.current!;
    const fit = () => {
      const pad = el.clientWidth < 600 ? 10 : 32;
      const k = Math.max(0.1, Math.min((el.clientWidth - pad * 2) / W, (el.clientHeight - pad * 2) / H));
      setScale(k);
      const narrow = el.clientWidth < 600;
      setOff({ x: Math.max(pad, (el.clientWidth - W * k) / 2), y: narrow ? pad : Math.max(pad, (el.clientHeight - H * k) / 2) });
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, []);


  // a text box grows to fit its text while you type or paste, up to the bottom of the slide
  useLayoutEffect(() => {
    if (!ed) { fitFor.current = null; return; }
    const tx = txOf(ed.id), e = s.el(ed.id); if (!tx || !e || e.type !== 'text') return;
    const prev = fitFor.current; fitFor.current = { id: ed.id, paras: e.paras };
    if (!prev || prev.id !== ed.id || prev.paras === e.paras) return; // only after the text itself changed
    let need = 16; for (const c of Array.from(tx.children)) need += (c as HTMLElement).offsetHeight;
    if (need > e.h + 1 && e.y + e.h < H) s.fitHeight(ed.id, Math.ceil(need));
  });

  // caret, selection highlight and the textarea mirror follow the model after every render
  useLayoutEffect(() => {
    if (!ed) { if (caret) setCaret(null); if (selRects.length) setSelRects([]); return; }
    const tx = txOf(ed.id); if (!tx) return;
    const sr = slideRect();
    const disp = ed.compose ? Math.min(ed.a, ed.f) + ed.compose.length : ed.f;
    const r = rectAt(tx, disp);
    const c = r ? { x: (r.left - sr.left) / scale, y: (r.top - sr.top) / scale, h: r.height / scale } : null;
    if (JSON.stringify(c) !== JSON.stringify(caret)) setCaret(c);
    const [a, b] = ed.a < ed.f ? [ed.a, ed.f] : [ed.f, ed.a];
    const rs = ed.compose ? [] : rangeRects(tx, a, b).map((x) => ({ x: (x.left - sr.left) / scale, y: (x.top - sr.top) / scale, w: x.width / scale, h: x.height / scale }));
    if (JSON.stringify(rs) !== JSON.stringify(selRects)) setSelRects(rs);
    const t = ta.current!;
    if (!composing.current) {
      const want = a === b ? '' : s.flat().s.slice(a, b);
      if (t.value !== want || mirror.current !== want) { t.value = want; mirror.current = want; }
      if (want) t.select();
    }
    const act = document.activeElement;
    if (act !== t && !(act instanceof HTMLInputElement || act instanceof HTMLSelectElement || (act instanceof HTMLTextAreaElement && act !== t))) t.focus({ preventScroll: true });
  });

  useEffect(() => { if (!ed) { goalX.current = null; if (document.activeElement === ta.current) ta.current!.blur(); } }, [ed]);

  const { onPointerDown, onPointerMove, onPointerUp } = makePointer(st);
  const { lineMove, lineEdge, onKeyDown } = useStageKeys(st);
  const sel = ed ? [] : s.selected;
  const b = sel.length ? bbox(sel) : null;
  const compose = ed && ed.compose !== null ? { at: Math.min(ed.a, ed.f), text: ed.compose } : null;
  const linked = s.slide.els.filter((e) => e.link);

  return (
    <div
      ref={ws}
      className={'workspace' + (s.drawTool ? ' drawing' : '')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="stage" style={{ left: off.x, top: off.y, width: W, height: H, transform: 'scale(' + scale + ')' }}>
        <SlideView slide={s.slide} compose={compose} editId={ed?.id} />
        <div className="overlay" aria-hidden="true">
          {ed && (() => { const e = s.el(ed.id); return e ? <div className="editbox" style={{ left: e.x, top: e.y, width: e.w, height: e.h }} /> : null; })()}
          {selRects.map((r, i) => <div key={i} className="textsel" style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />)}
          {caret && <div className={'caret' + (ed && ed.compose !== null ? ' composing' : '')} style={{ left: caret.x, top: caret.y, height: caret.h, width: Math.max(1.5, 1.5 / scale) }} />}
          {b && <div className="selbox" style={{ left: b.x, top: b.y, width: b.w, height: b.h, borderWidth: 1 / scale }} />}
          {b && sel.length === 1 && HANDLES.map(([k, fx, fy]) => (
            <div key={k} className="handle" data-h={k} style={{ left: b.x + fx * b.w, top: b.y + fy * b.h, cursor: k + '-resize', transform: 'translate(-50%,-50%) scale(' + 1 / scale + ')' }} />
          ))}
          {guides.map((g, i) => <div key={i} className={'sguide ' + g.dir} style={g.dir === 'v' ? { left: g.at, width: Math.max(1, 1 / scale) } : { top: g.at, height: Math.max(1, 1 / scale) }} />)}
          {drawBox && <div className="drawbox" style={{ left: drawBox.x, top: drawBox.y, width: drawBox.w, height: drawBox.h, borderRadius: s.drawTool === 'ellipse' ? '50%' : 0, borderStyle: s.drawTool === 'text' ? 'dotted' : undefined }} />}
          {marquee && <div className="marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />}
        </div>
        {linked.map((e) => {
          const v = s.live.get(e.id);
          const stale = v && v.ok && v.stale, err = v && !v.ok;
          if (!stale && !err && !s.sel.has(e.id)) return null;
          if (!s.sel.has(e.id)) return (
            <button type="button" key={e.id} className={'linked-badge' + (err ? ' err' : '')} title={err ? 'Link broken: ' + (v as { error: string }).error : 'The sheet changed. Click to update.'} aria-label={err ? 'Link broken' : 'The sheet changed: update this object'}
              style={{ left: e.x + e.w, top: e.y, transform: 'translate(-50%, -50%) scale(' + Math.min(2.2, 1 / scale) + ')' }}
              onMouseDown={(ev) => ev.stopPropagation()} onClick={() => (err ? s.select([e.id]) : s.updateLinked([e.id]))}>{err ? '!' : '↻'}</button>
          );
          return (
            <div key={e.id} className={'linked-chip' + (stale ? ' stale' : '') + (err ? ' err' : '')} style={{ left: e.x + e.w, top: e.y - 6, transform: 'translate(-100%, -100%) scale(' + Math.min(2.2, 1 / scale) + ')' }}>
              <span>{err ? 'Link broken: ' + (v as { error: string }).error : stale ? 'The sheet changed' : 'Linked to ' + e.link!.sheet + '!' + e.link!.range}</span>
              {stale && <button type="button" onClick={() => s.updateLinked([e.id])}>Update</button>}
              <a href={'/sheets#' + encodeURIComponent(e.link!.sheet) + '!' + e.link!.range} target="_blank" rel="noopener">Open sheet</a>
            </div>
          );
        })}
      </div>
      <textarea
        ref={ta}
        className="ime"
        aria-label={ed ? 'Text box editor' : 'Text input'}
        autoCapitalize="sentences"
        autoComplete="off"
        spellCheck={false}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onBlur={() => { /* clicking the stoolbar keeps editing; the next canvas click decides */ }}
        style={caret ? { left: off.x + caret.x * scale, top: off.y + caret.y * scale, height: Math.max(16, caret.h * scale) } : { left: 0, top: 0 }}
      />
    </div>
  );
}

export type { Edit };
