// Built-in functions. Each receives evaluated arguments: scalars or rectangular ranges.
import { CellError, ERR, Scalar, isError, toText, toBool, parseNumber } from './values';
import { type Arg, type Fn, each, numbers, scalarArg, num, txt, roundTo } from './args';
import { rangeArg, conditional, lookupEq, approxIndex } from './conditional';
export { isRange } from './args';
export { clearAggCache, makeCriteria } from './conditional';
export type { RangeVal, Arg } from './args';

export const FUNCTIONS: Record<string, Fn> = {
  SUM: (a) => { const n = numbers(a); return isError(n) ? n : n.reduce((s, x) => s + x, 0); },
  PRODUCT: (a) => { const n = numbers(a); return isError(n) ? n : n.length ? n.reduce((s, x) => s * x, 1) : 0; },
  AVERAGE: (a) => { const n = numbers(a); if (isError(n)) return n; return n.length ? n.reduce((s, x) => s + x, 0) / n.length : ERR.div0(); },
  MIN: (a) => { const n = numbers(a); return isError(n) ? n : n.length ? Math.min(...n) : 0; },
  MAX: (a) => { const n = numbers(a); return isError(n) ? n : n.length ? Math.max(...n) : 0; },
  MEDIAN: (a) => {
    const n = numbers(a); if (isError(n)) return n; if (!n.length) return ERR.num('MEDIAN needs at least one number.');
    const s = [...n].sort((x, y) => x - y); const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  },
  COUNT: (a) => { let c = 0; for (const [v, fr] of each(a)) { if (typeof v === 'number') c++; else if (!fr && typeof v === 'string' && parseNumber(v) !== null) c++; else if (!fr && typeof v === 'boolean') c++; } return c; },
  COUNTA: (a) => { let c = 0; for (const [v] of each(a)) if (v !== null) c++; return c; },
  COUNTBLANK: (a) => { let c = 0; for (const [v] of each(a)) if (v === null || v === '') c++; return c; },
  SUMIF: (a) => conditional(a, 'sum'),
  COUNTIF: (a) => conditional(a, 'count'),
  AVERAGEIF: (a) => conditional(a, 'avg'),
  AND: (a) => logic(a, true),
  OR: (a) => logic(a, false),
  NOT: (a) => { const b = toBool(scalarArg(a[0])); return isError(b) ? b : !b; },
  ABS: (a) => { const n = num(a[0]); return isError(n) ? n : Math.abs(n); },
  SQRT: (a) => { const n = num(a[0]); if (isError(n)) return n; return n < 0 ? ERR.num('SQRT of a negative number.') : Math.sqrt(n); },
  POWER: (a) => pow(num(a[0]), num(a[1])),
  MOD: (a) => {
    const x = num(a[0]), y = num(a[1]);
    if (isError(x)) return x; if (isError(y)) return y;
    if (y === 0) return ERR.div0();
    const r = x - y * Math.floor(x / y);
    return Number(r.toPrecision(15));
  },
  INT: (a) => { const n = num(a[0]); return isError(n) ? n : Math.floor(n); },
  ROUND: (a) => round(a, 'half'),
  ROUNDUP: (a) => round(a, 'up'),
  ROUNDDOWN: (a) => round(a, 'down'),
  CONCATENATE: (a) => { let s = ''; for (const [v] of each(a)) { const t = toText(v); if (isError(t)) return t; s += t; } return s; },
  CONCAT: (a) => FUNCTIONS.CONCATENATE(a),
  LEN: (a) => { const t = txt(a[0]); return isError(t) ? t : t.length; },
  UPPER: (a) => { const t = txt(a[0]); return isError(t) ? t : t.toUpperCase(); },
  LOWER: (a) => { const t = txt(a[0]); return isError(t) ? t : t.toLowerCase(); },
  TRIM: (a) => { const t = txt(a[0]); return isError(t) ? t : t.replace(/ +/g, ' ').trim(); },
  LEFT: (a) => {
    const t = txt(a[0]); if (isError(t)) return t;
    const n = a.length > 1 ? num(a[1]) : 1; if (isError(n)) return n;
    if (n < 0) return ERR.value('LEFT needs a count of 0 or more.');
    return t.slice(0, Math.trunc(n));
  },
  RIGHT: (a) => {
    const t = txt(a[0]); if (isError(t)) return t;
    const n = a.length > 1 ? num(a[1]) : 1; if (isError(n)) return n;
    if (n < 0) return ERR.value('RIGHT needs a count of 0 or more.');
    const k = Math.trunc(n);
    return k === 0 ? '' : t.slice(-k);
  },
  MID: (a) => {
    const t = txt(a[0]); if (isError(t)) return t;
    const s = num(a[1]); if (isError(s)) return s;
    const n = num(a[2]); if (isError(n)) return n;
    if (s < 1 || n < 0) return ERR.value('MID needs a start of 1 or more and a length of 0 or more.');
    return t.substr(Math.trunc(s) - 1, Math.trunc(n));
  },
  VLOOKUP: (a) => {
    const key = scalarArg(a[0]); if (isError(key)) return key;
    const range = rangeArg(a[1]); if (isError(range)) return range;
    const idx = num(a[2]); if (isError(idx)) return idx;
    const sortedArg = a.length > 3 ? toBool(scalarArg(a[3])) : true; if (isError(sortedArg)) return sortedArg;
    const col = Math.trunc(idx);
    if (col < 1) return ERR.value('VLOOKUP column index must be 1 or more.');
    if (col > range.cols) return ERR.ref('VLOOKUP column index is outside the range.');
    let row = -1;
    if (sortedArg) row = approxIndex(range.rows, (i) => range.at(i, 0), key);
    else for (let r = 0; r < range.rows; r++) if (lookupEq(range.at(r, 0), key)) { row = r; break; }
    if (row < 0) return ERR.na('VLOOKUP found no match for ' + String(toText(key)) + '.');
    return range.at(row, col - 1);
  },
  MATCH: (a) => {
    const key = scalarArg(a[0]); if (isError(key)) return key;
    const range = rangeArg(a[1]); if (isError(range)) return range;
    const type = a.length > 2 ? num(a[2]) : 1; if (isError(type)) return type;
    if (range.rows > 1 && range.cols > 1) return ERR.na('MATCH needs a single row or column.');
    const len = Math.max(range.rows, range.cols);
    const at = (i: number) => (range.rows > 1 ? range.at(i, 0) : range.at(0, i));
    let pos = -1;
    if (type === 0) { for (let i = 0; i < len; i++) if (lookupEq(at(i), key)) { pos = i; break; } }
    else pos = approxIndex(len, at, key, type < 0);
    return pos < 0 ? ERR.na('MATCH found no match.') : pos + 1;
  },
  INDEX: (a) => {
    const range = rangeArg(a[0]); if (isError(range)) return range;
    let r = a.length > 1 && !(a[1] === null) ? num(a[1]) : 0; if (isError(r)) return r;
    let c = a.length > 2 ? num(a[2]) : 0; if (isError(c)) return c;
    r = Math.trunc(r); c = Math.trunc(c);
    if (range.rows === 1 && a.length === 2) { c = r; r = 1; }
    if (r === 0 && range.rows === 1) r = 1;
    if (c === 0 && range.cols === 1) c = 1;
    if (r < 1 || c < 1 || r > range.rows || c > range.cols) return ERR.ref('INDEX is outside the range.');
    return range.at(r - 1, c - 1);
  },
};

function logic(a: Arg[], isAnd: boolean): Scalar {
  let seen = false;
  let acc = isAnd;
  for (const [v, fr] of each(a)) {
    if (isError(v)) return v;
    if (v === null) continue;
    if (fr && typeof v === 'string') continue;
    const b = toBool(v);
    if (isError(b)) return b;
    seen = true;
    acc = isAnd ? acc && b : acc || b;
  }
  return seen ? acc : ERR.value((isAnd ? 'AND' : 'OR') + ' has no TRUE/FALSE values.');
}

function round(a: Arg[], mode: 'half' | 'up' | 'down'): Scalar {
  const x = num(a[0]); if (isError(x)) return x;
  const d = a.length > 1 ? num(a[1]) : 0; if (isError(d)) return d;
  return roundTo(x, d, mode);
}

export function pow(x: number | CellError, y: number | CellError): Scalar {
  if (isError(x)) return x;
  if (isError(y)) return y;
  if (x === 0 && y < 0) return ERR.div0();
  const r = Math.pow(x, y);
  return isFinite(r) && !isNaN(r) ? r : ERR.num('Result is not a real number.');
}

export const FUNCTION_NAMES = Object.keys(FUNCTIONS).concat(['IF', 'IFERROR']).sort();
