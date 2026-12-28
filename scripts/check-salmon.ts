/**
 * How the salmon follows a visitor (`src/scripts/river/swim.ts`) and what it makes of the end of
 * a page (`leap.ts`). Visitors are acted out in windows of many sizes.
 *
 * On the way down the page they swipe to and fro, read, and rush on, in browsers that tell the
 * script of the scroll in every frame or only nine times a second. The salmon lies in its river
 * all the while, does not turn round for a page that only goes a little up and down, and is
 * there when the visitor rests.
 *
 * At the end they come down slowly, at once or in steps, turn round, go back and forth, and copy
 * the address. Whatever they do, the salmon keeps its body, moves without a jump where it can be
 * seen, is at sea when they rest at the end and in its river when they do not.
 *
 *   bun scripts/check-salmon.ts
 */
import assert from "node:assert/strict";

import { NODES } from "../src/scripts/river/fish";
import { PATH_STEP } from "../src/scripts/river/format";
import { passage } from "../src/scripts/river/leap";
import { Route, Swimmer } from "../src/scripts/river/swim";
import { tide } from "../src/scripts/river/tide";

const STEP = 1 / 60;
/** Where the sea begins, below a page with one long reach. */
const FOOT = 6000;

/** A river down the left edge that opens into the sea, for a window of this size. */
function river(width: number, screen: number, tall: number) {
  const narrow = width < 900;
  const length = narrow ? 160 : 238;
  const mouth = narrow ? 520 : 640;
  const points: number[] = [];
  for (let y = 0; y < FOOT - 200; y += 1) {
    const t = Math.min(1, Math.max(0, (y - (FOOT - mouth)) / (mouth - 200)));
    const x = 30 + (width * 0.5 - 30) * t * t * (3 - 2 * t);
    const [px, py] = points.slice(-3);
    if (px === undefined || Math.hypot(x - px, y - py!) >= PATH_STEP) points.push(x, y, 60);
  }
  const [x, y] = points.slice(-3) as [number, number];
  const room = tall - (narrow ? 210 : 310) - 64;
  const r =
    room > 200
      ? Math.min(width * (narrow ? 0.37 : 0.18), room * (narrow ? 0.4 : 0.44))
      : tall * 0.3;
  const light = {
    x: narrow ? width - r * 1.32 : width - Math.max(r * 1.45, width * 0.25),
    y: room > 200 ? 64 + room * 0.48 : tall * 0.5,
    r,
  };
  const way = passage({ x, y }, light, { foot: FOOT, tall, width, screen, length });
  const route = new Route([new Float32Array(points)], {
    width,
    height: FOOT,
    screen,
    opening: 0.8,
    body: length,
    passage: way,
  });
  return { route, length, end: FOOT + tall - screen };
}

/** Where the page is, in windows from its end, second by second. */
type Visit = readonly (readonly [seconds: number, windows: number])[];
const VISITS: Record<string, Visit> = {
  slowly: [
    [0, 1.6],
    [7, 0],
    [13, 0],
  ],
  steadily: [
    [0, 1.6],
    [2.4, 0],
    [8, 0],
  ],
  quickly: [
    [0, 1.6],
    [0.8, 0],
    [6, 0],
  ],
  "at once": [
    [0, 4],
    [0.1, 0],
    [6, 0],
  ],
  "in steps": [
    [0, 1.6],
    [0.4, 1],
    [2, 1],
    [2.4, 0.5],
    [4.5, 0.5],
    [5, 0],
    [10, 0],
  ],
  "and back": [
    [0, 1.6],
    [2, 0],
    [6, 0],
    [8, 1.6],
    [12, 1.6],
  ],
  "and back slowly": [
    [0, 1.6],
    [2, 0],
    [6, 0],
    [12, 1.6],
    [16, 1.6],
  ],
  "and back at once": [
    [0, 1.6],
    [2, 0],
    [6, 0],
    [6.1, 3],
    [10, 3],
  ],
  "turning in the air": [
    [0, 1.2],
    [1.2, 0.4],
    [1.7, 0.4],
    [2.3, 1.4],
    [8, 1.4],
  ],
  "back and forth": [
    [0, 1.4],
    [1.5, 0],
    [2.6, 0.8],
    [3.6, 0],
    [4.8, 0.9],
    [6, 0],
    [12, 0],
  ],
  "at the edge": [
    [0, 1.2],
    [1, 0.62],
    [2, 0.7],
    [3, 0.6],
    [4, 0.72],
    [5, 0.58],
    [12, 0.58],
  ],
};

function where(visit: Visit, time: number): number {
  const next = visit.findIndex(([at]) => at > time);
  if (next < 0) return visit.at(-1)![1];
  const [t0, a] = visit[next - 1]!;
  const [t1, b] = visit[next]!;
  const t = (time - t0) / (t1 - t0);
  return a + (b - a) * t * t * (3 - 2 * t);
}

/** Whether no part of a body is torn off or folded into the next one. */
function whole(spine: Float32Array, length: number): boolean {
  const part = length / (NODES - 1);
  for (let k = 2; k < NODES * 2; k += 2) {
    const is = Math.hypot(spine[k]! - spine[k - 2]!, spine[k + 1]! - spine[k - 1]!);
    if (is > part * 1.5 || is < part * 0.15) return false;
  }
  return true;
}

/** A river that comes in on the right, runs thin down the left edge, and crosses twice more. */
function winding(width: number, screen: number) {
  const narrow = width < 900;
  const length = narrow ? 160 : 238;
  const height = screen * 9;
  const wide = narrow ? 105 : 170;
  /** Down the page in windows, across it in widths, and half the width of the stream there. */
  const bends = [
    [0.3, 1.1, wide],
    [0.95, 0.04, wide * 0.5],
    [1.25, 0.03, 15],
    [3.4, 0.03, 15],
    [4, 0.95, wide],
    [4.5, 0.97, 18],
    [6.2, 0.97, 18],
    [6.8, 0.1, wide],
    [7.2, 0.04, 30],
    [9, 0.04, 30],
  ] as const;
  const points: number[] = [];
  let next = 1;
  for (let y = bends[0][0] * screen; y < height; y += 0.25) {
    while (next < bends.length - 1 && y > bends[next]![0] * screen) next++;
    const [y0, x0, w0] = bends[next - 1]!;
    const [y1, x1, w1] = bends[next]!;
    const t = (y / screen - y0) / (y1 - y0);
    const x = width * (x0 + (x1 - x0) * t * t * (3 - 2 * t));
    const [px, py] = points.slice(-3);
    if (px === undefined || Math.hypot(x - px, y - py!) >= PATH_STEP)
      points.push(x, y, w0 + (w1 - w0) * t);
  }
  const line = new Float32Array(points);
  const route = new Route([line], { width, height, screen, opening: 0.8, body: length });
  return { route, line, length };
}

/** The place on a line nearest to a point, and how far beyond the bank that point is. */
function nearest(line: Float32Array, x: number, y: number): [at: number, out: number] {
  let from = 0;
  let to = line.length / 3 - 1;
  while (from < to) {
    const middle = (from + to) >> 1;
    if (line[middle * 3 + 1]! < y) from = middle + 1;
    else to = middle;
  }
  let at = from;
  let best = Infinity;
  for (let i = Math.max(0, from - 90); i < Math.min(line.length / 3, from + 90); i++) {
    const off = Math.hypot(line[i * 3]! - x, line[i * 3 + 1]! - y);
    if (off < best) [best, at] = [off, i];
  }
  return [at, best - line[at * 3 + 2]!];
}

/** Swipes: where on the page they begin and how far they go, in windows, how often, and how often the salmon may turn. */
const SWIPES = {
  "a little to and fro": { from: 0, far: 0.25, seconds: 0.5, times: 8, turns: 0 },
  "a little to and fro further down": { from: 2, far: 0.25, seconds: 0.5, times: 8, turns: 0 },
  "to and fro": { from: 0.1, far: 1.2, seconds: 0.9, times: 8, turns: 4 },
  "to and fro along a thin stream": { from: 1.6, far: 1, seconds: 0.8, times: 8, turns: 3 },
  "in a hurry": { from: 0, far: 7, seconds: 1.5, times: 3, turns: 1 },
  "slowly down": { from: 0, far: 7, seconds: 14, times: 1, turns: 0 },
  "slowly up": { from: 7, far: -7, seconds: 14, times: 1, turns: 1 },
};

let followed = 0;
let widest = -Infinity;
for (const [width, screen] of [
  [320, 488],
  [402, 714],
  [768, 1024],
  [1440, 900],
  [2560, 1440],
] as const)
  for (const [name, { from, far, seconds, times, turns }] of Object.entries(SWIPES))
    for (const late of [1, 7]) {
      const label = `${name}, ${width}x${screen}${late > 1 ? ", told late" : ""}`;
      Object.assign(globalThis, { innerWidth: width, innerHeight: screen });
      const { route, line, length } = winding(width, screen);
      const fish = new Swimmer(length);
      const at = (time: number): number => {
        const k = Math.min(times - 1e-9, time / seconds);
        const there = (k % 1) ** 2 * (3 - 2 * (k % 1));
        return screen * (from + far * (k & 1 ? 1 - there : there));
      };
      fish.place(route, at(0));
      let told = at(0);
      let looks = 1;
      let turned = 0;
      for (let i = 0; i < Math.round((seconds * times + 3) / STEP); i++) {
        const time = i * STEP;
        const top = at(time);
        if (i % late === 0) told = top;
        fish.swim(route, { time, step: STEP, top: told });
        const { spine } = fish;
        let inside = 0;
        let out = -Infinity;
        for (let k = 0; k < NODES * 2; k += 2) {
          const [x, y] = [spine[k]!, spine[k + 1]!];
          if (x > 0 && x < width && y > top && y < top + screen) inside++;
          out = Math.max(out, nearest(line, x, y)[1]);
        }
        const nose = nearest(line, spine[0]!, spine[1]!)[0];
        const tail = nearest(line, spine.at(-2)!, spine.at(-1)!)[0];
        const looked = looks;
        if (Math.abs(nose - tail) * PATH_STEP > length * 0.4) looks = Math.sign(nose - tail);
        followed++;
        if (inside && looks !== looked) turned++;
        if (inside && fish.light > 0.12) {
          widest = Math.max(widest, out);
          assert.ok(whole(spine, length), `${label}: breaks at ${time.toFixed(2)} s`);
          assert.ok(
            out < length * 0.12,
            `${label}: ${out.toFixed(0)} px out of the river at ${time.toFixed(2)} s`,
          );
        }
        if (time > seconds * times + 2.8)
          assert.ok(inside > NODES * 0.8 && fish.light === 1, `${label}: is not there at the end`);
      }
      assert.ok(turned <= turns, `${label}: turns round ${turned} times`);
    }

let count = 0;
let quickest = 0;
const WINDOWS = [
  [320, 568],
  [375, 553],
  [393, 690],
  [402, 714],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1180, 820],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [844, 390],
] as const;
for (const [width, screen] of WINDOWS)
  for (const [name, visit] of Object.entries(VISITS))
    for (const greets of [false, true]) {
      const label = `${name}, ${width}x${screen}${greets ? ", copying the address" : ""}`;
      Object.assign(globalThis, { innerWidth: width, innerHeight: screen });
      const { route, length, end } = river(width, screen, Math.max(screen, 420));
      let out = 0;
      let back = 0;
      tide.sea = { ready: () => true, splash: (which) => (which === "out" ? out++ : back++) };
      const fish = new Swimmer(length);
      const at = (time: number): number => end - screen * where(visit, time);
      fish.place(route, at(0));
      for (let i = 0; i < 120; i++) fish.swim(route, { time: i * STEP, step: STEP, top: at(0) });

      const before = new Float32Array(NODES * 2);
      const last = visit.at(-1)![0];
      let light = 1;
      let hidden = true;
      for (let time = 0; time < last; time += STEP) {
        const top = at(time);
        const moved = top - at(Math.max(0, time - STEP));
        if (greets && Math.abs(time - last + 3.5) < STEP / 2) fish.hop();
        fish.swim(route, { time, step: STEP, top });
        const { spine } = fish;
        const grown = fish.away?.grown ?? 1;
        assert.ok(spine.every(Number.isFinite), `${label}: no place at ${time.toFixed(2)} s`);
        let inside = false;
        let far = 0;
        for (let k = 0; k < NODES; k++) {
          const [x, y] = [spine[k * 2]!, spine[k * 2 + 1]! - top];
          if (x > 0 && x < width && y > 0 && y < screen) inside = true;
          far = Math.max(far, Math.hypot(x - before[k * 2]!, y - before[k * 2 + 1]!));
          before[k * 2] = x;
          before[k * 2 + 1] = y;
        }
        assert.ok(grown >= 1 && grown < 1.3, `${label}: ${grown} times as large`);
        const seen = inside && fish.light > 0.12 && light > 0.12;
        assert.ok(!seen || whole(spine, length), `${label}: breaks at ${time.toFixed(2)} s`);
        // Beside what the page does itself, no part of it goes further in a frame than this.
        if (seen && !hidden && time > 0) {
          const own = far - Math.abs(moved);
          quickest = Math.max(quickest, own);
          assert.ok(
            own < length * 0.32,
            `${label}: jumps ${own.toFixed(0)} px at ${time.toFixed(2)} s`,
          );
        }
        hidden = !inside;
        light = fish.light;
        count++;
      }
      const rests = visit.at(-1)![1];
      if (rests === 0) {
        assert.equal(
          fish.away?.phase,
          "sea",
          `${label}: ends ${fish.away?.phase ?? "in the river"}`,
        );
        assert.ok(back > 0 && fish.light > 0.9, `${label}: is not to be seen at the end`);
      } else if (rests > 1) assert.equal(fish.away, undefined, `${label}: does not come back`);
      assert.ok(out < 9, `${label}: leaps ${out} times`);
    }
// The page jumps to its top while the salmon is in the air: it does not fall down the whole page.
for (const [width, screen] of WINDOWS)
  for (const aloft of [2, 6, 12, 24]) {
    const label = `to the top after ${aloft} frames in the air, ${width}x${screen}`;
    Object.assign(globalThis, { innerWidth: width, innerHeight: screen });
    const { route, length, end } = river(width, screen, Math.max(screen, 420));
    const fish = new Swimmer(length);
    let top = end - screen * 1.6;
    fish.place(route, top);
    for (let i = 0, flown = 0, before = Infinity; i < 400; i++) {
      top = flown > aloft ? 0 : Math.min(end, top + screen / 40);
      fish.swim(route, { time: i * STEP, step: STEP, top });
      if (fish.away?.aloft) flown++;
      const y = fish.spine[1]!;
      const seen = top === 0 && y > 0 && y < screen && fish.light > 0.12;
      assert.ok(
        !seen || y - before < length * 0.32,
        `${label}: falls ${(y - before).toFixed(0)} px`,
      );
      before = seen ? y : Infinity;
      if (i === 399) assert.ok(seen && !fish.away, `${label}: is not back in its river`);
    }
  }

console.log(
  `${followed} frames on the way down a page, never further than ${widest.toFixed(0)} px over the bank`,
);
console.log(
  `${count} frames at the end of a page, at most ${quickest.toFixed(0)} px in one of them`,
);
