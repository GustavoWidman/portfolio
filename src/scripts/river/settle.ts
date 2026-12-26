/**
 * Lets the water come to rest: finds the stream function that has the least resistance to
 * overcome, given how easily water passes and what flows over the edges. A line of text or a
 * bank is a thousand times slower to pass than the stream, and sums that only look at
 * neighbours take thousands of turns to tell it which level it is on. So every step also asks
 * grids of half the size, down to a few cells, where a whole bank is one cell.
 *
 * Conjugate gradients with a multigrid cycle before each step. Cells are joined two by two
 * with the resistance between them, which keeps a thin stream apart from its banks on every grid.
 */

/** Cells with a rim of one cell around them, so that no cell lacks a neighbour. */
interface Grid {
  w: number;
  h: number;
  /** Resistance towards the next cell and the one below, and the sum of all four of a cell. */
  east: Float32Array;
  south: Float32Array;
  sum: Float32Array;
  /** What is looked for on this grid, and what it has to balance. */
  x: Float32Array;
  b: Float32Array;
}

/** Cells joined in twos are stiffer than the water they stand for; this makes up for it. */
const SOFT = 0.55;
/** Grids are halved until one side has this many cells. */
const FEW = 6;
/** What may be left to gain, of a stream whose resistance is some tens. */
const LEFT = 0.1;
const MOST_STEPS = 60;

function gridOf(w: number, h: number): Grid {
  const cells = (): Float32Array => new Float32Array((w + 2) * (h + 2));
  return { w, h, east: cells(), south: cells(), sum: cells(), x: cells(), b: cells() };
}

/** Puts every cell of one colour of a chessboard between its neighbours. */
function relax({ w, h, east, south, sum, x, b }: Grid, colour: number): void {
  const row = w + 2;
  for (let j = 1; j <= h; j++) {
    const end = j * row + w;
    for (let n = j * row + 1 + ((j + colour) & 1); n <= end; n += 2) {
      x[n] =
        (b[n]! +
          east[n]! * x[n + 1]! +
          east[n - 1]! * x[n - 1]! +
          south[n]! * x[n + row]! +
          south[n - row]! * x[n - row]!) /
        sum[n]!;
    }
  }
}

/** What the cells of `x` pull at each other. */
function pull({ w, h, east, south, sum }: Grid, x: Float32Array, out: Float32Array): void {
  const row = w + 2;
  for (let j = 1; j <= h; j++) {
    const end = j * row + w;
    for (let n = j * row + 1; n <= end; n++) {
      out[n] =
        sum[n]! * x[n]! -
        east[n]! * x[n + 1]! -
        east[n - 1]! * x[n - 1]! -
        south[n]! * x[n + row]! -
        south[n - row]! * x[n - row]!;
    }
  }
}

/** The grid of half the size. */
function half(fine: Grid): Grid {
  const { w, h, east, south, sum } = fine;
  const coarse = gridOf((w + 1) >> 1, (h + 1) >> 1);
  const row = w + 2;
  const wide = coarse.w + 2;
  for (let j = 1; j <= h; j++) {
    for (let i = 1; i <= w; i++) {
      const n = j * row + i;
      const m = ((j + 1) >> 1) * wide + ((i + 1) >> 1);
      if (!(i & 1)) coarse.east[m]! += east[n]! * SOFT;
      if (!(j & 1)) coarse.south[m]! += south[n]! * SOFT;
      // what holds a cell to the edges
      const held = sum[n]! - east[n]! - east[n - 1]! - south[n]! - south[n - row]!;
      coarse.sum[m]! += Math.max(0, held) * SOFT;
    }
  }
  for (let j = 1; j <= coarse.h; j++) {
    for (let m = j * wide + 1; m <= j * wide + coarse.w; m++) {
      const { east, south, sum } = coarse;
      sum[m]! += east[m]! + east[m - 1]! + south[m]! + south[m - wide]!;
    }
  }
  return coarse;
}

/** Comes near the `x` of a grid that balances its `b`, with the help of the smaller ones. */
function cycle(grids: Grid[], at: number, spare: Float32Array): void {
  const grid = grids[at]!;
  const { w, h, x, b } = grid;
  const coarse = grids[at + 1];
  x.fill(0);
  if (!coarse) {
    for (let turn = 0; turn < 48; turn++) relax(grid, turn & 1);
    for (let turn = 0; turn < 48; turn++) relax(grid, ~turn & 1);
    return;
  }
  relax(grid, 0);
  relax(grid, 1);
  pull(grid, x, spare);
  const row = w + 2;
  const wide = coarse.w + 2;
  coarse.b.fill(0);
  for (let j = 1; j <= h; j++) {
    for (let i = 1; i <= w; i++) {
      const n = j * row + i;
      coarse.b[((j + 1) >> 1) * wide + ((i + 1) >> 1)]! += b[n]! - spare[n]!;
    }
  }
  cycle(grids, at + 1, spare);
  for (let j = 1; j <= h; j++) {
    for (let i = 1; i <= w; i++)
      x[j * row + i]! += coarse.x[((j + 1) >> 1) * wide + ((i + 1) >> 1)]!;
  }
  relax(grid, 1);
  relax(grid, 0);
}

function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let n = 0; n < a.length; n++) sum += a[n]! * b[n]!;
  return sum;
}

/**
 * Settles `psi`, a grid of `w` by `h` that has the right values in its first and last columns
 * and its last row; the water comes in over the first row as it likes. `open` says how easily
 * it passes each point.
 */
export function settle(open: Float32Array, psi: Float32Array, w: number, h: number): void {
  const top = gridOf(w - 2, h - 1);
  const { east, south, sum, b } = top;
  const row = top.w + 2;
  const slow = open.map((v) => 1 / v);
  const size = b.length;
  const x = new Float32Array(size);
  const left = new Float32Array(size);
  const between = (n: number, m: number): number => (slow[n]! + slow[m]!) / 2;
  for (let j = 0; j < h - 1; j++) {
    for (let i = 1; i < w - 1; i++) {
      const from = j * w + i;
      const n = (j + 1) * row + i;
      const [e, s] = [between(from, from + 1), between(from, from + w)];
      const back = between(from, from - 1);
      sum[n] = e + back + s + (j ? between(from, from - w) : 0);
      if (i < w - 2) east[n] = e;
      else left[n]! += e * psi[from + 1]!;
      if (i === 1) left[n]! += back * psi[from - 1]!;
      if (j < h - 2) south[n] = s;
      else left[n]! += s * psi[from + w]!;
    }
  }
  const grids = [top];
  for (let last = top; last.w > FEW && last.h > FEW; grids.push(last)) last = half(last);

  const way = new Float32Array(size);
  const pulls = new Float32Array(size);
  const spare = new Float32Array(size);
  let gain = 0;
  for (let step = 0; step < MOST_STEPS; step++) {
    b.set(left);
    cycle(grids, 0, spare);
    const before = gain;
    gain = dot(left, top.x);
    if (gain < LEFT) break;
    const keep = step ? gain / before : 0;
    for (let n = 0; n < size; n++) way[n] = top.x[n]! + keep * way[n]!;
    pull(top, way, pulls);
    const far = gain / dot(way, pulls);
    for (let n = 0; n < size; n++) {
      x[n]! += far * way[n]!;
      left[n]! -= far * pulls[n]!;
    }
  }
  for (let j = 0; j < h - 1; j++) {
    for (let i = 1; i < w - 1; i++) psi[j * w + i] = x[(j + 1) * row + i]!;
  }
}
