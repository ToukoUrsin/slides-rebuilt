// Argument helpers for the built-in functions: ranges, number lists the way SUM sees them, rounding.
import { CellError, ERR, Scalar, isError, toNumber, toText } from './values';

export type RangeVal = { kind: 'range'; rows: number; cols: number; at: (r: number, c: number) => Scalar; key?: string };
export type Arg = Scalar | RangeVal;
export const isRange = (a: Arg): a is RangeVal => typeof a === 'object' && a !== null && (a as RangeVal).kind === 'range';

export type Fn = (args: Arg[]) => Scalar;

/** Every value in the arguments, with a flag telling whether it came from a range (ranges skip text/booleans in math). */
export function* each(args: Arg[]): Generator<[Scalar, boolean]> {
  for (const a of args) {
    if (isRange(a)) {
      for (let r = 0; r < a.rows; r++) for (let c = 0; c < a.cols; c++) yield [a.at(r, c), true];
    } else yield [a, false];
  }
}

/** Numbers the way SUM/AVERAGE/MIN/MAX see them; first error wins. */
export function numbers(args: Arg[]): number[] | CellError {
  const out: number[] = [];
  for (const [v, fromRange] of each(args)) {
    if (isError(v)) return v;
    if (fromRange) {
      if (typeof v === 'number') out.push(v);
    } else {
      if (v === null) continue;
      const n = toNumber(v);
      if (isError(n)) return n;
      out.push(n);
    }
  }
  return out;
}

export function scalarArg(a: Arg | undefined): Scalar {
  if (a === undefined) return null;
  if (isRange(a)) {
    if (a.rows === 1 && a.cols === 1) return a.at(0, 0);
    return ERR.value('Expected a single value but got a range.');
  }
  return a;
}
export const num = (a: Arg | undefined) => toNumber(scalarArg(a));
export const txt = (a: Arg | undefined) => toText(scalarArg(a));

export function roundTo(x: number, digits: number, mode: 'half' | 'up' | 'down'): number {
  const d = Math.trunc(digits);
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  // shift via exponent strings to avoid binary drift (2.675 -> 2.68)
  const shifted = Number(ax + 'e' + d);
  const corrected = Number(shifted.toPrecision(15));
  let r: number;
  if (mode === 'half') r = Math.round(corrected);
  else if (mode === 'up') r = Math.ceil(corrected);
  else r = Math.floor(corrected);
  return sign * Number(r + 'e' + -d);
}

/** Criteria such as ">10", "<>x", "apple", "a*" used by SUMIF/COUNTIF/AVERAGEIF. */
