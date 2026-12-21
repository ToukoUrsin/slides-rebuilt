// Building blocks of the dossier deck: palette, text with **bold** and _italic_, headings, cards, numbers.
import N from '../../numbers.json';
import { El, Slide, text, shape, uid } from './model';
import type { Run, Paras } from './text';

export const LIVE = 'https://hk-clone-hackathon-hax-ba.fly.dev';
export const REPO = 'https://github.com/ToukoUrsin/slides-rebuilt';

export type NS = typeof N & { slides?: {
  suite?: { cases: number; passed: number; total: number; engines: string[] };
  pdf?: { words: number; within1px: number; unmatched: number; maxOff: number };
  linked?: { edits: number; bars: number; tableCells: number; mismatches: number };
} };
export const n = N as NS;
export const sl = n.slides;

export const INK = '#1f2328', MUTED = '#59636e', ACC = '#c2410c', BLUE = '#1f6feb', SOFT = '#f6f4f1', LINE = '#e1e4e8';

/** "plain **bold** _italic_" -> runs */
export function md(s: string): Run[] {
  const out: Run[] = [];
  const re = /\*\*(.+?)\*\*|_(.+?)_/g;
  let last = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ t: s.slice(last, m.index) });
    out.push(m[1] !== undefined ? { t: m[1], b: true } : { t: m[2], i: true });
    last = re.lastIndex;
  }
  if (last < s.length) out.push({ t: s.slice(last) });
  return out.length ? out : [{ t: '' }];
}
export const P = (...lines: string[]): Paras => lines.map(md);

export function head(kicker: string, title: string): El[] {
  return [
    shape('rect', 0, 0, 960, 6, ACC),
    text(46, 26, 700, 26, P(kicker.toUpperCase()), { size: 12, color: ACC }),
    text(46, 48, 868, 50, P('**' + title + '**'), { size: 28, color: INK }),
  ];
}
export function foot(i: number): El[] {
  return [text(46, 506, 600, 24, P('Slides, rebuilt · Touko Ursin · Clone Hackathon build · not affiliated with Google'), { size: 11, color: MUTED }), text(780, 506, 134, 24, P(String(i)), { size: 11, color: MUTED, align: 'right' })];
}
export const S = (els: El[], i: number, bg = '#ffffff'): Slide => ({ id: uid(), bg, els: [...els, ...foot(i)] });
export const card = (x: number, y: number, w: number, h: number, paras: Paras, o: Partial<El> = {}) => [
  shape('rect', x, y, w, h, o.fill || SOFT, { radius: 8 }),
  text(x + 6, y + 6, w - 12, h - 12, paras, { size: 15, color: INK, ...o, fill: undefined }),
];
export const box = (x: number, y: number, w: number, h: number, label: string, fill: string, color = '#ffffff') =>
  shape('rect', x, y, w, h, fill, { radius: 6, paras: P(label), size: 13, color });

export const fx = (v: number, d = 1) => v.toFixed(d);

export type Add = (els: El[], bg?: string) => void;
