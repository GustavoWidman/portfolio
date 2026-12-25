/**
 * The water of one reach of the river, as numbers. Solves the stream function of a channel
 * with stones in it, div(r grad psi) = 0, where r is small in the channel and large in the
 * stones and on the banks, then follows its level lines from end to end. A level line of the
 * stream function is a line the water flows along, so the lines part round every stone and
 * close in where the channel narrows.
 *
 * Runs in a worker; it knows nothing of the page.
 */
import { BAND, PATH_STEP, STRIDE } from "./format";

/** Where the middle of the channel runs: x, y and half its width. */
export type Course = [x: number, y: number, half: number][];

export interface Stone {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Job {
  width: number;
  top: number;
  bottom: number;
  course: Course;
  /** A side stream from the right that brings `flux` more water (the main stream is 1). */
  side?: { course: Course; flux: number };
  stones: Stone[];
  /** Distance from a stone where the water starts, and where it runs freely. */
  pads: [number, number];
  /** Size of the grid, and the part of the page across that it covers, sides of the window and more. */
  grid: number;
  across: [number, number];
  /** Distance between characters along a line and between lines, in CSS pixels. */
  step: number;
  line: number;
  /** A bend reaches at most this far up and down the stream from its middle. */
  spill: number;
  /** Widths of the stream at which it counts as quick and as slow. */
  quick: [number, number];
}

export interface Reach {
  top: number;
  bottom: number;
  data: Float32Array<ArrayBuffer>;
  /** First character of each band; one more entry than there are bands. */
  bands: Uint32Array<ArrayBuffer>;
  /** The line the fish keeps to: x, y and half the width of the stream, every `PATH_STEP`. */
  path: Float32Array<ArrayBuffer>;
  /** The stream function, for the drift of eddies. */
  field: {
    x: number;
    y: number;
    columns: number;
    rows: number;
    grid: number;
    psi: Float32Array<ArrayBuffer>;
  };
}

/** Lines of water at the finest division. Which of them show depends on the room they have. */
const LINES = 128;
const BANK = 0.003;
const STONE = 0.004;
/** Pixels between two cuts across the stream when its bed is dug. */
const CUT = 12;
/** Turns of the solver on the finest grids, and on the small ones they start from. */
const TURNS = 50;
const FIRST_TURNS = 600;

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Catmull-Rom through the points of a course, about every `step` pixels. */
function resample(course: Course, step: number): Course {
  const out: Course = [];
  for (let i = 0; i < course.length - 1; i++) {
    const a = course[Math.max(i - 1, 0)]!;
    const b = course[i]!;
    const c = course[i + 1]!;
    const d = course[Math.min(i + 2, course.length - 1)]!;
    const n = Math.max(4, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const at = (j: 0 | 1): number =>
        b[j] +
        0.5 *
          t *
          (c[j] -
            a[j] +
            t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j])));
      out.push([at(0), at(1), mix(b[2], c[2], t * t * (3 - 2 * t))]);
    }
  }
  out.push(course.at(-1)!);
  return out;
}

interface Level {
  k: Float32Array;
  w: number;
  h: number;
}

/** Successive over-relaxation in two colours. The left wall is 0, `right` and `floor` give the others. */
function relax(
  { k, w, h }: Level,
  psi: Float32Array,
  right: (v: number) => number,
  floor: (u: number) => number,
  turns: number,
): void {
  const east = new Float32Array(w * h);
  const south = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const n = j * w + i;
      if (i < w - 1) east[n] = (1 / k[n]! + 1 / k[n + 1]!) / 2;
      if (j < h - 1) south[n] = (1 / k[n]! + 1 / k[n + w]!) / 2;
    }
  }
  for (let j = 0; j < h; j++) {
    psi[j * w] = 0;
    psi[j * w + w - 1] = right(j / (h - 1));
  }
  for (let i = 0; i < w; i++) psi[(h - 1) * w + i] = floor(i / (w - 1));
  for (let turn = 0; turn < turns; turn++) {
    for (let j = 0; j < h - 1; j++) {
      const up = j ? w : 0;
      for (let i = 1 + ((j + turn) & 1), n = j * w + i; i < w - 1; i += 2, n += 2) {
        const e = east[n]!;
        const q = east[n - 1]!;
        const s = south[n]!;
        const t = up ? south[n - w]! : 0;
        const next =
          (e * psi[n + 1]! + q * psi[n - 1]! + s * psi[n + w]! + t * psi[n - up]!) /
          (e + q + s + t);
        psi[n] = psi[n]! + 1.93 * (next - psi[n]!);
      }
    }
  }
}

export function solve(job: Job): Reach {
  const { width, grid, step, stones, pads } = job;
  const [x0, x1] = job.across;
  const y0 = job.top;
  const w = Math.ceil((x1 - x0) / grid) + 1;
  const h = Math.ceil((job.bottom - y0) / grid) + 1;
  const total = 1 + (job.side?.flux ?? 0);

  // How far from the middle of the stream, where its edge is about 1, and from a stone in pixels.
  const off = new Float32Array(w * h).fill(9);
  const near = new Float32Array(w * h).fill(999);
  const carve = (course: Course): void => {
    const points = resample(course, CUT);
    points.forEach(([cx, cy, half], n) => {
      const [ax, ay] = points[Math.max(0, n - 1)]!;
      const [bx, by] = points[Math.min(points.length - 1, n + 1)]!;
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const tx = (bx - ax) / l;
      const ty = (by - ay) / l;
      // A cut across the stream: as wide as the stream, and no longer than `spill`.
      const along = Math.min(half, job.spill);
      const rx = 1.4 * Math.hypot(half * ty, along * tx);
      const ry = 1.4 * Math.hypot(half * tx, along * ty);
      const i1 = Math.min(w - 1, (cx + rx - x0) / grid);
      const j1 = Math.min(h - 1, (cy + ry - y0) / grid);
      for (let j = Math.max(0, Math.floor((cy - ry - y0) / grid)); j <= j1; j++) {
        const y = y0 + j * grid - cy;
        for (let i = Math.max(0, Math.floor((cx - rx - x0) / grid)); i <= i1; i++) {
          const x = x0 + i * grid - cx;
          const u = (x * tx + y * ty) / along;
          const v = (y * tx - x * ty) / half;
          const d = u * u + v * v;
          if (d < off[j * w + i]!) off[j * w + i] = d;
        }
      }
    });
  };
  carve(job.course);
  if (job.side) carve(job.side.course);
  for (const stone of stones) {
    const reach = pads[1] + grid;
    const i1 = Math.min(w - 1, (stone.right + reach - x0) / grid);
    const j1 = Math.min(h - 1, (stone.bottom + reach - y0) / grid);
    for (let j = Math.max(0, Math.floor((stone.top - reach - y0) / grid)); j <= j1; j++) {
      for (let i = Math.max(0, Math.floor((stone.left - reach - x0) / grid)); i <= i1; i++) {
        const x = x0 + i * grid;
        const y = y0 + j * grid;
        const d = Math.hypot(
          Math.max(stone.left - x, 0, x - stone.right),
          Math.max(stone.top - y, 0, y - stone.bottom),
        );
        if (d < near[j * w + i]!) near[j * w + i] = d;
      }
    }
  }
  // How easily water passes: 1 in the channel, next to nothing on the banks and in the stones.
  const open = off.map((d) => Math.max(BANK, d < 3 ? Math.exp(-d * d) : 0));
  const water = open.map((v, n) => smooth(0.04, 0.6, v) * smooth(pads[0], pads[0] + 18, near[n]!));
  for (let n = 0; n < open.length; n++)
    open[n] = open[n]! * mix(STONE, 1, smooth(pads[0], pads[1], near[n]!));

  // Coarse grids first: each gives the next one its start, so a page of water needs few turns.
  // They average how easily water passes, which keeps a stream thinner than a cell open.
  const levels: Level[] = [{ k: open, w, h }];
  while (levels[0]!.w > 30 && levels[0]!.h > 16) {
    const { k, w: a, h: b } = levels[0]!;
    const w2 = Math.ceil(a / 2);
    const h2 = Math.ceil(b / 2);
    const half = new Float32Array(w2 * h2);
    for (let j = 0; j < h2; j++) {
      for (let i = 0; i < w2; i++) {
        let sum = 0;
        let count = 0;
        for (let y = j * 2; y < Math.min(b, j * 2 + 2); y++) {
          for (let x = i * 2; x < Math.min(a, i * 2 + 2); x++) {
            sum += k[y * a + x]!;
            count++;
          }
        }
        half[j * w2 + i] = sum / count;
      }
    }
    levels.unshift({ k: half, w: w2, h: h2 });
  }
  const [endX, , endHalf] = job.course.at(-1)!;
  const mouth = job.side?.course[0];
  const right = (v: number): number =>
    mouth
      ? 1 + (total - 1) * smooth(mouth[1] - mouth[2], mouth[1] + mouth[2], y0 + v * (h - 1) * grid)
      : 1;
  const floor = (u: number): number =>
    total * clamp((x0 + u * (w - 1) * grid - endX + endHalf * 0.85) / (endHalf * 1.7), 0, 1);
  let psi = new Float32Array(0);
  let pw = 0;
  let ph = 0;
  for (const level of levels) {
    const next = new Float32Array(level.w * level.h);
    for (let j = 0; j < level.h; j++) {
      for (let i = 0; i < level.w; i++) {
        if (!pw) {
          next[j * level.w + i] = i / (level.w - 1);
          continue;
        }
        const x = Math.min(i / 2, pw - 1.001);
        const y = Math.min(j / 2, ph - 1.001);
        const n = (y | 0) * pw + (x | 0);
        const f = x % 1;
        next[j * level.w + i] = mix(
          mix(psi[n]!, psi[n + 1]!, f),
          mix(psi[n + pw]!, psi[n + pw + 1]!, f),
          y % 1,
        );
      }
    }
    relax(level, next, right, floor, level.w > 90 ? TURNS : FIRST_TURNS);
    psi = next;
    pw = level.w;
    ph = level.h;
  }

  /** The stream function between the grid points (cubic B-spline) and its slope: value, d/dx, d/dy. */
  const at = [0, 0, 0];
  const bx = [0, 0, 0, 0];
  const by = [0, 0, 0, 0];
  const dx = [0, 0, 0, 0];
  const dy = [0, 0, 0, 0];
  const basis = (f: number, b: number[], d: number[]): void => {
    const g = 1 - f;
    b[0] = (g * g * g) / 6;
    b[1] = (4 - 6 * f * f + 3 * f * f * f) / 6;
    b[2] = (4 - 6 * g * g + 3 * g * g * g) / 6;
    b[3] = (f * f * f) / 6;
    d[0] = (-g * g) / 2;
    d[1] = (3 * f * f - 4 * f) / 2;
    d[2] = (-3 * g * g + 4 * g) / 2;
    d[3] = (f * f) / 2;
  };
  const sample = (x: number, y: number): void => {
    const u = clamp((x - x0) / grid, 1, w - 2.001);
    const v = clamp((y - y0) / grid, 1, h - 2.001);
    const i = u | 0;
    const j = v | 0;
    basis(u - i, bx, dx);
    basis(v - j, by, dy);
    let s = 0;
    let sx = 0;
    let sy = 0;
    for (let b = 0; b < 4; b++) {
      const row = Math.min(h - 1, j + b - 1) * w + i - 1;
      const r0 = psi[row]!;
      const r1 = psi[row + 1]!;
      const r2 = psi[row + 2]!;
      const r3 = psi[Math.min(row + 3, psi.length - 1)]!;
      const value = bx[0]! * r0 + bx[1]! * r1 + bx[2]! * r2 + bx[3]! * r3;
      s += by[b]! * value;
      sy += dy[b]! * value;
      sx += by[b]! * (dx[0]! * r0 + dx[1]! * r1 + dx[2]! * r2 + dx[3]! * r3);
    }
    at[0] = s;
    at[1] = sx / grid;
    at[2] = sy / grid;
  };
  /** A value of the grid between its points. */
  const read = (values: Float32Array, x: number, y: number): number => {
    const u = clamp((x - x0) / grid, 0, w - 1.001);
    const v = clamp((y - y0) / grid, 0, h - 1.001);
    const n = (v | 0) * w + (u | 0);
    return mix(
      mix(values[n]!, values[n + 1]!, u % 1),
      mix(values[n + w]!, values[n + w + 1]!, u % 1),
      v % 1,
    );
  };

  /** Where a level enters: along the top, or for the side stream along the right wall. */
  const source = (level: number): [number, number] | undefined => {
    if (level < 1) {
      for (let i = 1; i < w - 1; i++) {
        const a = psi[w + i]!;
        const b = psi[w + i + 1]!;
        if (a <= level && b > level) return [x0 + (i + (level - a) / (b - a)) * grid, y0 + grid];
      }
      return undefined;
    }
    for (let j = 1; j < h - 1; j++) {
      const a = psi[j * w + w - 2]!;
      const b = psi[j * w + 2 * w - 2]!;
      if (a <= level && b > level)
        return [x0 + (w - 2) * grid, y0 + (j + (level - a) / (b - a)) * grid];
    }
    return undefined;
  };

  /** Follows one level downstream, calling `visit` at every step until it leaves the reach. */
  const follow = (
    level: number,
    stride: (room: number) => number,
    visit: (x: number, y: number, room: number) => void,
  ): void => {
    const start = source(level);
    if (!start) return;
    let [x, y] = start;
    for (let turn = 0; turn < 4000; turn++) {
      sample(x, y);
      let slope = Math.hypot(at[1]!, at[2]!);
      if (slope < 1e-7) return;
      // back onto the level, then half a step to find the direction of the whole one
      const back = clamp((at[0]! - level) / slope, -4, 4);
      x -= (back * at[1]!) / slope;
      y -= (back * at[2]!) / slope;
      const room = 1 / slope;
      visit(x, y, room);
      const go = stride(room);
      const mx = x - (at[2]! / slope) * go * 0.5;
      const my = y + (at[1]! / slope) * go * 0.5;
      sample(mx, my);
      slope = Math.hypot(at[1]!, at[2]!);
      if (slope < 1e-7) return;
      x -= (at[2]! / slope) * go;
      y += (at[1]! / slope) * go;
      if (y > job.bottom - grid || y < y0 || x < x0 + grid || x > x0 + (w - 1) * grid) return;
    }
  };

  const bandCount = Math.ceil((job.bottom - y0) / BAND) + 1;
  const store: number[][] = Array.from({ length: bandCount }, () => []);
  const quickness = (room: number): number => 1 - smooth(job.quick[0], job.quick[1], room);
  const stride = (room: number): number => step * (1 + 0.35 * quickness(room));
  const count = Math.round(LINES * total);
  for (let n = 1; n < count; n++) {
    let order = 0;
    while (!((n >> order) & 1)) order++;
    const xs: number[] = [];
    const ys: number[] = [];
    const weights: number[] = [];
    const quicks: number[] = [];
    // Neighbouring lines start out of step, so their characters never stand in columns.
    let slot = 0;
    const late = (n * 0.618) % 1;
    follow(
      n / LINES,
      (room) => (slot++ ? stride(room) : stride(room) * (0.05 + late)),
      (x, y, room) => {
        const quick = quickness(room);
        const need = job.line * mix(1, 0.74, quick);
        const gap = (room / LINES) * 2 ** order;
        let weight = 0;
        if (x > -30 && x < width + 30)
          weight = smooth(need * 0.86, need * 1.3, gap) * read(water, x, y);
        xs.push(x);
        ys.push(y);
        weights.push(weight);
        quicks.push(quick);
      },
    );
    let band = -1;
    const put = (i: number, end: boolean): void => {
      const a = Math.max(0, i - 1);
      const b = Math.min(xs.length - 1, i + 1);
      const slope = Math.atan2(ys[b]! - ys[a]!, xs[b]! - xs[a]!);
      store[band]!.push(
        xs[i]!,
        ys[i]!,
        i,
        n,
        slope,
        weights[i]!,
        quicks[i]!,
        end ? -1 : read(near, xs[i]!, ys[i]!),
      );
    };
    for (let i = 0; i < xs.length; i++) {
      const seen =
        weights[i]! > 0.01 || (weights[i + 1] ?? 0) > 0.01 || (weights[i - 1] ?? 0) > 0.01;
      const home = clamp(Math.floor((ys[i]! - y0) / BAND), 0, bandCount - 1);
      if (band >= 0 && (!seen || home !== band)) {
        put(i, true);
        band = -1;
      }
      if (seen && band < 0) band = home;
      if (seen) put(i, i === xs.length - 1);
    }
  }
  const bands = new Uint32Array(bandCount + 1);
  store.forEach((band, i) => (bands[i + 1] = bands[i]! + band.length / STRIDE));
  const data = new Float32Array(bands[bandCount]! * STRIDE);
  store.forEach((band, i) => data.set(band, bands[i]! * STRIDE));

  const path: number[] = [];
  follow(
    0.52,
    () => PATH_STEP,
    (x, y, room) => path.push(x, y, room / 2),
  );
  return {
    top: y0,
    bottom: job.bottom,
    data,
    bands,
    path: new Float32Array(path),
    field: { x: x0, y: y0, columns: w, rows: h, grid, psi },
  };
}
