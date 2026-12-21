// SUMIF/COUNTIF/AVERAGEIF criteria with a per-range hash index, and the equality rules of the lookups.
import { CellError, ERR, Scalar, isError, compare, parseNumber } from './values';
import { type RangeVal, type Arg, isRange, each, scalarArg } from './args';

export function makeCriteria(c: Scalar): (v: Scalar) => boolean {
  if (typeof c === 'number' || typeof c === 'boolean') return (v) => v !== null && compare(v, c) === 0 && typeof v === typeof c;
  const s = c === null || isError(c) ? '' : String(c);
  const m = /^(<=|>=|<>|<|>|=)?([\s\S]*)$/.exec(s)!;
  const op = m[1] || '=';
  const rhsText = m[2];
  const rhsNum = parseNumber(rhsText);
  if (rhsNum !== null) {
    return (v) => {
      if (typeof v !== 'number') return op === '<>' ? true : false;
      switch (op) {
        case '=': return v === rhsNum;
        case '<>': return v !== rhsNum;
        case '<': return v < rhsNum;
        case '>': return v > rhsNum;
        case '<=': return v <= rhsNum;
        default: return v >= rhsNum;
      }
    };
  }
  if (op === '=' || op === '<>') {
    const hasWild = /[*?]/.test(rhsText);
    const re = hasWild ? new RegExp('^' + rhsText.replace(/[.+^$()|[\]{}\\]/g, '\\$&').replace(/\*/g, '[\\s\\S]*').replace(/\?/g, '[\\s\\S]') + '$', 'i') : null;
    const target = rhsText.toLowerCase();
    const eq = (v: Scalar) => {
      if (rhsText === '') return v === null || v === '';
      if (typeof v !== 'string') return false;
      return re ? re.test(v) : v.toLowerCase() === target;
    };
    return op === '=' ? eq : (v) => !eq(v);
  }
  return (v) => {
    if (typeof v !== 'string') return false;
    const cmp = compare(v, rhsText);
    return op === '<' ? cmp < 0 : op === '>' ? cmp > 0 : op === '<=' ? cmp <= 0 : cmp >= 0;
  };
}

export function rangeArg(a: Arg | undefined): RangeVal | CellError {
  if (a === undefined) return ERR.value('Missing range.');
  if (isRange(a)) return a;
  if (isError(a)) return a;
  const v = a;
  return { kind: 'range', rows: 1, cols: 1, at: () => v };
}

/**
 * SUMIF/COUNTIF/AVERAGEIF with a plain equality criterion use a per-recalculation index of the ranges:
 * the first such call scans the range once, later calls with the same ranges are a hash lookup.
 * Safe because every formula that reads a range depends on all of its cells, so the dependency order
 * finishes those cells before the first lookup. The workbook clears the index before each pass.
 */
export type Agg = { sum: number; nums: number; matches: number; err: CellError | null };
export const aggCache = new Map<string, Map<string, Agg>>();
export function clearAggCache() { aggCache.clear(); }
export const valueKey = (v: Scalar): string | null => (typeof v === 'number' ? 'n:' + v : typeof v === 'string' ? 's:' + v.toLowerCase() : null);
export function plainKey(c: Scalar): string | null {
  if (typeof c === 'number') return 'n:' + c;
  if (typeof c !== 'string' || c === '' || /^[<>=]/.test(c) || /[*?~]/.test(c)) return null;
  const n = parseNumber(c);
  return n !== null ? 'n:' + n : 's:' + c.toLowerCase();
}
export function indexed(range: RangeVal, sumRange: RangeVal): Map<string, Agg> {
  const ck = range.key + '|' + sumRange.key;
  let idx = aggCache.get(ck);
  if (idx) return idx;
  idx = new Map();
  for (let r = 0; r < range.rows; r++)
    for (let c = 0; c < range.cols; c++) {
      const k = valueKey(range.at(r, c));
      if (k === null) continue;
      let a = idx.get(k);
      if (!a) idx.set(k, (a = { sum: 0, nums: 0, matches: 0, err: null }));
      a.matches++;
      if (a.err) continue;
      const v = r < sumRange.rows && c < sumRange.cols ? sumRange.at(r, c) : null;
      if (isError(v)) a.err = v;
      else if (typeof v === 'number') { a.sum += v; a.nums++; }
    }
  aggCache.set(ck, idx);
  return idx;
}

export function conditional(args: Arg[], kind: 'sum' | 'count' | 'avg'): Scalar {
  const range = rangeArg(args[0]);
  if (isError(range)) return range;
  const crit = scalarArg(args[1]);
  if (isError(crit)) return crit;
  const sumRange = args[2] !== undefined ? rangeArg(args[2]) : range;
  if (isError(sumRange)) return sumRange;
  const pk = range.key && sumRange.key ? plainKey(crit) : null;
  if (pk !== null) {
    const a = indexed(range, sumRange).get(pk);
    if (kind === 'count') return a ? a.matches : 0;
    if (a?.err) return a.err;
    if (kind === 'sum') return a ? a.sum : 0;
    return !a || a.nums === 0 ? ERR.div0() : a.sum / a.nums;
  }
  const test = makeCriteria(crit);
  let total = 0, count = 0;
  for (let r = 0; r < range.rows; r++)
    for (let c = 0; c < range.cols; c++) {
      if (!test(range.at(r, c))) continue;
      if (kind === 'count') { count++; continue; }
      const v = r < sumRange.rows && c < sumRange.cols ? sumRange.at(r, c) : null;
      if (isError(v)) return v;
      if (typeof v === 'number') { total += v; count++; }
    }
  if (kind === 'count') return count;
  if (kind === 'sum') return total;
  return count === 0 ? ERR.div0() : total / count;
}

export function lookupEq(a: Scalar, b: Scalar): boolean {
  if (typeof a === 'string' && typeof b === 'string') {
    if (/[*?]/.test(b)) return makeCriteria('=' + b)(a);
    return a.toLowerCase() === b.toLowerCase();
  }
  return a !== null && typeof a === typeof b && compare(a, b) === 0;
}

/** Largest position whose value <= key in a sorted list (approximate match). */
export function approxIndex(len: number, at: (i: number) => Scalar, key: Scalar, desc = false): number {
  let lo = 0, hi = len - 1, best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = at(mid);
    const cmp = v === null ? 1 : compare(v, key);
    if (!desc ? cmp <= 0 : cmp >= 0) { best = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return best;
}
