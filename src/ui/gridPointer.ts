// Pointer handling of the grid: select and drag ranges, the fill handle, header clicks, column resize and autofit.
import { PointerEvent as RPE } from 'react';
import { ROW_H } from '../state/doc';
import { keyCol } from '../engine/address';
import { display } from '../engine/format';
import { textWidth } from './FormulaInput';
import { bsearch } from './gridGeom';
import type { GridState } from './gridState';

export function makeGridPointer(st: GridState) {
  const { app, bodyRef, drag, touch, touchAt, setGuide, sheet, rows, ui, colX, r1, c1, cols } = st;
  const hit = (e: { clientX: number; clientY: number }) => {
    const el = bodyRef.current!;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left + el.scrollLeft, y = e.clientY - rect.top + el.scrollTop;
    return { r: Math.max(0, Math.min(rows - 1, Math.floor(y / ROW_H))), c: Math.max(0, Math.min(cols - 1, bsearch(colX, x))) };
  };

  const autoScroll = (e: RPE) => {
    const el = bodyRef.current!;
    const rect = el.getBoundingClientRect();
    if (e.clientY > rect.bottom - 16) el.scrollTop += ROW_H;
    else if (e.clientY < rect.top + 8) el.scrollTop -= ROW_H;
    if (e.clientX > rect.right - 16) el.scrollLeft += 40;
    else if (e.clientX < rect.left + 8) el.scrollLeft -= 40;
  };

  // ---------- body pointer ----------
  const onBodyDown = (e: RPE<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.fi, .err-tip')) return;
    const { r, c } = hit(e);
    if (e.pointerType === 'touch') { touch.current = { x: e.clientX, y: e.clientY, r, c, moved: false }; touchAt.current = performance.now(); return; }
    const pr = app.pointRef;
    if (app.editing && e.shiftKey && pr && app.caret === pr.end && app.pointAt(pr.r, pr.c, r, c)) { e.preventDefault(); return; }
    if (app.editing && app.pointAt(r, c)) {
      e.preventDefault();
      drag.current = { kind: 'point', r, c };
      bodyRef.current!.setPointerCapture(e.pointerId);
      return;
    }
    e.preventDefault();
    if (app.editing) app.commitEdit();
    app.select(r, c, e.shiftKey);
    bodyRef.current!.focus({ preventScroll: true });
    drag.current = { kind: 'select' };
    bodyRef.current!.setPointerCapture(e.pointerId);
  };
  const onBodyMove = (e: RPE<HTMLDivElement>) => {
    const t = touch.current;
    if (t && (Math.abs(e.clientX - t.x) > 8 || Math.abs(e.clientY - t.y) > 8)) t.moved = true;
    const d = drag.current;
    if (!d) return;
    autoScroll(e);
    const { r, c } = hit(e);
    if (d.kind === 'select') { if (r !== app.focusEnd.r || c !== app.focusEnd.c) app.select(r, c, true); }
    else if (d.kind === 'point') app.pointAt(d.r, d.c, r, c);
    else if (d.kind === 'fill') app.setFillPreview(r, c);
  };
  const onBodyUp = (e: RPE<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (d?.kind === 'fill') app.applyFill();
    const t = touch.current;
    touch.current = null;
    if (t && !t.moved && e.pointerType === 'touch') {
      const { r, c } = t;
      const s = app.sel;
      if (app.editing) {
        if (app.pointAt(r, c)) return;
        app.commitEdit();
      }
      if (s.r1 === s.r2 && s.c1 === s.c2 && s.ar === r && s.ac === c && !app.editing) app.startEdit('cell');
      else app.select(r, c);
    }
  };
  const onFillDown = (e: RPE<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    if (app.editing) app.commitEdit();
    drag.current = { kind: 'fill' };
    bodyRef.current!.setPointerCapture(e.pointerId);
  };

  // ---------- headers ----------
  const colFromX = (clientX: number) => {
    const rect = bodyRef.current!.getBoundingClientRect();
    return Math.max(0, Math.min(cols - 1, bsearch(colX, clientX - rect.left + bodyRef.current!.scrollLeft)));
  };
  const rowFromY = (clientY: number) => {
    const rect = bodyRef.current!.getBoundingClientRect();
    return Math.max(0, Math.min(rows - 1, Math.floor((clientY - rect.top + bodyRef.current!.scrollTop) / ROW_H)));
  };
  const onColDown = (e: RPE<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const target = e.target as HTMLElement;
    const handle = target.dataset.resize;
    if (handle !== undefined) {
      const col = Number(handle);
      drag.current = { kind: 'resize', col, x0: e.clientX, w0: app.doc.width(sheet, col) };
      setGuide(colX[col + 1]);
    } else {
      if (app.editing) app.commitEdit();
      const c = colFromX(e.clientX);
      app.selectColumn(c, e.shiftKey);
      drag.current = { kind: 'cols', from: e.shiftKey ? app.sel.ac : c };
      bodyRef.current!.focus({ preventScroll: true });
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onColMove = (e: RPE<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (d.kind === 'resize') setGuide(colX[d.col] + Math.max(24, d.w0 + e.clientX - d.x0));
    else if (d.kind === 'cols') { autoScroll(e); const c = colFromX(e.clientX); app.selectColumn(c, true); app.sel = { ...app.sel, ac: d.from }; }
  };
  const onColUp = (e: RPE<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (d?.kind === 'resize') { setGuide(null); app.resizeColumn(d.col, d.w0 + e.clientX - d.x0); }
  };
  const autofit = (col: number) => {
    const s = app.doc.wb.sheet(sheet);
    let w = 40;
    if (s) for (const [k] of s.cells) if (keyCol(k) === col) {
      const r = Math.floor(k / 1024);
      const st = ui?.styles.get(k);
      const t = display(app.doc.wb.value(sheet, r, col), st).text;
      w = Math.max(w, textWidth(t, (st?.b ? '600 ' : '') + '13px Inter, system-ui, sans-serif') + 14);
    }
    app.resizeColumn(col, Math.min(600, w));
  };
  const onRowDown = (e: RPE<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (app.editing) app.commitEdit();
    const r = rowFromY(e.clientY);
    app.selectRow(r, e.shiftKey);
    drag.current = { kind: 'rows', from: e.shiftKey ? app.sel.ar : r };
    bodyRef.current!.focus({ preventScroll: true });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onRowMove = (e: RPE<HTMLDivElement>) => {
    const d = drag.current;
    if (d?.kind !== 'rows') return;
    autoScroll(e);
    app.selectRow(rowFromY(e.clientY), true);
    app.sel = { ...app.sel, ar: d.from };
  };

  return { hit, autoScroll, onBodyDown, onBodyMove, onBodyUp, onFillDown, colFromX, rowFromY, onColDown, onColMove, onColUp, autofit, onRowDown, onRowMove };
}
