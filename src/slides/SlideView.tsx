// The one renderer. Editor canvas, filmstrip, present mode, explode view and the printed PDF
// all draw a slide through SlideView, so what you export is what you saw.
import type { El, Slide, ChartSnap, TableSnap } from './model';
import { W, H } from './model';
import { toFlat, splice, B, I, U, Paras } from './text';
void B; void I; void U;

export const COMPOSE = 8;
export const SERIES = ['#1f6feb', '#e2a400', '#15803d', '#be185d', '#7c3aed', '#0e7490'];

/** Paragraphs with flat offsets on every node, so the editor can map DOM positions to the model. */
function TextBody({ paras }: { paras: Paras }) {
  let o = 0;
  return (
    <>
      {paras.map((p, pi) => {
        const start = o;
        const spans = p.map((r, ri) => {
          const at = o; o += r.t.length;
          if (!r.t) return null;
          const cls = [r.b && 'b', r.i && 'i', r.u && 'u', (r as { c?: boolean }).c && 'c'].filter(Boolean).join(' ');
          return <span key={ri} data-o={at} className={cls || undefined}>{r.t}</span>;
        });
        const empty = p.every((r) => !r.t);
        o += 1; // the paragraph break
        return <p key={pi} data-o={start} dir="auto">{empty ? <br /> : spans}</p>;
      })}
    </>
  );
}

function withCompose(paras: Paras, at: number, t: string): Paras {
  // the IME's unconfirmed text is shown in place, underlined, but is not in the document yet
  const m = new Array<number>(t.length).fill(COMPOSE);
  return markCompose(splice(toFlat(paras), at, at, { s: t, m }));
}
function markCompose(g: { s: string; m: number[] }): Paras {
  const out: Paras = [[]];
  let cur = '', mk = -1;
  const flush = () => { if (cur) { const r: Record<string, unknown> = { t: cur }; if (mk & B) r.b = true; if (mk & I) r.i = true; if (mk & U) r.u = true; if (mk & COMPOSE) r.c = true; out[out.length - 1].push(r as never); } cur = ''; };
  for (let i = 0; i < g.s.length; i++) {
    if (g.s[i] === '\n') { flush(); out.push([]); mk = -1; continue; }
    if (g.m[i] !== mk) { flush(); mk = g.m[i]; }
    cur += g.s[i];
  }
  flush();
  return out.map((p) => (p.length ? p : [{ t: '' }]));
}

/** Axis ticks on round steps (1, 2, 2.5 or 5 times a power of ten), about four of them. */
function niceTicks(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), n = raw / p;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  const out: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + step * 1e-9; t += step) out.push(Number(t.toPrecision(12)));
  return out;
}
/** Legend rows: items flow left to right and wrap before they run into each other. */
function legendRows(names: string[], width: number): { x: number; row: number }[] {
  let x = 0, row = 0;
  return names.map((name) => {
    const w = 26 + name.length * 6.4;
    if (x > 0 && x + w > width) { x = 0; row++; }
    const at = { x, row }; x += w;
    return at;
  });
}
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
const fmtN = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : String(Number(v.toPrecision(3))));

export function Chart({ snap, w, h, title }: { snap: ChartSnap; w: number; h: number; title: string }) {
  const names = snap.series.map((s) => s.name + (s.values.every((v) => v === null) ? ' (no data)' : ''));
  const lg = legendRows(names, w - 44 - 10);
  const top = title ? 34 : 10, legend = 24 + 14 * Math.max(...lg.map((l) => l.row), 0), left = 44, bottom = 26, right = 10;
  const pw = w - left - right, ph = h - top - legend - bottom;
  const all = snap.series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const min = Math.min(0, ...all), max = niceMax(Math.max(0, ...all));
  const lo = min < 0 ? -niceMax(-min) : 0, span = max - lo || 1;
  const y = (v: number) => top + legend + ph - ((v - lo) / span) * ph;
  const n = snap.labels.length, gw = pw / Math.max(1, n), k = snap.series.length;
  const bw = Math.max(1, (gw * 0.78) / k);
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(pw / 46))));
  const ticks = niceTicks(lo, lo + span);
  return (
    <svg className="chart" width={w} height={h} viewBox={'0 0 ' + w + ' ' + h} role="img" aria-label={(title || 'Chart') + ': ' + snap.series.map((s) => s.name).join(', ')}>
      {title && <text x={left} y={22} className="ct">{title}</text>}
      {snap.series.map((s, i) => (
        <g key={i} transform={'translate(' + (left + lg[i].x) + ',' + (top + 4 + lg[i].row * 14) + ')'}>
          <rect width={10} height={10} y={1} rx={2} fill={SERIES[i % SERIES.length]} />
          <text x={15} y={10} className="cl">{names[i]}</text>
        </g>
      ))}
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={left} x2={w - right} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'gl'} />
          <text x={left - 6} y={y(t) + 4} className="cy">{fmtN(t)}</text>
        </g>
      ))}
      {snap.labels.map((lab, j) => (
        <g key={j}>
          {snap.series.map((s, i) => {
            const v = s.values[j]; if (v === null) return null;
            const x = left + j * gw + (gw - bw * k) / 2 + i * bw, y0 = y(Math.max(0, v)), y1 = y(Math.min(0, v));
            return <rect key={i} x={x} y={y0} width={Math.max(0.5, bw - (k > 1 ? 1 : 0))} height={Math.max(0.5, y1 - y0)} fill={SERIES[i % SERIES.length]}><title>{lab + ' · ' + s.name + ': ' + v}</title></rect>;
          })}
          {j % every === 0 && <text x={left + j * gw + gw / 2} y={h - 8} className="cx">{lab}</text>}
        </g>
      ))}
    </svg>
  );
}

export function Table({ snap, size }: { snap: TableSnap; size: number }) {
  return (
    <table className="ltable" style={{ fontSize: size }}>
      {snap.head.length > 0 && <thead><tr>{snap.head.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>}
      <tbody>{snap.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={/^-?[\d,.]+%?$/.test(c) ? 'num' : undefined}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

export interface ElOpts { compose?: { at: number; text: string } | null; layer?: string }
// not memoised: the store edits elements in place, and a slide has tens of elements, not thousands
export function ElView({ e, compose, links }: { e: El; compose?: { at: number; text: string } | null; links?: boolean }) {
  const paras = compose ? withCompose(e.paras, compose.at, compose.text) : e.paras;
  const title = e.paras.map((p) => p.map((r) => r.t).join('')).join(' ').trim();
  const box = { left: e.x, top: e.y, width: e.w, height: e.h };
  if (e.type === 'chart' && e.chart) return <div className="el chart-el" data-id={e.id} style={{ ...box, background: e.fill }}><Chart snap={e.chart} w={e.w} h={e.h} title={title} /></div>;
  if (e.type === 'table' && e.table) return <div className="el table-el" data-id={e.id} style={{ ...box, background: e.fill, color: e.color }}><Table snap={e.table} size={e.size} /></div>;
  const tx = (
    <div className={'tx v-' + e.valign} style={{ fontSize: e.size, color: e.color, textAlign: e.align === 'left' ? 'start' : e.align }}>
      <TextBody paras={paras} />
      {e.ph && !compose && paras.every((p) => p.every((r) => !r.t)) && <div className="tx-ph" aria-hidden="true">{e.ph}</div>}
    </div>
  );
  return (
    <div className={'el ' + e.type + (e.mono ? ' mono' : '')} data-id={e.id} style={box}>
      {e.type !== 'text' && <div className="shape" style={{ background: e.fill || 'transparent', border: e.stroke ? '2px solid ' + e.stroke : undefined, borderRadius: e.type === 'ellipse' ? '50%' : e.radius }} />}
      {e.href && links ? <a className="tx-link" href={e.href} target="_blank" rel="noopener noreferrer">{tx}</a> : tx}
    </div>
  );
}

export function SlideView({ slide, compose, editId, links, className, style }: { slide: Slide; compose?: { at: number; text: string } | null; editId?: string; links?: boolean; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={'slide' + (className ? ' ' + className : '')} style={{ width: W, height: H, background: slide.bg, ...style }}>
      {slide.els.map((e) => <ElView key={e.id} e={e} compose={editId === e.id ? compose : null} links={links} />)}
    </div>
  );
}
