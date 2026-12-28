/**
 * What the salmon makes of the end of a page (`src/scripts/river/leap.ts`). Visitors are acted
 * out in windows of many sizes: they come down slowly, at once or in steps, turn round, go back
 * and forth, and copy the address. Whatever they do, the salmon keeps its body, moves without a
 * jump where it can be seen, is at sea when they rest at the end and in its river when they do not.
 *
 *   bun scripts/check-leap.ts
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

let count = 0;
let quickest = 0;
for (const [width, screen] of [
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
] as const)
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
        if (greets && Math.abs(time - last + 3.5) < STEP / 2) fish.away?.hop(top);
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
          if (k) {
            const part = Math.hypot(x - spine[k * 2 - 2]!, y + top - spine[k * 2 - 1]!);
            assert.ok(
              part < (length / (NODES - 1)) * 1.5 && part > (length / (NODES - 1)) * 0.15,
              `${label}: the body breaks at ${time.toFixed(2)} s`,
            );
          }
          before[k * 2] = x;
          before[k * 2 + 1] = y;
        }
        assert.ok(grown >= 1 && grown < 1.3, `${label}: ${grown} times as large`);
        const seen = inside && fish.light > 0.12 && light > 0.12;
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
console.log(
  `${count} frames at the end of a page, at most ${quickest.toFixed(0)} px in one of them`,
);
