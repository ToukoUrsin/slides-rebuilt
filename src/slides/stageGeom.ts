// Geometry helpers of the stage: caret and selection rectangles from DOM ranges, hit testing, handles.
import { El } from './model';

export const HANDLES: [string, number, number][] = [['nw', 0, 0], ['n', 0.5, 0], ['ne', 1, 0], ['e', 1, 0.5], ['se', 1, 1], ['s', 0.5, 1], ['sw', 0, 1], ['w', 0, 0.5]];
export const SNAP = 6;
export type Guide = { dir: 'v' | 'h'; at: number };
export type Drag =
  | { kind: 'move'; p0: { x: number; y: number }; before: string; o: El[]; moved: boolean }
  | { kind: 'resize'; h: string; p0: { x: number; y: number }; before: string; o: El }
  | { kind: 'marquee'; p0: { x: number; y: number }; add: Set<string> }
  | { kind: 'draw'; t: 'rect' | 'ellipse' | 'text'; p0: { x: number; y: number }; box: { x: number; y: number; w: number; h: number } | null }
  | { kind: 'text'; id: string; anchor: number };

// ---------- DOM <-> model positions ----------
export function txOf(id: string): HTMLElement | null { return document.querySelector('.stage .slide [data-id="' + CSS.escape(id) + '"] .tx'); }

export function domPoint(tx: HTMLElement, pos: number): [Node, number] {
  const ps = tx.querySelectorAll('p');
  for (const p of ps) {
    const o = +p.dataset.o!, spans = p.querySelectorAll<HTMLElement>('span[data-o]');
    const len = [...spans].reduce((n, s) => n + (s.textContent || '').length, 0);
    if (pos < o || pos > o + len) continue;
    if (!spans.length) return [p, 0];
    let last: [Node, number] | null = null;
    for (const s of spans) {
      const so = +s.dataset.o!, t = s.firstChild!, L = (t.textContent || '').length;
      if (pos >= so && pos < so + L) return [t, pos - so];
      if (pos === so + L) last = [t, L];
    }
    if (last) return last;
  }
  const lp = ps[ps.length - 1];
  return lp ? [lp, lp.childNodes.length] : [tx, 0];
}

export function rectAt(tx: HTMLElement, pos: number): DOMRect | null {
  const [node, off] = domPoint(tx, pos);
  const r = document.createRange();
  if (node.nodeType !== 3) { const br = (node as Element).querySelector?.('br'); if (br) return br.getBoundingClientRect(); const pr = (node as Element).getBoundingClientRect(); return new DOMRect(pr.left, pr.top, 0, pr.height); }
  const L = node.textContent!.length;
  r.setStart(node, off); r.collapse(true);
  let rc = [...r.getClientRects()].filter((x) => x.height > 0);
  if (rc.length) return rc[rc.length - 1];
  // collapsed ranges have no box in some engines: measure the next or previous character
  if (off < L) { r.setStart(node, off); r.setEnd(node, off + 1); rc = [...r.getClientRects()].filter((x) => x.height > 0); if (rc.length) { const f = rc[0]; return new DOMRect(f.left, f.top, 0, f.height); } }
  if (off > 0) { r.setStart(node, off - 1); r.setEnd(node, off); rc = [...r.getClientRects()].filter((x) => x.height > 0); if (rc.length) { const f = rc[rc.length - 1]; return new DOMRect(f.right, f.top, 0, f.height); } }
  return null;
}

export function rangeRects(tx: HTMLElement, a: number, b: number): DOMRect[] {
  if (a === b) return [];
  const [n1, o1] = domPoint(tx, a), [n2, o2] = domPoint(tx, b);
  const r = document.createRange();
  try { r.setStart(n1, o1); r.setEnd(n2, o2); } catch { return []; }
  return [...r.getClientRects()].filter((x) => x.width > 0.5 && x.height > 0);
}

export function posFromNode(tx: HTMLElement, node: Node | null, off: number, total: number): number | null {
  if (!node || !tx.contains(node)) return null;
  if (node.nodeType === 3) { const s = node.parentElement?.closest<HTMLElement>('[data-o]'); return s ? +s.dataset.o! + off : null; }
  const el = node as HTMLElement;
  if (el.tagName === 'SPAN' && el.dataset.o) return +el.dataset.o + (off > 0 ? (el.textContent || '').length : 0);
  if (el.tagName === 'P') { const sp = el.querySelectorAll<HTMLElement>('span[data-o]'); if (!sp.length || off === 0) return +el.dataset.o!; const s = sp[Math.min(off, sp.length) - 1]; return +s.dataset.o! + (s.textContent || '').length; }
  const ps = tx.querySelectorAll<HTMLElement>('p');
  if (off >= ps.length) return total;
  return +ps[off].dataset.o!;
}

export function hit(tx: HTMLElement, x: number, y: number, total: number): number | null {
  const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null; caretRangeFromPoint?: (x: number, y: number) => Range | null };
  let node: Node | null = null, off = 0;
  if (d.caretPositionFromPoint) { const cp = d.caretPositionFromPoint(x, y); if (cp) { node = cp.offsetNode; off = cp.offset; } }
  else if (d.caretRangeFromPoint) { const r = d.caretRangeFromPoint(x, y); if (r) { node = r.startContainer; off = r.startOffset; } }
  const p = posFromNode(tx, node, off, total);
  if (p !== null) return p;
  const ps = tx.querySelectorAll('p');
  if (!ps.length) return 0;
  const first = ps[0].getBoundingClientRect(), last = ps[ps.length - 1].getBoundingClientRect();
  if (y < first.top) return 0;
  if (y > last.bottom) return total;
  return null;
}

