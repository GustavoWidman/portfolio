/**
 * A cluster of beech mushrooms as an engraving. Each one is a small solid: a domed cap whose
 * edge curls under, gills below it, and a curved pale stem. A ray per sample finds what is
 * seen there once; the marbling of the caps is then inked from the digest of a word, as
 * often as the word changes. Lengths are samples of the field (see `../norn/engrave.ts`).
 */
import { SX, SY, cellInk, finish, pickGlyph, random } from "../norn/engrave";
import type { Work } from "../norn/engrave";

interface Shape {
  /** Middle of the cap: sideways from the foot and up, in heights of the picture. */
  x: number;
  up: number;
  r: number;
  /** Lean in the picture and towards the viewer, in degrees; below zero the gills show. */
  lean: number;
  nod: number;
  /** Height of the dome against its radius. */
  dome: number;
}

const shape = (
  x: number,
  up: number,
  r: number,
  lean: number,
  nod: number,
  dome: number,
): Shape => ({
  x,
  up,
  r,
  lean,
  nod,
  dome,
});

/** Back to front. */
const WIDE: Shape[] = [
  shape(-0.17, 0.77, 0.19, -7, 30, 0.74),
  shape(0.26, 0.69, 0.172, 11, 26, 0.74),
  shape(-0.58, 0.62, 0.158, -24, -14, 0.7),
  shape(0.64, 0.54, 0.15, 26, -16, 0.72),
  shape(-0.39, 0.47, 0.145, -15, 34, 0.8),
  shape(0.05, 0.47, 0.158, 3, 40, 0.8),
  shape(0.43, 0.34, 0.138, 19, 36, 0.8),
  shape(-0.78, 0.32, 0.12, -38, 22, 0.8),
  shape(0.83, 0.27, 0.112, 41, -18, 0.8),
  shape(-0.16, 0.21, 0.115, -7, 42, 0.88),
  shape(0.2, 0.14, 0.085, 10, 38, 0.96),
  shape(-0.45, 0.16, 0.085, -28, 34, 0.96),
];

/** A narrow picture has room for fewer: every one of them shows its stem. */
const TALL: Shape[] = [
  shape(-0.2, 0.775, 0.19, -7, 28, 0.76),
  shape(0.27, 0.72, 0.18, 11, 24, 0.76),
  shape(-0.58, 0.62, 0.155, -20, -13, 0.72),
  shape(0.68, 0.55, 0.15, 22, -15, 0.74),
  shape(-0.37, 0.4, 0.15, -10, 34, 0.82),
  shape(0.06, 0.45, 0.17, 3, 40, 0.84),
  shape(0.45, 0.33, 0.13, 13, 34, 0.88),
  shape(-0.72, 0.3, 0.105, -20, 26, 0.88),
  shape(-0.13, 0.2, 0.085, -5, 40, 0.98),
];

/** What a sample shows. */
const enum Seen {
  Nothing,
  Cap,
  Gills,
  Stem,
}

export interface Mushroom {
  /** Its box in the picture, in characters. */
  col: number;
  row: number;
  cols: number;
  rows: number;
  /** Samples of its box. */
  seen: Uint8Array;
  /** Light that falls on the sample, and the shine on a cap. */
  light: Float32Array;
  shine: Float32Array;
  /** Ink that no word changes: outlines, gills, fibres. */
  mark: Float32Array;
  /** Where on the cap, on a disc of radius 1. */
  u: Float32Array;
  v: Float32Array;
  /** Stems melt into the ground near the foot. */
  fade: Float32Array;
  /** Cells that hold part of a cap: the ones a new word changes. */
  capCells: Uint16Array;
  capped: Uint8Array;
  /** Cells that hide what stands behind. */
  solid: Uint8Array;
  /** Width of the pale cracks between the patches, and how many patches there is room for. */
  crack: number;
  patches: number;
}

/** A mushroom inked for one theme: its samples, and the character and tone of every cell. */
export interface Face {
  dark: boolean;
  field: Float32Array;
  codes: Uint8Array;
  tones: Uint8Array;
}

export function faceOf({ seen, solid }: Mushroom, dark: boolean): Face {
  return {
    dark,
    field: new Float32Array(seen.length),
    codes: new Uint8Array(solid.length).fill(32),
    tones: new Uint8Array(solid.length),
  };
}

/** A patch of the marbling: place on the disc, and how dark. */
export const PATCHES = 12;
export type Marbling = Float32Array;

/**
 * The marbling of one cap, drawn from the digest: a few of its bytes, different ones for every
 * cap, seed where the patches lie and how dark each is.
 */
export function marbling(digest: Uint8Array, cap: number): Marbling {
  const at = (k: number): number => digest[(cap * 5 + k) % digest.length]!;
  const rand = random((at(0) << 24) | (at(1) << 16) | (at(2) << 8) | (at(3) ^ at(4)));
  const out = new Float32Array(PATCHES * 3);
  for (let k = 0; k < PATCHES; k++) {
    let best = -1;
    // The farthest of a few tries keeps the patches apart without a pattern.
    for (let attempt = 0; attempt < 5; attempt++) {
      const angle = rand() * Math.PI * 2;
      const far = Math.sqrt(rand()) * 0.98;
      const x = Math.cos(angle) * far;
      const y = Math.sin(angle) * far;
      let room = 4;
      for (let j = 0; j < k; j++)
        room = Math.min(room, (out[j * 3]! - x) ** 2 + (out[j * 3 + 1]! - y) ** 2);
      if (room > best) {
        best = room;
        out[k * 3] = x;
        out[k * 3 + 1] = y;
      }
    }
    out[k * 3 + 2] = 0.35 + 0.65 * rand();
  }
  return out;
}

const LIGHT = [-0.5, -0.62, 0.6] as const;
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * How the stems stand: how far apart their feet are, how far up they melt into the ground, and
 * how much higher than the middle one the outer ones do.
 */
interface Ground {
  apart: number;
  melt: number;
  round: number;
}

/** In a wide picture they come out of one foot; in a narrow one each has its own. */
const FOOT: Ground = { apart: 0.2, melt: 0.17, round: 0 };
const FEET: Ground = { apart: 0.5, melt: 0.1, round: 0.17 };

/** `tall` is the height of the cluster, which stands at the foot of a picture of `w` by `h`. */
function* grow(
  m: Shape,
  id: number,
  w: number,
  h: number,
  tall: number,
  ground: Ground,
): Work<Mushroom> {
  const rand = random(id * 977 + 5);
  const R = m.r * tall;
  const cx = w / 2 + m.x * tall;
  const cy = h - m.up * tall;
  const lean = (m.lean * Math.PI) / 180;
  const nod = (m.nod * Math.PI) / 180;
  const ax = Math.sin(lean) * Math.cos(nod);
  const ay = -Math.cos(lean) * Math.cos(nod);
  const az = Math.sin(nod);
  // Two directions across the axis, to measure angles around it.
  const ex = Math.cos(lean),
    ey = Math.sin(lean);
  const fx = -az * ey,
    fy = az * ex,
    fz = ax * ey - ay * ex;
  const H = R * m.dome;
  const wobble = [rand() * 6, rand() * 6, rand() * 6];
  const edge = (a: number): number =>
    R *
    (1 +
      0.045 * Math.sin(2 * a + wobble[0]!) +
      0.03 * Math.sin(3 * a + wobble[1]!) +
      0.014 * Math.sin(7 * a + wobble[2]!));
  const top = (p: number): number => H * Math.sqrt(Math.max(0, 1 - p ** 2.5));
  const under = (p: number): number =>
    R * (-0.17 * Math.exp(-(((p - 0.88) / 0.13) ** 2)) + 0.05 * (1 - p));

  // The stem leaves the shared foot upwards and arrives along the axis of the cap.
  const thick = R * (0.27 + rand() * 0.06);
  const sx = w / 2 + m.x * tall * ground.apart;
  const sy = h + thick;
  const reach = Math.hypot(cx - sx, cy - sy);
  const bx = cx - Math.sin(lean) * reach * 0.55,
    by = cy + Math.cos(lean) * reach * 0.55;
  const stem: number[] = [];
  const steps = Math.ceil(reach);
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    stem.push(
      (1 - t) ** 2 * cx + 2 * t * (1 - t) * bx + t * t * sx,
      (1 - t) ** 2 * cy + 2 * t * (1 - t) * by + t * t * sy,
      thick * (0.92 + 0.5 * t * t + 0.05 * Math.sin(t * 9 + id)),
    );
  }

  const minX = Math.min(cx - R * 1.25, sx - thick * 2),
    maxX = Math.max(cx + R * 1.25, sx + thick * 2);
  const col = Math.max(0, Math.floor(minX / SX)),
    row = Math.max(0, Math.floor((cy - R * 1.25) / SY));
  const cols = Math.min(Math.floor(w / SX), Math.ceil(maxX / SX)) - col,
    rows = Math.floor(h / SY) - row;
  const W = cols * SX,
    size = W * rows * SY;
  const seen = new Uint8Array(size);
  const light = new Float32Array(size),
    shine = new Float32Array(size),
    mark = new Float32Array(size);
  const u = new Float32Array(size),
    v = new Float32Array(size),
    depth = new Float32Array(size).fill(-Infinity);

  // Between these two the wobble decides whether a point is inside the edge.
  const [least, most] = [R * 0.91, R * 1.09];
  for (let k = 0; k < size; k++) {
    if (k % (W * 4) === 0) yield;
    const x = col * SX + (k % W) + 0.5 - cx;
    const y = row * SY + Math.floor(k / W) + 0.5 - cy;
    if (x * x + y * y > R * R * 1.5) continue;
    const inside = (z: number): number => {
      const along = x * ax + y * ay + z * az;
      const qx = x - along * ax,
        qy = y - along * ay,
        qz = z - along * az;
      const q = Math.sqrt(qx * qx + qy * qy + qz * qz);
      if (q > most) return 1;
      if (q < least && along > H) return 2;
      if (q < least && along < -0.17 * R) return 3;
      const p = q / edge(Math.atan2(qx * fx + qy * fy + qz * fz, qx * ex + qy * ey));
      if (p >= 1) return 1;
      return along > top(p) ? 2 : along < under(p) ? 3 : 0;
    };
    let z = Math.sqrt(R * R * 1.5 - x * x - y * y),
      before = 1,
      hit = false;
    const stride = z / 10;
    for (let n = 0; n < 20; n++) {
      const now = inside(z);
      if (now === 0) {
        hit = true;
        break;
      }
      before = now;
      z -= stride;
    }
    if (!hit) continue;
    let near = z + stride;
    for (let n = 0; n < 6; n++) {
      const mid = (near + z) / 2;
      const now = inside(mid);
      if (now === 0) z = mid;
      else {
        near = mid;
        before = now;
      }
    }
    const along = x * ax + y * ay + z * az;
    const qx = x - along * ax,
      qy = y - along * ay,
      qz = z - along * az;
    const q = Math.hypot(qx, qy, qz) || 1;
    const a = Math.atan2(qx * fx + qy * fy + qz * fz, qx * ex + qy * ey);
    const p = Math.min(0.9999, q / edge(a));
    const below = before === 3;
    const slope =
      before === 1
        ? 6
        : below
          ? (under(p + 0.01) - under(p - 0.01)) / 0.02 / R
          : (top(Math.min(0.9995, p + 0.004)) - top(p - 0.004)) / 0.008 / R;
    let nx = before === 1 ? qx / q : below ? -ax + (qx / q) * slope : ax - (qx / q) * slope;
    let ny = before === 1 ? qy / q : below ? -ay + (qy / q) * slope : ay - (qy / q) * slope;
    let nz = before === 1 ? qz / q : below ? -az + (qz / q) * slope : az - (qz / q) * slope;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    const lit = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
    depth[k] = z;
    if (below) {
      seen[k] = Seen.Gills;
      const line = 0.5 + 0.5 * Math.cos(a * Math.round(R * 0.62) + Math.sin(p * 5) * 0.4);
      light[k] = 0.42 + 0.35 * p;
      mark[k] = line * 0.55 * ramp(0.2, 0.5, p) + 0.12;
    } else {
      seen[k] = Seen.Cap;
      light[k] = clamp01(0.2 + 0.95 * Math.max(0, lit * 0.86 + 0.14));
      const hz = nz * 0.89 + (nx * LIGHT[0] + ny * LIGHT[1]) * 0.56;
      shine[k] = Math.max(0, hz) ** 26;
      const s = 0.45 * p + 0.55 * (Math.asin(p) / (Math.PI / 2));
      u[k] = Math.cos(a) * s;
      v[k] = Math.sin(a) * s;
    }
  }

  // Stem: nearest point of its curve, shaded as a pale cylinder with fibres along it.
  const far = new Float32Array(size).fill(Infinity);
  const side = new Float32Array(size),
    where = new Float32Array(size);
  for (let n = 0; n < steps; n++) {
    if (n % 16 === 0) yield;
    const x0 = stem[n * 3]!,
      y0 = stem[n * 3 + 1]!,
      r = stem[n * 3 + 2]!;
    const dx = stem[n * 3 + 3]! - x0,
      dy = stem[n * 3 + 4]! - y0,
      len = Math.hypot(dx, dy) || 1;
    for (let y = Math.max(row * SY, Math.floor(y0 - r)); y <= Math.min(h - 1, y0 + r); y++)
      for (
        let x = Math.max(col * SX, Math.floor(x0 - r));
        x <= Math.min((col + cols) * SX - 1, x0 + r);
        x++
      ) {
        const px = x + 0.5 - x0,
          py = y + 0.5 - y0;
        const d = Math.sqrt(px * px + py * py) / r;
        const k = (y - row * SY) * W + (x - col * SX);
        if (d < far[k]!) {
          far[k] = d;
          side[k] = (dx * py - dy * px) / len / r;
          where[k] = n;
        }
      }
  }
  yield;
  for (let k = 0; k < size; k++) {
    if (far[k]! > 1) continue;
    const n = where[k]!;
    const z = -az * n * Math.cos(nod) + Math.sqrt(1 - Math.min(1, far[k]!) ** 2) * thick;
    if (seen[k] && depth[k]! > z) continue;
    const t = Math.max(-1, Math.min(1, side[k]!));
    seen[k] = Seen.Stem;
    // `side` grows towards the left edge of a stem that runs down.
    const lit = t * 0.62 + Math.sqrt(1 - t * t) * 0.66;
    const shadow = 1 - 0.72 * Math.exp(-n / (R * 0.42)) - 0.3 * ramp(reach * 0.72, reach, n);
    light[k] = clamp01(0.3 + 0.78 * lit) * clamp01(shadow);
    const fibre = 0.5 + 0.5 * Math.cos(Math.asin(t) * thick * 1.15 + Math.sin(n * 0.09 + id) * 0.9);
    mark[k] = 0.26 * fibre ** 5 + 0.95 * ramp(1 - 1.7 / thick, 1, Math.abs(t));
  }
  const foot = ground.round * Math.abs(m.x) * tall;
  const fade = Float32Array.from({ length: size }, (_, k) =>
    ramp(foot, foot + ground.melt * tall, h - row * SY - Math.floor(k / W)),
  );

  yield;
  // Outline of the caps: samples whose neighbour is bare or another part.
  for (let k = W; k < size - W; k++) {
    if (seen[k] !== Seen.Cap && seen[k] !== Seen.Gills) continue;
    let open = 0;
    for (const n of [k - 1, k + 1, k - W, k + W]) if (seen[n] !== seen[k]) open = 1;
    if (open) mark[k] = Math.max(mark[k]!, seen[k] === Seen.Cap ? 0.8 : 0.5);
  }

  yield;
  const caps: number[] = [];
  const capped = new Uint8Array(cols * rows),
    solid = new Uint8Array(cols * rows);
  for (let c = 0; c < cols * rows; c++) {
    let cap = 0,
      any = 0;
    for (let s = 0; s < SX * SY; s++) {
      const kind =
        seen[(Math.floor(c / cols) * SY + Math.floor(s / SX)) * W + (c % cols) * SX + (s % SX)];
      if (kind === Seen.Cap) cap++;
      if (kind) any++;
    }
    if (cap) caps.push(c);
    capped[c] = cap > 3 ? 1 : 0;
    solid[c] = any > 2 ? 1 : 0;
  }
  return {
    col,
    row,
    cols,
    rows,
    seen,
    light,
    shine,
    mark,
    u,
    v,
    fade,
    capCells: Uint16Array.from(caps),
    capped,
    solid,
    crack: Math.min(0.22, 4.4 / R),
    patches: Math.round(Math.max(7, Math.min(PATCHES, R * 0.3))),
  };
}

/** The work of growing each mushroom, back to front. */
export function planCluster(cols: number, rows: number, wide: boolean): Work<Mushroom>[] {
  const shapes = wide ? WIDE : TALL;
  const [w, h] = [cols * SX, rows * SY];
  const room = w - 24;
  const tall = wide ? h : Math.min(h, room / 1.15);
  // The outermost caps, and the wind that moves them, stay inside the picture: a wide one lets
  // them stand further apart, a narrow one moves them together.
  const side = room / 2 / tall;
  const spread = Math.min(
    1.15,
    ...shapes.map(({ x, r }) => {
      const loose = side / (Math.abs(x) + r);
      return loose < 1 ? (side - r) / Math.abs(x) : loose;
    }),
  );
  const ground = wide ? FOOT : FEET;
  return shapes.map((m, k) => grow({ ...m, x: m.x * spread }, k, w, h, tall, ground));
}

/** Inks the caps of `face` with `marbles`; `whole` inks the stems and gills too. */
export function* inkMushroom(
  m: Mushroom,
  { dark, field, codes, tones }: Face,
  marbles: Marbling,
  whole: boolean,
): Work<void> {
  const W = m.cols * SX;
  const { seen, light, shine, mark, u, v } = m;
  for (let k = 0; k < field.length; k++) {
    if (k % (W * 8) === 0) yield;
    const kind = seen[k];
    if (kind === Seen.Nothing || (!whole && kind !== Seen.Cap)) continue;
    let shade: number;
    if (kind === Seen.Cap) {
      const x = u[k]! + 0.035 * Math.sin(v[k]! * 17),
        y = v[k]! + 0.035 * Math.sin(u[k]! * 15);
      let first = 9,
        second = 9,
        tone = 0;
      for (let n = 0; n < m.patches * 3; n += 3) {
        const d = (marbles[n]! - x) ** 2 + (marbles[n + 1]! - y) ** 2;
        if (d < first) {
          second = first;
          first = d;
          tone = marbles[n + 2]!;
        } else if (d < second) second = d;
      }
      const from = Math.hypot(u[k]!, v[k]!);
      // Brown skin in plates of different depth, with pale cracks between them that close
      // towards a plain margin and a thin pale edge.
      const inner = 1 - ramp(0.66, 0.9, from);
      const crack =
        (1 - ramp(m.crack * 0.3, m.crack, Math.sqrt(second) - Math.sqrt(first))) * inner;
      const plate = 0.66 - 0.42 * tone * inner - 0.06 * inner + 0.3 * ramp(0.93, 1, from);
      const skin = plate + (1 - plate) * crack;
      shade = skin * Math.min(1.06, 0.14 + 0.86 * light[k]! + 0.24 * crack) + shine[k]! * 0.34;
    } else if (kind === Seen.Gills) shade = 0.98 * light[k]!;
    else shade = 0.18 + 0.88 * light[k]!;
    const ink = dark
      ? (kind === Seen.Cap
          ? shade ** 1.15 * 1.02 + mark[k]! * 0.22
          : shade ** 1.5 * 0.66 * (1 - mark[k]! * 0.9)) + 0.05
      : (1 - shade) * (kind === Seen.Cap ? 1.22 : 1) + mark[k]! * (kind === Seen.Cap ? 0.5 : 0.75);
    field[k] = clamp01((ink - 0.06) * 1.05) * (kind === Seen.Stem ? m.fade[k]! : 1);
  }
  const count = whole ? codes.length : m.capCells.length;
  for (let k = 0; k < count; k++) {
    if (k % 256 === 0) yield;
    const c = whole ? k : m.capCells[k]!;
    const col = c % m.cols,
      row = Math.floor(c / m.cols);
    codes[c] = pickGlyph(field, W, col, row);
    const amount = cellInk(field, W, col, row);
    // Pale stems keep to the lighter tones, so the caps stand before them.
    tones[c] = !m.capped[c] ? (amount > 0.3 ? 1 : 0) : amount > 0.46 ? 3 : amount > 0.18 ? 2 : 1;
  }
}

/** The whole cluster as text, for the page as it stands without a script. */
export function clusterText(cols: number, rows: number, wide: boolean, digest: Uint8Array): string {
  const codes = new Uint8Array(cols * rows).fill(32);
  planCluster(cols, rows, wide).forEach((seed, id) => {
    const m = finish(seed);
    const face = faceOf(m, false);
    finish(inkMushroom(m, face, marbling(digest, id), true));
    for (let c = 0; c < face.codes.length; c++) {
      const at = (m.row + Math.floor(c / m.cols)) * cols + m.col + (c % m.cols);
      if (m.solid[c]) codes[at] = face.codes[c]!;
    }
  });
  return Array.from({ length: rows }, (_, row) =>
    String.fromCharCode(...codes.subarray(row * cols, (row + 1) * cols)).trimEnd(),
  ).join("\n");
}
