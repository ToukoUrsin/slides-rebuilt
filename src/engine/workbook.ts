// Workbook model: sheets, cells, dependency graph and incremental recalculation.
import { localKey, keyRow, keyCol, cellId, MAX_ROWS, MAX_COLS } from './address';
import { Node } from './parser';
import { EvalEnv } from './evaluate';
import { CellError, Scalar, isError, parseNumber } from './values';
import { print, Rewrite } from './refs';
import { evaluate as evaluate_, cellById as cellById_, cyclicNodes as cyclicNodes_, recalc as recalc_ } from './recalc';
import { recompileAll as recompileAll_, compile as compile_, dependentsOf as dependentsOf_, unlink as unlink_, link as link_ } from './graph';

export type Raw = string | number | boolean;

export interface Cell {
  raw: Raw;
  value: Scalar;
  ast?: Node; // formulas only
}

export interface SheetData {
  id: number;
  name: string;
  cells: Map<number, Cell>; // key = localKey(row, col)
}

export type RangeDep = { sheet: number; r1: number; r2: number; c1: number; c2: number; owner: number };
export type Precedents = { cells: number[]; ranges: RangeDep[] };

export interface Change { sheet: number; row: number; col: number; raw: Raw | null }
export interface RecalcStats { recomputed: number; ms: number; cycles: number }

/** Literal user input -> stored value ("12" -> 12, "TRUE" -> true, "'12" -> "12"). */
export function literal(raw: Raw): Scalar {
  if (typeof raw !== 'string') return raw;
  if (raw.startsWith("'")) return raw.slice(1);
  const n = parseNumber(raw);
  if (n !== null) return n;
  const u = raw.trim().toUpperCase();
  if (u === 'TRUE') return true;
  if (u === 'FALSE') return false;
  return raw;
}

export const isFormula = (raw: Raw | null | undefined): raw is string => typeof raw === 'string' && raw.length > 0 && raw[0] === '=';

export class Workbook {
  sheets: SheetData[] = [];
  nextSheetId = 1;
  prec = new Map<number, Precedents>();
  deps = new Map<number, Set<number>>();
  rangeIdx = new Map<number, Map<number, Set<RangeDep>>>(); // sheet -> col -> deps
  /** set by the last recalculation */
  lastStats: RecalcStats = { recomputed: 0, ms: 0, cycles: 0 };

  // ---------- sheets ----------
  addSheet(name?: string): SheetData {
    const id = this.nextSheetId++;
    let n = name || 'Sheet' + id;
    let i = 2;
    while (this.sheetByName(n)) n = (name || 'Sheet') + ' ' + i++;
    const s: SheetData = { id, name: n, cells: new Map() };
    this.sheets.push(s);
    this.recompileAll(); // formulas that referenced a missing sheet with this name now resolve
    return s;
  }

  sheet(id: number): SheetData | undefined {
    return this.sheets.find((s) => s.id === id);
  }

  sheetByName(name: string): SheetData | undefined {
    const l = name.toLowerCase();
    return this.sheets.find((s) => s.name.toLowerCase() === l);
  }

  /** Renames a sheet and rewrites formulas that point at it. Returns an error message or null. */
  renameSheet(id: number, name: string): string | null {
    const s = this.sheet(id);
    if (!s) return 'Sheet not found.';
    const clean = name.trim();
    if (!clean) return 'A sheet name can not be empty.';
    if (clean.length > 100) return 'A sheet name can have at most 100 characters.';
    if (/[\[\]*?/\\:]/.test(clean)) return 'A sheet name can not contain [ ] * ? / \\ :';
    const other = this.sheetByName(clean);
    if (other && other.id !== id) return 'A sheet named "' + clean + '" already exists.';
    const from = s.name;
    this.rewriteFormulas({ rename: { from, to: clean } });
    s.name = clean;
    this.recompileAll();
    return null;
  }

  deleteSheet(id: number): void {
    const s = this.sheet(id);
    if (!s || this.sheets.length < 2) return;
    this.rewriteFormulas({ deleted: s.name });
    for (const key of s.cells.keys()) this.unlink(cellId(id, keyRow(key), keyCol(key)));
    this.sheets = this.sheets.filter((x) => x.id !== id);
    this.recompileAll();
  }

  /** Restores a deleted sheet exactly (used by undo). */
  restoreSheet(data: { id: number; name: string; index: number; cells: [number, Raw][] }): void {
    const s: SheetData = { id: data.id, name: data.name, cells: new Map() };
    for (const [k, raw] of data.cells) s.cells.set(k, { raw, value: null });
    this.sheets.splice(Math.min(data.index, this.sheets.length), 0, s);
    this.nextSheetId = Math.max(this.nextSheetId, data.id + 1);
    this.recompileAll();
  }

  /** Adds a sheet with cells without recalculating (loading a saved document). Call recompile() after. */
  restoreSheetQuiet(id: number, name: string, cells: [number, Raw][]): void {
    const s: SheetData = { id, name, cells: new Map() };
    for (const [k, raw] of cells) s.cells.set(k, { raw, value: null });
    this.sheets.push(s);
    this.nextSheetId = Math.max(this.nextSheetId, id + 1);
  }

  recompile(): RecalcStats {
    this.recompileAll();
    return this.lastStats;
  }

  rewriteFormulas(w: Rewrite) {
    for (const s of this.sheets)
      for (const c of s.cells.values())
        if (c.ast) {
          const next = '=' + print(c.ast, w);
          if (next !== c.raw) c.raw = next;
        }
  }

  // ---------- reading ----------
  get(sheet: number, row: number, col: number): Cell | undefined {
    return this.sheet(sheet)?.cells.get(localKey(row, col));
  }

  value(sheet: number, row: number, col: number): Scalar {
    return this.sheetCache(sheet)?.get(localKey(row, col))?.value ?? null;
  }

  cacheId = -1;
  cacheSheet: Map<number, Cell> | undefined;
  sheetCache(id: number) {
    if (id !== this.cacheId) {
      this.cacheId = id;
      this.cacheSheet = this.sheet(id)?.cells;
    }
    return this.cacheSheet;
  }

  /** Data extent of a sheet (last used row/col, -1 when empty). */
  extent(sheet: number): { rows: number; cols: number } {
    const hit = this.extCache.get(sheet);
    if (hit) return hit;
    let rows = -1, cols = -1;
    const s = this.sheet(sheet);
    if (s) for (const k of s.cells.keys()) { rows = Math.max(rows, keyRow(k)); cols = Math.max(cols, keyCol(k)); }
    const out = { rows, cols };
    this.extCache.set(sheet, out);
    return out;
  }
  extCache = new Map<number, { rows: number; cols: number }>();

  // ---------- graph ----------
  env(sheet: number): EvalEnv {
    return {
      sheet,
      sheetId: (name) => this.sheetByName(name)?.id ?? null,
      read: (s, r, c) => this.value(s, r, c),
    };
  }

  link(id: number, ast: Node) { return link_(this, id, ast); }

  unlink(id: number) { return unlink_(this, id); }

  dependentsOf(id: number, out: (dep: number) => void) { return dependentsOf_(this, id, out); }

  /** Precedents of a formula cell (for highlighting and the dossier's graph view). */
  precedentsOf(sheet: number, row: number, col: number): Precedents | undefined {
    return this.prec.get(cellId(sheet, row, col));
  }

  compile(id: number, cell: Cell) { return compile_(this, id, cell); }

  recompileAll() { return recompileAll_(this); }

  // ---------- writing ----------
  /** Applies user edits and recalculates only what depends on them. */
  set(changes: Change[]): RecalcStats {
    const seeds: number[] = [];
    for (const ch of changes) {
      const s = this.sheet(ch.sheet);
      if (!s || ch.row < 0 || ch.col < 0 || ch.row >= MAX_ROWS || ch.col >= MAX_COLS) continue;
      const k = localKey(ch.row, ch.col);
      const id = cellId(ch.sheet, ch.row, ch.col);
      if (ch.raw === null || ch.raw === '') {
        this.unlink(id);
        s.cells.delete(k);
      } else {
        let c = s.cells.get(k);
        if (!c) s.cells.set(k, (c = { raw: ch.raw, value: null }));
        c.raw = ch.raw;
        this.compile(id, c);
      }
      seeds.push(id);
    }
    this.cacheId = -1;
    this.extCache.clear();
    return this.recalc(seeds, true);
  }

  /** Loads cells without recalculating per cell; call recalcAll() after. */
  load(sheet: number, cells: Iterable<[number, number, Raw]>) {
    const s = this.sheet(sheet);
    if (!s) return;
    for (const [r, c, raw] of cells) {
      const cell: Cell = { raw, value: null };
      s.cells.set(localKey(r, c), cell);
      this.compile(cellId(sheet, r, c), cell);
    }
    this.cacheId = -1;
    this.extCache.clear();
  }

  recalcAll(): RecalcStats {
    const all: number[] = [];
    for (const id of this.prec.keys()) all.push(id);
    return this.recalc(all, false);
  }

  recalc(seeds: number[], expand: boolean): RecalcStats { return recalc_(this, seeds, expand); }

  cyclicNodes(nodes: number[], edges: Map<number, number[]>, selfRef: Set<number>): Set<number> { return cyclicNodes_(this, nodes, edges, selfRef); }

  cellById(id: number): Cell | undefined { return cellById_(this, id); }

  evaluate(id: number): boolean { return evaluate_(this, id); }

  /** Baseline used by the benchmark: re-evaluate every formula cell in dependency order. */
  recalcEverything(): RecalcStats {
    return this.recalcAll();
  }
}

export function errorMessage(v: Scalar): string | null {
  return isError(v) ? (v as CellError).message : null;
}
