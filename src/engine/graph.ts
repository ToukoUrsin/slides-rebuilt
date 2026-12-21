// The dependency graph: cell and range precedents, reverse edges, compiling formulas into it.
import { keyRow, keyCol, cellId, idSheet, idRow, idCol } from './address';
import { parseFormula, walkRefs, ParseError, Node } from './parser';
import { ERR } from './values';
import type { Workbook, Cell, Precedents, RangeDep } from './workbook';
import { isFormula, literal } from './workbook';

export function link(wb: Workbook, id: number, ast: Node) {
  const sheet = idSheet(id);
  const p: Precedents = { cells: [], ranges: [] };
  walkRefs(ast, (r) => {
    const s = r.sheet === undefined ? sheet : wb.sheetByName(r.sheet)?.id;
    if (s === undefined) return;
    if (r.t === 'ref') {
      const pid = cellId(s, r.row, r.col);
      p.cells.push(pid);
      let set = wb.deps.get(pid);
      if (!set) wb.deps.set(pid, (set = new Set()));
      set.add(id);
    } else {
      const d: RangeDep = {
        sheet: s,
        r1: Math.min(r.a.row, r.b.row), r2: Math.max(r.a.row, r.b.row),
        c1: Math.min(r.a.col, r.b.col), c2: Math.max(r.a.col, r.b.col),
        owner: id,
      };
      p.ranges.push(d);
      let cols = wb.rangeIdx.get(s);
      if (!cols) wb.rangeIdx.set(s, (cols = new Map()));
      for (let c = d.c1; c <= d.c2; c++) {
        let set = cols.get(c);
        if (!set) cols.set(c, (set = new Set()));
        set.add(d);
      }
    }
  });
  wb.prec.set(id, p);
}

export function unlink(wb: Workbook, id: number) {
  const p = wb.prec.get(id);
  if (!p) return;
  for (const pid of p.cells) wb.deps.get(pid)?.delete(id);
  for (const d of p.ranges) {
    const cols = wb.rangeIdx.get(d.sheet);
    if (cols) for (let c = d.c1; c <= d.c2; c++) cols.get(c)?.delete(d);
  }
  wb.prec.delete(id);
}

/** Formula cells that read this cell directly. */
export function dependentsOf(wb: Workbook, id: number, out: (dep: number) => void) {
  const set = wb.deps.get(id);
  if (set) for (const d of set) out(d);
  const ranges = wb.rangeIdx.get(idSheet(id))?.get(idCol(id));
  if (ranges) {
    const row = idRow(id);
    for (const d of ranges) if (row >= d.r1 && row <= d.r2) out(d.owner);
  }
}

export function compile(wb: Workbook, id: number, cell: Cell) {
  wb.unlink(id);
  cell.ast = undefined;
  if (!isFormula(cell.raw)) {
    cell.value = literal(cell.raw);
    return;
  }
  try {
    cell.ast = parseFormula(cell.raw.slice(1));
    wb.link(id, cell.ast);
  } catch (e) {
    cell.value = e instanceof ParseError ? ERR.parse(e.message) : ERR.parse('Formula parse error.');
  }
}

export function recompileAll(wb: Workbook) {
  wb.prec.clear();
  wb.deps.clear();
  wb.rangeIdx.clear();
  wb.cacheId = -1;
  wb.extCache.clear();
  for (const s of wb.sheets) for (const [k, c] of s.cells) wb.compile(cellId(s.id, keyRow(k), keyCol(k)), c);
  wb.recalcAll();
}
