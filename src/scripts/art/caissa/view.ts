/** The camera over the corner of the board: x along the files, z up the ranks, y up. */
export type Vec = [number, number, number];

const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export interface View {
  eye: Vec;
  right: Vec;
  up: Vec;
  ahead: Vec;
  /** Focal length and centre, in CSS pixels from the top left. */
  focal: number;
  x: number;
  y: number;
}

/** Looks down on the corner from `pitch` and `yaw`, as large as the slot allows. */
export function look(width: number, height: number, yaw: number, pitch: number): View {
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
  const ahead: Vec = [sy * cp, -sp, cy * cp];
  const far = 15;
  const view: View = {
    ahead,
    right: [cy, 0, -sy],
    up: [sy * sp, cp, cy * sp],
    eye: [2.5 - ahead[0] * far, -ahead[1] * far, 2.5 - ahead[2] * far],
    focal: 1,
    x: 0,
    y: 0,
  };
  // The five squares each way, the room of the tallest piece on the last rank, the board's edge.
  const corners: Vec[] = [
    [0.02, 0, 0],
    [5, -0.2, 0],
    [5, -0.2, 5],
    [0.1, 1.5, 4.5],
    [4.5, 1.62, 4.5],
    [4.8, 0.9, 0.5],
  ];
  const at = corners.map((corner) => project(view, corner));
  const xs = at.map((p) => p[0]);
  const ys = at.map((p) => p[1]);
  const [left, right, top, bottom] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  view.focal = Math.min((width - 4) / (right - left), (height - 4) / (bottom - top));
  // Against the right side of the slot: the board goes on to the left and fades there.
  view.x = width - 3 - right * view.focal;
  view.y = (height - (bottom + top) * view.focal) / 2;
  return view;
}

export function project(view: View, p: Vec): [x: number, y: number] {
  const v: Vec = [p[0] - view.eye[0], p[1] - view.eye[1], p[2] - view.eye[2]];
  const depth = dot(v, view.ahead);
  return [
    view.x + (dot(v, view.right) / depth) * view.focal,
    view.y - (dot(v, view.up) / depth) * view.focal,
  ];
}

/** Where the board is, at height `y`, under a point of the slot. */
export function ground(view: View, px: number, py: number, y = 0): [x: number, z: number] {
  const sx = (px - view.x) / view.focal;
  const sy = (view.y - py) / view.focal;
  const ray = (i: 0 | 1 | 2): number => view.ahead[i] + view.right[i] * sx + view.up[i] * sy;
  const t = (y - view.eye[1]) / ray(1);
  return [view.eye[0] + ray(0) * t, view.eye[2] + ray(2) * t];
}
