// Pointer grammar of the stage: select, move and resize with smart guides, marquee, draw a shape, place the caret.
import { W, H, bbox, snapTargets, bestSnap } from './model';
import { snapChar, wordAt, paraAt } from './text';
import { SNAP, type Guide, txOf, hit } from './stageGeom';
import type { StageState } from './stageState';

export function makePointer(st: StageState) {
  const { s, ws, ta, scale, setGuides, setMarquee, setDrawBox, caret, drag, lastDown, goalX, ed, toSlide, total } = st;
  // ---------- pointer ----------
  const onPointerDown = (ev: React.PointerEvent) => {
    if (ev.button !== 0) return;
    const target = ev.target as HTMLElement;
    if (target.closest('.linked-chip, .linked-badge')) return;
    const p = toSlide(ev.clientX, ev.clientY);
    if (s.drawTool) {
      // the Rectangle or Ellipse tool is armed: this drag draws the shape, over whatever is under it
      ws.current!.setPointerCapture(ev.pointerId); ev.preventDefault();
      if (ed) s.stopEdit();
      drag.current = { kind: 'draw', t: s.drawTool, p0: p, box: null };
      return;
    }
    const h = target.closest<HTMLElement>('.handle');
    const elN = target.closest<HTMLElement>('.slide [data-id]');
    const id = elN?.dataset.id;
    const now = performance.now(), ld = lastDown.current;
    const multi = ld && id && ld.id === id && now - ld.t < 450 && Math.hypot(ev.clientX - ld.x, ev.clientY - ld.y) < 8 ? ld.n + 1 : 1;
    lastDown.current = id ? { id, t: now, x: ev.clientX, y: ev.clientY, n: multi } : null;
    ws.current!.setPointerCapture(ev.pointerId);
    ev.preventDefault();

    if (ed && id === ed.id) {
      // inside the box being edited: place the caret, select a word (2 clicks) or a paragraph (3)
      ta.current!.focus({ preventScroll: true });
      const tx = txOf(ed.id)!, pos = hit(tx, ev.clientX, ev.clientY, total());
      if (pos === null) return;
      const str = s.flat().s, q = snapChar(str, pos);
      goalX.current = null;
      if (multi === 2) { const [a, b] = wordAt(str, q); s.caret(a, b); drag.current = null; return; }
      if (multi >= 3) { const [a, b] = paraAt(str, q); s.caret(a, b); drag.current = null; return; }
      if (ev.shiftKey) { s.caret(ed.a, q); drag.current = { kind: 'text', id: ed.id, anchor: ed.a }; return; }
      s.caret(q, q); drag.current = { kind: 'text', id: ed.id, anchor: q };
      return;
    }
    if (ed) s.stopEdit();
    if (h && s.sel.size === 1) {
      const e = s.selected[0];
      drag.current = { kind: 'resize', h: h.dataset.h!, p0: p, before: s.gestureStart(), o: { ...e } };
      return;
    }
    if (id) {
      const e = s.el(id)!;
      if (multi >= 2 && !ev.shiftKey && e.type !== 'chart' && e.type !== 'table') {
        // second click on a box: start typing where the pointer is (focus inside the gesture, for phones)
        ta.current!.focus({ preventScroll: true });
        s.startEdit(id, 0);
        // the caret goes where the pointer is, at once, so a key pressed right after (Ctrl+A, typing) is not undone by a late update
        const place = () => {
          const tx = txOf(id); if (!tx || !s.editing) return false;
          const pos = hit(tx, ev.clientX, ev.clientY, total());
          const str = s.flat().s, q = pos === null ? total() : snapChar(str, pos);
          // a double-click on a word selects it, as in the reference; elsewhere the caret goes where the pointer is
          const [wa, wb] = pos === null ? [q, q] : wordAt(str, q);
          if (wb > wa && /\p{L}|\p{N}/u.test(str.slice(wa, wb))) s.caret(wa, wb); else s.caret(q, q);
          return true;
        };
        if (!place()) requestAnimationFrame(() => { if (s.editing && s.editing.a === 0 && s.editing.f === 0) place(); });
        drag.current = null;
        return;
      }
      if (ev.shiftKey) { const n = new Set(s.sel); n.has(id) ? n.delete(id) : n.add(id); s.select([...n]); return; }
      if (!s.sel.has(id)) s.select([id]);
      drag.current = { kind: 'move', p0: p, before: s.gestureStart(), o: s.selected.map((x) => ({ ...x })), moved: false };
      return;
    }
    if (!ev.shiftKey) s.select([]);
    drag.current = { kind: 'marquee', p0: p, add: ev.shiftKey ? new Set(s.sel) : new Set() };
  };

  const onPointerMove = (ev: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    if (d.kind === 'text') {
      const tx = txOf(d.id); if (!tx) return;
      const pos = hit(tx, ev.clientX, ev.clientY, total());
      if (pos !== null) s.caret(d.anchor, snapChar(s.flat().s, pos));
      return;
    }
    if (d.kind === 'draw') {
      const q = toSlide(ev.clientX, ev.clientY);
      let w = q.x - d.p0.x, h = q.y - d.p0.y;
      if (ev.shiftKey) { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; }
      const bx = { x: Math.min(d.p0.x, d.p0.x + w), y: Math.min(d.p0.y, d.p0.y + h), w: Math.abs(w), h: Math.abs(h) };
      d.box = bx; setDrawBox(bx);
      return;
    }
    const p = toSlide(ev.clientX, ev.clientY), dx = p.x - d.p0.x, dy = p.y - d.p0.y, thr = SNAP / scale, g: Guide[] = [];
    if (d.kind === 'move') {
      if (!d.moved && Math.hypot(dx, dy) * scale < 3) return;
      d.moved = true;
      const b0 = bbox(d.o), t = snapTargets(s.slide, s.sel);
      let nx = b0.x + dx, ny = b0.y + dy;
      if (!ev.altKey) {
        const sx = bestSnap([nx, nx + b0.w / 2, nx + b0.w], t.xs, thr); if (sx) { nx += sx.d; g.push({ dir: 'v', at: sx.at }); }
        const sy = bestSnap([ny, ny + b0.h / 2, ny + b0.h], t.ys, thr); if (sy) { ny += sy.d; g.push({ dir: 'h', at: sy.at }); }
      }
      const ddx = Math.round(nx - b0.x), ddy = Math.round(ny - b0.y);
      for (const o of d.o) { const e = s.el(o.id); if (e) { e.x = o.x + ddx; e.y = o.y + ddy; } }
    } else if (d.kind === 'resize') {
      const o = d.o, e = s.el(o.id); if (!e) return;
      const k = d.h, t = snapTargets(s.slide, new Set([e.id]));
      let l = o.x, r = o.x + o.w, tp = o.y, bt = o.y + o.h;
      if (k.includes('w')) l += dx; if (k.includes('e')) r += dx; if (k.includes('n')) tp += dy; if (k.includes('s')) bt += dy;
      if (ev.shiftKey && k.length === 2 && o.w && o.h) { const ar = o.w / o.h; const nw = r - l; const nh = nw / ar; if (k.includes('n')) tp = bt - nh; else bt = tp + nh; }
      if (!ev.altKey) {
        const one = (v: number, xs: number[], dir: 'v' | 'h') => { const sn = bestSnap([v], xs, thr); if (sn) { g.push({ dir, at: sn.at }); return v + sn.d; } return v; };
        if (k.includes('w')) l = one(l, t.xs, 'v'); if (k.includes('e')) r = one(r, t.xs, 'v');
        if (k.includes('n')) tp = one(tp, t.ys, 'h'); if (k.includes('s')) bt = one(bt, t.ys, 'h');
      }
      const MIN = 8;
      if (r - l < MIN) { if (k.includes('w')) l = r - MIN; else r = l + MIN; }
      if (bt - tp < MIN) { if (k.includes('n')) tp = bt - MIN; else bt = tp + MIN; }
      Object.assign(e, { x: Math.round(l), y: Math.round(tp), w: Math.round(r - l), h: Math.round(bt - tp) });
    } else if (d.kind === 'marquee') {
      const m = { x: Math.min(p.x, d.p0.x), y: Math.min(p.y, d.p0.y), w: Math.abs(dx), h: Math.abs(dy) };
      setMarquee(m);
      const hitIds = s.slide.els.filter((e) => e.x < m.x + m.w && e.x + e.w > m.x && e.y < m.y + m.h && e.y + e.h > m.y).map((e) => e.id);
      s.select([...new Set([...d.add, ...hitIds])]);
      return;
    }
    setGuides(g);
    s.emit();
  };

  const onPointerUp = () => {
    const d = drag.current; drag.current = null;
    setGuides([]); setMarquee(null); setDrawBox(null);
    if (!d) return;
    if (d.kind === 'draw') {
      // a drag draws that box; a click drops the default size centred on the click
      if (d.t === 'text') {
        // a text box is as wide as the drag (or 300 for a click) and starts one line tall; it grows as you type
        const w = d.box && d.box.w * scale >= 4 ? Math.max(40, d.box.w) : 300, h = d.box && d.box.h * scale >= 4 ? Math.max(40, d.box.h) : 56;
        const x = d.box && d.box.w * scale >= 4 ? d.box.x : d.p0.x, y = d.box && d.box.h * scale >= 4 ? d.box.y : d.p0.y - 20;
        s.addShapeAt('text', Math.min(W - w, Math.max(0, x)), Math.min(H - h, Math.max(0, y)), w, h);
      } else if (d.box && d.box.w * scale >= 4 && d.box.h * scale >= 4) s.addShapeAt(d.t, d.box.x, d.box.y, Math.max(8, d.box.w), Math.max(8, d.box.h));
      else { const w = d.t === 'rect' ? 200 : 140, h = 140; s.addShapeAt(d.t, Math.min(W - w, Math.max(0, d.p0.x - w / 2)), Math.min(H - h, Math.max(0, d.p0.y - h / 2)), w, h); }
      return;
    }
    if (d.kind === 'move' && d.moved) s.gestureEnd(d.o.length > 1 ? 'Move ' + d.o.length + ' objects' : 'Move', d.before);
    else if (d.kind === 'resize') s.gestureEnd('Resize', d.before);
  };

  return { onPointerDown, onPointerMove, onPointerUp };
}
