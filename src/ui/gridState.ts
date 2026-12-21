// The grid's state in one hook: refs, the scroll view, column edges and the visible window.
import { useMemo, useRef, useState } from 'react';
import type { App } from '../state/app';
import { ROW_H } from '../state/doc';
import { bsearch, type Drag } from './gridGeom';

export function useGridState(app: App, onMenu: (x: number, y: number) => void) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const colHeadRef = useRef<HTMLDivElement>(null);
  const rowHeadRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, left: 0, w: 1200, h: 800 });
  const drag = useRef<Drag | null>(null);
  const touch = useRef<{ x: number; y: number; r: number; c: number; moved: boolean } | null>(null);
  const touchAt = useRef(-1e9); // last touch pointerdown, to tell a long press from a double tap
  const [guide, setGuide] = useState<number | null>(null);
  const raf = useRef(0);

  const sheet = app.sheet;
  const rows = app.rowCount(), cols = app.colCount();
  const ui = app.doc.ui.get(sheet);
  const colX = useMemo(() => {
    const a = new Float64Array(cols + 1);
    for (let c = 0; c < cols; c++) a[c + 1] = a[c] + app.doc.width(sheet, c);
    return a;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.version, sheet, cols]);
  const totalW = colX[cols], totalH = rows * ROW_H;
  function applyHeaders(top: number, left: number) {
    if (colHeadRef.current) colHeadRef.current.style.transform = `translateX(${-left}px)`;
    if (rowHeadRef.current) rowHeadRef.current.style.transform = `translateY(${-top}px)`;
  }
  const onScroll = () => {
    const el = bodyRef.current!;
    applyHeaders(el.scrollTop, el.scrollLeft);
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => setView((v) => ({ ...v, top: el.scrollTop, left: el.scrollLeft })));
  };

  // visible window (+ overscan)
  const r0 = Math.max(0, Math.floor(view.top / ROW_H) - 3);
  const r1 = Math.min(rows - 1, Math.ceil((view.top + view.h) / ROW_H) + 3);
  const c0 = Math.max(0, bsearch(colX, view.left) - 1);
  const c1 = Math.min(cols - 1, bsearch(colX, view.left + view.w) + 1);
  return { app, onMenu, bodyRef, colHeadRef, rowHeadRef, view, setView, drag, touch, touchAt, guide, setGuide, raf, sheet, rows, ui, colX, totalW, applyHeaders, onScroll, r0, r1, c0, c1, cols, totalH };
}
export type GridState = ReturnType<typeof useGridState>;
