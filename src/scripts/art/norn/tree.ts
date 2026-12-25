/**
 * The world tree as an engraving: strands that run from a branch of the crown through the
 * trunk into a root, each a curve with a radius, painted into a field of ink with bark that
 * follows the curve and light from the upper left. Coordinates are samples of the field
 * (see `engrave.ts`).
 */
import { SX, SY, cellInk, pickGlyph, random } from "./engrave";
import type { Work } from "./engrave";

/** Layer 0 is the tree itself, 1 to 3 the roots of a service. */
export const LAYERS = 4;
export const ALL = 0b1111;

/** Fractions of the picture. */
type Point = readonly [x: number, y: number];
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
  ground: number;
  /** Where each service's button is centred, and where each record hangs. */
  buttons: Point[];
  records: Point[][];
  strands: Main[];
}

/** A main strand: its radius at the trunk and at the end, in samples, and its path. */
interface Main {
  layer: number;
  r: number;
  end: number;
  path: Point[];
}

/** `path` is x, y, x, y, … in thousandths of the picture. */
function strand(layer: number, r: number, end: number, ...path: number[]): Main {
  const points: Point[] = [];
  for (let k = 0; k < path.length; k += 2) points.push([path[k]! / 1000, path[k + 1]! / 1000]);
  return { layer, r, end, path: points };
}

const WIDE: Layout = {
  ground: 0.3,
  buttons: [
    [0.2, 0.355],
    [0.612, 0.52],
    [0.79, 0.345],
  ],
  records: [
    [
      [0.1, 0.885],
      [0.335, 0.925],
    ],
    [[0.575, 0.885]],
    [[0.845, 0.925]],
  ],
  strands: [
    // Branches of the crown, back to front.
    strand(0, 13, 0.8, 474, 250, 475, 170, 500, 100, 490, 40, 520, 5),
    strand(0, 15, 0.7, 462, 260, 462, 170, 410, 110, 310, 100, 220, 50, 130, 55),
    strand(0, 15, 0.7, 487, 260, 488, 180, 540, 120, 640, 115, 730, 60, 830, 70),
    strand(0, 11, 0.7, 465, 240, 458, 150, 420, 70, 360, 20),
    strand(0, 11, 0.7, 482, 240, 494, 150, 570, 70, 620, 15),
    // Roots that carry nothing: they hold the tree.
    strand(0, 14, 0.9, 455, 150, 450, 240, 410, 300, 300, 315, 180, 305, 50, 330),
    strand(0, 14, 0.9, 490, 150, 500, 240, 540, 300, 650, 310, 780, 290, 950, 320),
    strand(0, 14, 0.9, 470, 160, 465, 270, 430, 400, 440, 520, 410, 640, 430, 770),
    // Services.
    strand(
      1,
      23,
      1.6,
      462,
      130,
      455,
      240,
      410,
      340,
      330,
      410,
      230,
      450,
      150,
      550,
      130,
      680,
      85,
      780,
      100,
      880,
    ),
    strand(1, 12, 1.4, 205, 465, 215, 530, 260, 620, 265, 720, 335, 820, 335, 920),
    strand(
      3,
      23,
      1.6,
      487,
      130,
      492,
      240,
      535,
      330,
      630,
      385,
      740,
      440,
      820,
      540,
      810,
      680,
      870,
      800,
      845,
      920,
    ),
    strand(
      2,
      19,
      1.6,
      470,
      130,
      472,
      260,
      475,
      370,
      530,
      470,
      525,
      600,
      600,
      710,
      555,
      800,
      575,
      880,
    ),
  ],
};

const TALL: Layout = {
  ground: 0.27,
  buttons: [
    [0.15, 0.36],
    [0.655, 0.56],
    [0.86, 0.35],
  ],
  records: [
    [
      [0.15, 0.8],
      [0.27, 0.925],
    ],
    [[0.615, 0.925]],
    [[0.77, 0.8]],
  ],
  strands: [
    strand(0, 7, 0.8, 500, 230, 505, 150, 530, 80, 520, 10),
    strand(0, 8, 0.7, 480, 240, 475, 160, 420, 100, 300, 90, 180, 40, 60, 50),
    strand(0, 8, 0.7, 520, 240, 530, 160, 600, 110, 720, 100, 820, 50, 950, 60),
    strand(0, 6, 0.7, 490, 220, 480, 140, 420, 60, 340, 10),
    strand(0, 6, 0.7, 510, 220, 540, 140, 620, 60, 680, 10),
    strand(0, 9, 0.9, 480, 130, 475, 220, 420, 275, 280, 285, 150, 275, 20, 300),
    strand(0, 9, 0.9, 520, 130, 530, 220, 580, 275, 720, 280, 850, 265, 980, 290),
    strand(0, 9, 0.9, 500, 140, 490, 240, 450, 370, 470, 500, 430, 620, 460, 780),
    strand(
      1,
      13,
      1.3,
      475,
      120,
      470,
      230,
      430,
      320,
      320,
      380,
      250,
      470,
      240,
      600,
      140,
      700,
      150,
      795,
    ),
    strand(1, 9, 1.2, 250, 470, 245, 550, 300, 660, 350, 780, 280, 860, 270, 920),
    strand(
      3,
      13,
      1.3,
      525,
      120,
      525,
      230,
      570,
      310,
      680,
      370,
      770,
      460,
      850,
      560,
      800,
      680,
      770,
      795,
    ),
    strand(
      2,
      12,
      1.3,
      500,
      110,
      500,
      240,
      505,
      350,
      550,
      460,
      530,
      600,
      590,
      720,
      550,
      830,
      615,
      920,
    ),
  ],
};

interface Strand {
  layer: number;
  parent: number;
  /** x, y, radius and distance from the foot of the tree, per step. */
  points: Float32Array;
  length: number;
}

export interface Tree {
  cols: number;
  rows: number;
  strands: Strand[];
  /** Per layer, the distance from the foot of the tree to the farthest tip. */
  reach: number[];
}

/** Smooth curve through `path`, one sample per step. */
function spline(path: Point[], w: number, h: number): number[] {
  const at = (k: number): Point => path[Math.max(0, Math.min(path.length - 1, k))]!;
  const out: number[] = [];
  for (let k = 0; k < path.length - 1; k++) {
    const [p0, p1, p2, p3] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    const steps = Math.ceil(Math.hypot((p2[0] - p1[0]) * w, (p2[1] - p1[1]) * h));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const one = (axis: 0 | 1): number =>
        0.5 *
        (2 * p1[axis] +
          (p2[axis] - p0[axis]) * t +
          (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t +
          (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t * t * t);
      out.push(one(0) * w, one(1) * h);
    }
  }
  return out;
}

/** Widths of the words on the picture, in characters of the picture. */
export interface Labels {
  buttons: number[];
  records: number[][];
}

/** The layout of a picture that is `wide`, for the markup that lies on it. */
export const layoutOf = (wide: boolean): Layout => (wide ? WIDE : TALL);

export function* plant(cols: number, rows: number, wide: boolean, labels: Labels): Work<Tree> {
  const w = cols * SX;
  const h = rows * SY;
  const layout = layoutOf(wide);
  const scale = Math.min(w / 360, h / 270) ** 0.85;
  const rand = random(7);
  const strands: Strand[] = [];
  const foot = layout.ground * h;

  /** Boxes the roots stay out of, so the words on them can be read. */
  const keep: Box[] = [];
  layout.buttons.forEach(([x, y], k) => {
    const width = labels.buttons[k]! * SX;
    keep.push({ x: x * w - width / 2, y: y * h - SY, w: width, h: 2 * SY });
  });
  layout.records.forEach((list, k) =>
    list.forEach(([x, y], i) => {
      const width = labels.records[k]![i]! * SX;
      keep.push({ x: x * w - width / 2, y: y * h, w: width, h: 1.8 * SY });
    }),
  );
  const kept = (x: number, y: number, pad: number): boolean =>
    keep.some(
      (box) =>
        x > box.x - pad && x < box.x + box.w + pad && y > box.y - pad && y < box.y + box.h + pad,
    );

  /** Who has grown where, on a grid of 2 x 2 samples, so side roots look for open ground. */
  const gw = (w >> 1) + 1;
  const taken = new Int16Array(gw * ((h >> 1) + 1)).fill(-1);
  const claim = (id: number, points: Float32Array): void => {
    for (let k = 0; k < points.length; k += 4) {
      const r = points[k + 2]! + 1.2;
      for (let y = points[k + 1]! - r; y <= points[k + 1]! + r; y += 2)
        for (let x = points[k]! - r; x <= points[k]! + r; x += 2)
          if (x >= 0 && y >= 0 && x < w && y < h) taken[(y >> 1) * gw + (x >> 1)] = id;
    }
  };
  const owner = (x: number, y: number): number => taken[(y >> 1) * gw + (x >> 1)] ?? -1;

  const add = (
    layer: number,
    parent: number,
    xy: number[],
    r0: number,
    r1: number,
    start: number,
    power: number,
  ): number => {
    const n = xy.length / 2;
    const points = new Float32Array(n * 4);
    let s = start;
    for (let k = 0; k < n; k++) {
      if (k) s += Math.hypot(xy[2 * k]! - xy[2 * k - 2]!, xy[2 * k + 1]! - xy[2 * k - 1]!);
      const t = k / Math.max(1, n - 1);
      const knots = 1 + 0.13 * Math.sin(s * 0.13 + parent) * Math.sin(s * 0.047 + layer);
      points.set(
        [xy[2 * k]!, xy[2 * k + 1]!, (r1 + (r0 - r1) * (1 - t) ** power) * knots, s],
        k * 4,
      );
    }
    strands.push({ layer, parent, points, length: n });
    claim(strands.length - 1, points);
    return strands.length - 1;
  };

  /** Side roots (or twigs, above the ground) of one strand, and theirs. */
  const branch = (id: number, depth: number, from: number): void => {
    const { layer, points, length } = strands[id]!;
    const up =
      points[(length - 1) * 4 + 1]! < foot &&
      points[1]! < foot &&
      points[(length - 1) * 4 + 1]! < points[1]!;
    let side = rand() < 0.5 ? -1 : 1;
    for (let k = from; k < length - 3;) {
      const r = points[k * 4 + 2]!;
      const x0 = points[k * 4]!;
      const y0 = points[k * 4 + 1]!;
      const left = length - k;
      side = -side;
      const next = Math.max(1, length - 1 - k < 4 ? 1 : 4);
      let angle =
        Math.atan2(points[(k + next) * 4 + 1]! - y0, points[(k + next) * 4]! - x0) +
        side * (0.45 + rand() * 0.75);
      const want = Math.min(left * 1.1, (28 + rand() * 74) * scale) * (depth ? 0.62 : 1) + 6;
      const xy: number[] = [];
      let x = x0;
      let y = y0;
      const bend = (rand() - 0.5) * 0.05;
      const wave = rand() * 6;
      for (let i = 0; i < want; i++) {
        xy.push(x, y);
        angle += bend + Math.sin(i * 0.16 + wave) * 0.06 + (rand() - 0.5) * 0.16;
        // Roots turn down and twigs turn up, slowly.
        angle += Math.sin((up ? -1.35 : 1.35) - angle) * (up ? 0.03 : 0.018);
        x += Math.cos(angle);
        y += Math.sin(angle);
        if (x < 2 || x > w - 3 || y < 1 || y > h - 3 || kept(x, y, 3)) break;
        if (up ? y > foot - 6 : y < foot + 5) break;
        const other = owner(x, y);
        if (i > r + 5 && other >= 0 && other !== id) break;
      }
      if (xy.length > 2 * (r + 6)) {
        const thick = Math.max(0.55, r * (0.3 + rand() * 0.2));
        const child = add(layer, id, xy, thick, 0.4, points[k * 4 + 3]!, 0.9);
        if (depth < 2 && xy.length > 24) branch(child, depth + 1, Math.ceil(r + 5));
      }
      k += Math.round((5 + rand() * 8) * (depth ? 0.8 : 1) * Math.max(0.7, scale));
    }
  };

  const forkOf = (
    layer: number,
    x: number,
    y: number,
  ): { id: number; along: number } | undefined => {
    let found: { id: number; along: number; far: number } | undefined;
    strands.forEach(({ layer: other, points }, id) => {
      if (other !== layer) return;
      for (let k = 0; k < points.length; k += 4) {
        const far = Math.hypot(points[k]! - x, points[k + 1]! - y);
        if (far < (found?.far ?? Infinity)) found = { id, along: points[k + 3]!, far };
      }
    });
    return found;
  };

  const mains: number[] = [];
  for (const { layer, r, end, path } of layout.strands) {
    yield;
    const xy = spline(path, w, h);
    // Roots wander; the more, the farther from the tree.
    const p = rand() * 6;
    for (let k = 0; k < xy.length; k += 2) {
      const far =
        Math.min(1, Math.max(0, (xy[k + 1]! - foot) / (0.3 * h))) *
        Math.min(1, (xy.length - k) / 40);
      xy[k]! += Math.sin(k * 0.05 + p) * 2.6 * far * scale;
      xy[k + 1]! += Math.sin(k * 0.037 + p * 2) * 1.6 * far * scale;
    }
    let toFoot = 0;
    while (toFoot < xy.length / 2 && xy[2 * toFoot + 1]! < foot) toFoot++;
    const down = path.at(-1)![1] > path[0]![1];
    // A root that starts below the ground forks off the one it starts on.
    const from = down && path[0]![1] > layout.ground ? forkOf(layer, xy[0]!, xy[1]!) : undefined;
    const along = from?.along ?? (down ? -toFoot : 0);
    mains.push(add(layer, from?.id ?? -1, xy, r * scale, end, along, down ? 1.25 : 1.05));
  }
  for (const id of mains) {
    yield;
    const { points, length, layer } = strands[id]!;
    let from = 0;
    if (layer || points[(length - 1) * 4 + 1]! > foot)
      while (from < length && points[from * 4 + 1]! < foot + 14 * scale) from++;
    else from = Math.round(length * 0.3);
    if (from > length * 0.7) from = Math.round(length * 0.4);
    branch(id, 0, from);
  }

  const reach = Array.from({ length: LAYERS }, (_, layer) =>
    strands.reduce(
      (far, s) => (s.layer === layer ? Math.max(far, s.points[(s.length - 1) * 4 + 3]!) : far),
      0,
    ),
  );
  return { cols, rows, strands, reach };
}

const LIGHT = [-0.58, -0.52, 0.63] as const;

/**
 * Paints the strands of the layers in `alive` (a bit per layer). `dark` draws the light
 * instead of the shadow, for light characters on a dark ground. `spans` receives, per layer
 * and character, how far along the roots of that layer it lies.
 */
export function* paint(
  tree: Tree,
  alive: number,
  dark: boolean,
  spans?: Float32Array[],
): Work<Float32Array> {
  const w = tree.cols * SX;
  const h = tree.rows * SY;
  const field = new Float32Array(w * h);
  const who = new Int16Array(w * h).fill(-1);
  const near = new Float32Array(w * h).fill(Infinity);
  const across = new Float32Array(w * h);
  const along = new Float32Array(w * h);
  const step = new Int32Array(w * h);

  // Side roots first: they come out from behind the root they leave.
  const order = tree.strands.map((_, k) => k);
  const depth = (k: number): number =>
    tree.strands[k]!.parent < 0 ? 0 : 1 + depth(tree.strands[k]!.parent);
  const depths = order.map(depth);
  order.sort((a, b) => depths[b]! - depths[a]! || a - b);

  for (const id of order) {
    const strand = tree.strands[id]!;
    if (!(alive & (1 << strand.layer))) continue;
    yield;
    const { points, length, parent } = strand;
    let x0 = Infinity,
      x1 = 0,
      y0 = Infinity,
      y1 = 0;
    for (let k = 0; k < length - 1; k++) {
      const ax = points[k * 4]!,
        ay = points[k * 4 + 1]!;
      const dx = points[k * 4 + 4]! - ax,
        dy = points[k * 4 + 5]! - ay;
      const len = dx * dx + dy * dy || 1;
      const r = points[k * 4 + 2]! + 2.6;
      const l = Math.max(0, Math.floor(Math.min(ax, ax + dx) - r)),
        t = Math.max(0, Math.floor(Math.min(ay, ay + dy) - r));
      const e = Math.min(w - 1, Math.ceil(Math.max(ax, ax + dx) + r)),
        b = Math.min(h - 1, Math.ceil(Math.max(ay, ay + dy) + r));
      x0 = Math.min(x0, l);
      x1 = Math.max(x1, e);
      y0 = Math.min(y0, t);
      y1 = Math.max(y1, b);
      for (let y = t; y <= b; y++)
        for (let x = l; x <= e; x++) {
          const px = x + 0.5 - ax,
            py = y + 0.5 - ay;
          const u = Math.max(0, Math.min(1, (px * dx + py * dy) / len));
          const qx = px - dx * u,
            qy = py - dy * u;
          const d = Math.sqrt(qx * qx + qy * qy) / points[k * 4 + 2]!;
          const at = y * w + x;
          if (d < near[at]!) {
            near[at] = d;
            across[at] = dx * py - dy * px > 0 ? 1 : -1;
            along[at] = points[k * 4 + 3]! + u;
            step[at] = k;
          }
        }
    }
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const at = y * w + x;
        const d = near[at]!;
        if (d === Infinity) continue;
        near[at] = Infinity;
        const k = step[at]! * 4;
        const r = points[k + 2]!;
        const gap = (d - 1) * r;
        if (spans && gap < 1.7) {
          const span = spans[strand.layer]!;
          const cell = Math.floor(y / SY) * tree.cols + Math.floor(x / SX);
          span[cell] = Math.min(span[cell]!, along[at]!);
        }
        if (gap > 0.5) {
          // Bare ground around a root in front of another, not where they join.
          const other = who[at]!;
          if (
            gap < 1.7 &&
            r > 1.3 &&
            other >= 0 &&
            other !== parent &&
            tree.strands[other]!.parent !== id
          )
            field[at] = 0;
          continue;
        }
        const cover = Math.min(1, 0.5 - gap);
        const s = along[at]!;
        const u = Math.min(1, d) * across[at]!;
        let ink: number;
        if (r < 1.5) ink = 0.5 + 0.25 * Math.min(1, r);
        else {
          const dx = points[k + 4]! - points[k]!,
            dy = points[k + 5]! - points[k + 1]!;
          const len = Math.hypot(dx, dy) || 1;
          const nx = (-dy / len) * u,
            ny = (dx / len) * u,
            nz = Math.sqrt(1 - u * u);
          const lit = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
          const lines = Math.max(1, r / 3.1);
          const wander = Math.sin(s * 0.11 + id) * 0.35 + Math.sin(s * 0.043 + id * 2) * 0.6;
          const ridge =
            0.5 +
            0.5 *
              Math.cos(
                Math.PI * 2 * ((Math.asin(u) / Math.PI) * 2 * lines * 0.5 + s * 0.012 + wander),
              );
          const level = (dark ? 0.06 + lit * 0.72 : 0.84 - lit * 0.84) - (parent < 0 ? 0 : 0.14);
          ink = Math.max(0, Math.min(1, 0.5 + (level - ridge * 0.8) * 2.1));
          const edge = Math.max(0, 1 - ((1 - d) * r) / 1.5);
          ink = Math.max(ink, edge * (dark ? 0.5 + 0.4 * lit : 0.95 - 0.4 * lit));
        }
        field[at] = field[at]! * (1 - cover) + ink * cover;
        if (cover > 0.4) who[at] = id;
      }
  }
  return field;
}

export interface Print {
  codes: Uint8Array;
  /** 0 to 3, by how much ink the cell holds. */
  tones: Uint8Array;
}

/** The characters of a field, row by row. */
export function* print(field: Float32Array, cols: number, rows: number): Work<Print> {
  const codes = new Uint8Array(cols * rows);
  const tones = new Uint8Array(cols * rows);
  for (let row = 0, k = 0; row < rows; row++) {
    yield;
    for (let col = 0; col < cols; col++, k++) {
      codes[k] = pickGlyph(field, cols * SX, col, row);
      const ink = cellInk(field, cols * SX, col, row);
      tones[k] = ink > 0.52 ? 3 : ink > 0.34 ? 2 : ink > 0.2 ? 1 : 0;
    }
  }
  return { codes, tones };
}

/** The characters of the tree with the layers in `alive`; see `paint`. */
export function* engrave(
  tree: Tree,
  alive: number,
  dark: boolean,
  spans?: Float32Array[],
): Work<Print> {
  return yield* print(yield* paint(tree, alive, dark, spans), tree.cols, tree.rows);
}
