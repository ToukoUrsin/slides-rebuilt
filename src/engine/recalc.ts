// Incremental recalculation: dirty set from the edited cells, topological order, cycle detection (Tarjan), evaluation.
import { localKey, idSheet, idRow, idCol } from './address';
import { evalNode } from './evaluate';
import { ERR, Scalar } from './values';
import { clearAggCache } from './functions';
import type { Workbook, Cell, RecalcStats } from './workbook';

/**
 * Recalculates the seeds' dependents in dependency order (Kahn), then marks cycles (Tarjan)
 * with a circular-reference error and finishes the cells that only depend on them.
 */
export function recalc(wb: Workbook, seeds: number[], expand: boolean): RecalcStats {
  const t0 = performance.now();
  const dirty = new Set<number>();
  const stack = [...seeds];
  if (expand) {
    while (stack.length) {
      const id = stack.pop()!;
      if (dirty.has(id)) continue;
      dirty.add(id);
      wb.dependentsOf(id, (d) => { if (!dirty.has(d)) stack.push(d); });
    }
  } else for (const id of seeds) dirty.add(id);

  // in-degree inside the dirty set
  const indeg = new Map<number, number>();
  for (const id of dirty) indeg.set(id, 0);
  const edges = new Map<number, number[]>();
  for (const id of dirty) {
    const outs: number[] = [];
    wb.dependentsOf(id, (d) => { if (dirty.has(d) && d !== id) { outs.push(d); indeg.set(d, indeg.get(d)! + 1); } });
    edges.set(id, outs);
  }
  // self references
  const selfRef = new Set<number>();
  for (const id of dirty) wb.dependentsOf(id, (d) => { if (d === id) selfRef.add(id); });

  let recomputed = 0;
  const done = new Set<number>();
  const run = (queue: number[]) => {
    clearAggCache();
    while (queue.length) {
      const id = queue.pop()!;
      done.add(id);
      if (wb.evaluate(id)) recomputed++;
      for (const d of edges.get(id)!) {
        const n = indeg.get(d)! - 1;
        indeg.set(d, n);
        if (n === 0 && !done.has(d) && !selfRef.has(d)) queue.push(d);
      }
    }
  };
  run([...dirty].filter((id) => indeg.get(id) === 0 && !selfRef.has(id)));

  let cycles = 0;
  if (done.size < dirty.size) {
    const rest = [...dirty].filter((id) => !done.has(id));
    const cyclic = wb.cyclicNodes(rest, edges, selfRef);
    cycles = cyclic.size;
    for (const id of cyclic) {
      const c = wb.cellById(id);
      if (c) c.value = ERR.circular();
      done.add(id);
      recomputed++;
    }
    // release dependents of cycle nodes
    const queue: number[] = [];
    for (const id of cyclic) for (const d of edges.get(id)!) {
      if (done.has(d)) continue;
      const n = indeg.get(d)! - 1;
      indeg.set(d, n);
      if (n === 0) queue.push(d);
    }
    run(queue);
    // anything left waits on a cycle through a path we could not order: mark it too
    for (const id of rest) if (!done.has(id)) { const c = wb.cellById(id); if (c) c.value = ERR.circular(); }
  }
  wb.lastStats = { recomputed, ms: performance.now() - t0, cycles };
  return wb.lastStats;
}

export function cyclicNodes(wb: Workbook, nodes: number[], edges: Map<number, number[]>, selfRef: Set<number>): Set<number> {
  const inSet = new Set(nodes);
  const index = new Map<number, number>(), low = new Map<number, number>();
  const onStack = new Set<number>();
  const st: number[] = [];
  const out = new Set<number>();
  let i = 0;
  // iterative Tarjan
  for (const start of nodes) {
    if (index.has(start)) continue;
    const work: [number, number][] = [[start, 0]];
    while (work.length) {
      const top = work[work.length - 1];
      const [v, ei] = top;
      if (ei === 0) {
        index.set(v, i); low.set(v, i); i++;
        st.push(v); onStack.add(v);
      }
      const outs = (edges.get(v) || []).filter((w) => inSet.has(w));
      if (ei < outs.length) {
        top[1]++;
        const w = outs[ei];
        if (!index.has(w)) work.push([w, 0]);
        else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
        continue;
      }
      work.pop();
      if (work.length) {
        const parent = work[work.length - 1][0];
        low.set(parent, Math.min(low.get(parent)!, low.get(v)!));
      }
      if (low.get(v) === index.get(v)) {
        const comp: number[] = [];
        let w: number;
        do { w = st.pop()!; onStack.delete(w); comp.push(w); } while (w !== v);
        if (comp.length > 1 || selfRef.has(v)) comp.forEach((x) => out.add(x));
      }
    }
  }
  return out;
}

/** Evaluates one formula cell; returns false for non-formula cells. */
export function evaluate(wb: Workbook, id: number): boolean {
  const c = wb.cellById(id);
  if (!c || !c.ast) return false;
  let v: Scalar;
  try {
    v = evalNode(c.ast, wb.env(idSheet(id)));
  } catch (e) {
    v = ERR.value(String((e as Error)?.message || e));
  }
  if (v === null) v = 0; // a formula pointing at an empty cell shows 0
  c.value = v;
  return true;
}

export function cellById(wb: Workbook, id: number): Cell | undefined {
  return wb.sheetCache(idSheet(id))?.get(localKey(idRow(id), idCol(id)));
}
