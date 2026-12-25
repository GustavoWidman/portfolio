export interface Moon {
  x: number;
  y: number;
}

export interface Ring {
  moons: Moon[];
  /** Radius of a moon. */
  size: number;
  /** Middle and radii of the ring the moons hang on. */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Too flat for a ring: the moons hang in a row, the words go under it. */
  row: boolean;
}

export const NODES = 6;
/** Room under a moon for its number. */
const NAME = 22;

/** Where each node hangs in a box, in pixels. A narrow box has one moon fewer. */
export function ring(width: number, height: number): Ring {
  const count = width < 480 ? NODES - 1 : NODES;
  const row = height < 250;
  const size = row
    ? Math.min(width / (count * 2.45), (height - 76) / 2.3)
    : Math.min(width / (count === NODES ? 8.7 : 7.9), height / (count === NODES ? 7 : 7.4));
  const angles = Array.from({ length: count }, (_, i) => angleOf(i, count));
  // The ring is as large as its outermost moons allow, whichever way they point.
  const [left, right] = row
    ? [-1, 1]
    : [Math.min(...angles.map(Math.cos)), Math.max(...angles.map(Math.cos))];
  const [top, bottom] = [Math.min(...angles.map(Math.sin)), Math.max(...angles.map(Math.sin))];
  const rx = (width - 2 * size - 12) / (right - left);
  const ry = row ? 8 : (height - NAME - 2 * size - (count === NODES ? 12 : 22)) / (bottom - top);
  const cx = size + 6 - left * rx;
  const cy = row ? size + 10 : size + 4 - top * ry;
  const moons = Array.from({ length: count }, (_, i) => {
    if (row) {
      const t = (i / (count - 1)) * 2 - 1;
      return { x: cx + t * rx, y: cy + 8 * (1 - t * t) };
    }
    const angle = angles[i]!;
    return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
  });
  return { moons, size, cx, cy, rx, ry, row };
}

/** Angle of a node on the ring, clockwise from the upper left. */
export function angleOf(i: number, count: number): number {
  const loose =
    count === NODES ? [0.02, -0.05, 0.06, -0.02, 0.05, -0.05] : [0, 0.04, -0.03, 0.03, -0.04];
  return (
    -Math.PI / 2 -
    (count === NODES ? Math.PI / 5.2 : 0) +
    (i / count) * Math.PI * 2 +
    (loose[i] ?? 0)
  );
}
