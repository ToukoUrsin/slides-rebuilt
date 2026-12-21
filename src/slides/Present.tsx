// Present mode, the exploded layer view and the print pages used by Export PDF.
import { useEffect, useMemo, useRef, useState } from 'react';
import { DeckStore } from './store';
import { SlideView } from './SlideView';
import { W, H, El } from './model';
import { plainText } from './text';

export function Present({ s }: { s: DeckStore }) {
  const i = s.present!;
  const [vw, setVw] = useState({ w: innerWidth, h: innerHeight });
  useEffect(() => {
    const r = () => setVw({ w: innerWidth, h: innerHeight });
    const k = (e: KeyboardEvent) => {
      const n = s.deck.slides.length;
      if (e.key === 'Escape') { s.present = null; s.go(i); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
      else if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter', 'n'].includes(e.key)) { s.present = Math.min(n - 1, i + 1); s.emit(); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(e.key)) { s.present = Math.max(0, i - 1); s.emit(); }
      else if (e.key === 'Home') { s.present = 0; s.emit(); }
      else if (e.key === 'End') { s.present = n - 1; s.emit(); }
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    const fs = () => { if (!document.fullscreenElement && s.present !== null && sawFs.current) { s.present = null; s.emit(); } if (document.fullscreenElement) sawFs.current = true; };
    addEventListener('resize', r); addEventListener('keydown', k, true); document.addEventListener('fullscreenchange', fs);
    return () => { removeEventListener('resize', r); removeEventListener('keydown', k, true); document.removeEventListener('fullscreenchange', fs); };
  }, [s, i]);
  const sawFs = useRef(false);
  const k = Math.min(vw.w / W, vw.h / H);
  return (
    <div className="present" role="dialog" aria-label={'Presenting slide ' + (i + 1)} onClick={(e) => { if ((e.target as HTMLElement).closest('a,button')) return; s.present = Math.min(s.deck.slides.length - 1, i + 1); s.emit(); }}>
      <div style={{ width: W * k, height: H * k }}>
        <SlideView slide={s.deck.slides[i]} links style={{ transform: 'scale(' + k + ')', transformOrigin: '0 0' }} />
      </div>
      <div className="present-label">Clone Hackathon build · not affiliated with Google</div>
      <div className="present-bar">
        <button type="button" onClick={() => { s.present = Math.max(0, i - 1); s.emit(); }} aria-label="Previous slide">‹</button>
        <span>{i + 1} / {s.deck.slides.length}</span>
        <button type="button" onClick={() => { s.present = Math.min(s.deck.slides.length - 1, i + 1); s.emit(); }} aria-label="Next slide">›</button>
        <button type="button" onClick={() => { s.present = null; s.go(i); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }}>Exit (Esc)</button>
      </div>
    </div>
  );
}

export function Explode({ s }: { s: DeckStore }) {
  const [open, setOpen] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  useEffect(() => { const t = requestAnimationFrame(() => setOpen(true)); return () => cancelAnimationFrame(t); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key.toLowerCase() === 'x') { e.preventDefault(); e.stopPropagation(); s.explode = false; s.emit(); } };
    addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true);
  }, [s]);
  const sl = s.slide;
  const isText = (e: El) => e.type === 'text';
  const layers = useMemo(() => {
    const blank = (e: El): El => ({ ...e, paras: [[{ t: '' }]] });
    const textOnly = (e: El): El => ({ ...e, type: 'text', fill: undefined, stroke: undefined });
    const shapes = sl.els.filter((e) => e.type === 'rect' || e.type === 'ellipse');
    const data = sl.els.filter((e) => e.type === 'chart' || e.type === 'table');
    const texts = sl.els.filter((e) => isText(e) || ((e.type === 'rect' || e.type === 'ellipse') && plainText(e.paras).trim()));
    return [
      { name: 'Background', note: sl.bg, slide: { ...sl, els: [] } },
      { name: 'Shapes', note: shapes.length + ' (fill, stroke, radius)', slide: { ...sl, bg: 'transparent', els: shapes.map(blank) } },
      { name: 'Linked data', note: data.length ? data.length + ' from the Sheets engine' : 'none on this slide', slide: { ...sl, bg: 'transparent', els: data } },
      { name: 'Text runs', note: texts.reduce((n, e) => n + e.paras.reduce((m, p) => m + p.length, 0), 0) + ' runs in ' + texts.length + ' boxes', slide: { ...sl, bg: 'transparent', els: texts.map(textOnly) } },
    ];
  }, [sl]);
  const sel = sl.els.slice().sort((a, b) => b.w * b.h - a.w * a.h)[Math.min(1, sl.els.length - 1)];
  const k = Math.min((innerWidth * 0.55) / W, (innerHeight * 0.55) / H);
  return (
    <div className="explode" role="dialog" aria-label="Slide layers" onMouseMove={(e) => setTilt({ x: (e.clientX / innerWidth - 0.5) * 16, y: (e.clientY / innerHeight - 0.5) * 10 })} onClick={() => { s.explode = false; s.emit(); }}>
      <div className="ex-head"><b>Slide {s.cur + 1}, layer by layer</b><span>The same renderer draws every layer. Shift+X or Esc to close.</span><span className="ex-clone">Clone Hackathon build · not affiliated with Google</span></div>
      <div className="ex-scene">
        <div className="ex-rig" style={{ width: W, height: H, transform: 'translate(-50%, -50%) scale(' + k + ')' + (open ? ' rotateX(' + (55 - tilt.y) + 'deg) rotateZ(' + (-32 + tilt.x) + 'deg) translateZ(-180px)' : '') }}>
          {[...layers, { name: 'Editor overlay', note: 'selection, handles, smart guides', slide: null }].map((L, i) => (
            <div key={L.name} className="ex-layer" style={{ transform: open ? 'translateZ(' + i * 95 + 'px)' : 'none', transitionDelay: i * 40 + 'ms' }}>
              {L.slide ? <SlideView slide={L.slide} className={i ? 'clear' : ''} /> : (
                <div className="ex-ui">
                  {sel && <div className="selbox" style={{ left: sel.x, top: sel.y, width: sel.w, height: sel.h }} />}
                  {sel && HANDLES8(sel)}
                  <div className="sguide v" style={{ left: W / 2, width: 1 }} />
                  <div className="sguide h" style={{ top: H / 2, height: 1 }} />
                </div>
              )}
              <div className="ex-label" style={{ opacity: open ? 1 : 0 }}><b>{L.name}</b> {L.note}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
export function HANDLES8(e: El) {
  return [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]].map(([fx, fy], i) => <div key={i} className="handle" style={{ left: e.x + fx * e.w, top: e.y + fy * e.h, transform: 'translate(-50%,-50%)' }} />);
}

export function PrintPages({ s }: { s: DeckStore }) {
  return <div className="print-root" aria-hidden="true">{s.deck.slides.map((sl) => <div key={sl.id} className="print-page"><SlideView slide={sl} links /></div>)}</div>;
}
