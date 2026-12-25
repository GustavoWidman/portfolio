/**
 * The model fleet: where its machines stand and how they are seen. On the ground `r` runs to
 * the right of the picture and `d` away from the viewer; a machine's own axes are `u` along
 * its front and `v` into it. The first machine is the canary and stands in front.
 */
export interface Machine {
  r: number;
  d: number;
  w: number;
  p: number;
  h: number;
}

const TURN = 0.6;
const TILT = 0.56;
export const VIEW = {
  ca: Math.cos(TURN),
  sa: Math.sin(TURN),
  cp: Math.cos(TILT),
  sp: Math.sin(TILT),
} as const;

/** Height of the mast the lines hang from. */
export const MAST = 2.45;
export const FIRST_VERSION = 41;

/** `[r, d, w, h]`, clockwise from the canary, with `d` from -1 (near) to 1 (far). */
const LARGE = [
  [0.1, -1, 1.08, 0.98],
  [1.95, -0.56, 0.98, 1.3],
  [2.95, 0.3, 1.1, 0.96],
  [1.4, 1, 0.98, 1.42],
  [-1.15, 0.92, 1.1, 1.04],
  [-2.85, 0.36, 0.98, 1.32],
  [-1.9, -0.5, 1.08, 0.94],
] as const;
const SMALL = [
  [0.1, -1, 1.08, 0.96],
  [1.62, -0.36, 0.98, 1.26],
  [1.42, 0.74, 1.08, 0.98],
  [-0.72, 1, 0.98, 1.34],
  [-1.8, 0.3, 1.08, 1.04],
  [-1.5, -0.52, 1, 1.12],
] as const;
const DEEP = 0.86;

export const MOST = LARGE.length;

/** The fleet in a loose ring around the mast, as deep as the box allows and wider in a flat one. */
export function fleet(width: number, height: number): Machine[] {
  const places = width < 480 ? SMALL : LARGE;
  const reach = places === SMALL ? 4.8 : 7.3;
  const across = Math.min(2, Math.max(1, (width / height) * (4.1 / reach)));
  const tall = (height / width) * reach * across;
  const deep = Math.min(3.3, Math.max(1.6, (tall - 2.05) / (2 * VIEW.sp)));
  return places.map(([r, d, w, h]) => ({ r: r * across, d: d * deep, w, h, p: DEEP }));
}

/** Scale and place of the fleet in a box, in pixels: `x = ox + r * s`, `y = oy - (y * cp + d * sp) * s`. */
export function frame(
  machines: readonly Machine[],
  width: number,
  height: number,
): { ox: number; oy: number; s: number } {
  const { ca, sa, cp, sp } = VIEW;
  let [left, right, top, bottom] = [0, 0, MAST * cp, 0];
  for (const { r, d, w, p, h } of machines) {
    const half = (w * ca + p * sa) / 2;
    const deep = ((w * sa + p * ca) / 2) * sp;
    left = Math.min(left, r - half);
    right = Math.max(right, r + half);
    top = Math.max(top, h * cp + d * sp + deep);
    bottom = Math.min(bottom, d * sp - deep - 0.55);
  }
  const s = Math.min((width - 8) / (right - left), (height - 4) / (top - bottom));
  return { s, ox: width / 2 - ((left + right) / 2) * s, oy: height / 2 + ((top + bottom) / 2) * s };
}
