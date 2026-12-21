// Grid geometry helpers: binary search over column edges, the drag state type.

// The virtualised grid: only the cells in view exist in the DOM, at any size of sheet.

export function bsearch(xs: Float64Array, x: number) {
  let lo = 0, hi = xs.length - 2;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid - 1; }
  return lo;
}

export type Drag =
  | { kind: 'select' }
  | { kind: 'point'; r: number; c: number }
  | { kind: 'fill' }
  | { kind: 'cols'; from: number }
  | { kind: 'rows'; from: number }
  | { kind: 'resize'; col: number; x0: number; w0: number };
