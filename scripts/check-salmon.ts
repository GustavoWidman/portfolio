/**
 * How the salmon follows a visitor (`src/scripts/river/swim.ts`) and what it does at the end of a
 * page (`voyage.ts`). Visitors are acted out in windows of many sizes.
 *
 * On the way down the page they swipe to and fro, read, and rush on, in browsers that tell the
 * script of the scroll in every frame or only nine times a second. The salmon swims the way they
 * go: soon after they have turned round so has it, and it comes in from behind and leaves ahead.
 * It lies in its river all the while, but for the moment it takes to turn round in a brook. It
 * swims nose first, turns round no more than once a swipe, in sight, and not for a page that only
 * trembles, does not linger where the side of the window cuts it, is never there or gone from one
 * frame to the next, and is there when the visitor rests. Where the window has no place for it, it
 * does not wait to be carried off by the page: it swims out, and stays away.
 *
 * They also follow links to places far away. The salmon is in its place there when the page comes
 * to rest, looks the way they came, and stays.
 *
 * At the end they come down slowly, at once or in steps, turn round, go back and forth, and copy
 * the address. The salmon does not turn round before they do. Whatever they do, it keeps its
 * body, moves without a jump where it can be seen, is at sea when they rest at the end, clear of
 * the light, and in its river when they do not. It goes under once by itself and once more for
 * the address, also in a browser that folds its bars on the way, whose page ends sooner.
 *
 * The two canvases of the water (`sheets.ts`) are moved long before the window reaches them.
 *
 *   bun scripts/check-salmon.ts
 */
import assert from "node:assert/strict";

import { NODES } from "../src/scripts/river/fish";
import { PATH_STEP } from "../src/scripts/river/format";
import { Route, Swimmer } from "../src/scripts/river/swim";
import { tide } from "../src/scripts/river/tide";
import { Turns } from "../src/scripts/river/turns";
import { passage } from "../src/scripts/river/voyage";
import { layLight } from "../src/scripts/sea/light";

const STEP = 1 / 60;
/** Where the sea begins, below a page with one long reach. */
const FOOT = 6000;

/**
 * A river down the left edge that opens into the sea, for a window of this size, which is as high
 * as `tallest` once the browser has folded its bars.
 */
function river(width: number, screen: number, tall: number, tallest = screen) {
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
  const light = layLight({
    width,
    top: tall - screen + 60,
    text: tall - (narrow ? 190 : 276),
    bottom: tall,
  });
  const line = new Float32Array(points);
  const way = passage(line, light, { foot: FOOT, tall, width, screen, length });
  const route = new Route([line], {
    width,
    height: FOOT,
    screen,
    tallest,
    opening: 0.8,
    body: length,
    passage: way,
  });
  const whole = new Float32Array([...line, ...way.lane]);
  return { route, length, lit: light, end: FOOT + tall - tallest, whole };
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
  "turning on the way out": [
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
    if (is > part * 1.5 || is < part * 0.12) return false;
  }
  return true;
}

/** Down the page in windows, across it in widths, and half the width of the stream there, 1 where it is wide. */
type Bends = readonly (readonly [down: number, across: number, half: number])[];
const RIVERS: Record<string, Bends> = {
  /** It comes in on the right, runs thin down the left edge, and crosses twice more. */
  "along the edges": [
    [0.3, 1.1, 1],
    [0.95, 0.04, 0.5],
    [1.25, 0.03, 0.14],
    [3.4, 0.03, 0.14],
    [4, 0.95, 1],
    [4.5, 0.97, 0.17],
    [6.2, 0.97, 0.17],
    [6.8, 0.1, 1],
    [7.2, 0.04, 0.28],
    [9, 0.04, 0.28],
  ],
  /** It crosses the window four times and is out of sight in between. */
  "in and out": [
    [0.3, 1.2, 1],
    [1, -0.2, 1],
    [1.3, -0.25, 0.5],
    [2.2, -0.25, 0.5],
    [2.8, 1.2, 1],
    [3.1, 1.25, 0.5],
    [4.6, 1.25, 0.5],
    [5.3, -0.2, 1],
    [5.5, -0.25, 0.5],
    [6.8, -0.25, 0.5],
    [7.4, 1.2, 1],
    [9, 1.3, 1],
  ],
};

/** A river with these bends, for a window of this size. */
function winding(bends: Bends, width: number, screen: number) {
  const narrow = width < 900;
  const length = narrow ? 160 : 238;
  const height = screen * 9;
  const wide = narrow ? 105 : 170;
  const points: number[] = [];
  let next = 1;
  for (let y = bends[0]![0] * screen; y < height; y += 0.25) {
    while (next < bends.length - 1 && y > bends[next]![0] * screen) next++;
    const [y0, x0, w0] = bends[next - 1]!;
    const [y1, x1, w1] = bends[next]!;
    const t = (y / screen - y0) / (y1 - y0);
    const x = width * (x0 + (x1 - x0) * t * t * (3 - 2 * t));
    const [px, py] = points.slice(-3);
    if (px === undefined || Math.hypot(x - px, y - py!) >= PATH_STEP)
      points.push(x, y, (w0 + (w1 - w0) * t) * wide);
  }
  const line = new Float32Array(points);
  const route = new Route([line], { width, height, screen, opening: 0.8, body: length });
  return { route, line, length };
}

/** How much of the salmon is above the water. */
function afloat({ light, above }: Swimmer): number {
  return above ? light * Math.max(0, Math.min(1, above[1]) - Math.max(0, above[0])) : light;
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

/** Swipes: where on the page they begin and how far they go, in windows, and how often. */
interface Swipe {
  from: number;
  far: number;
  seconds: number;
  times: number;
  /** The page is thrown and runs out, instead of being taken along by a finger. */
  thrown?: boolean;
}
const SWIPES: Record<string, Swipe> = {
  "a tremble": { from: 0, far: 0.06, seconds: 0.4, times: 8 },
  "a tremble further down": { from: 2, far: 0.06, seconds: 0.4, times: 8 },
  "a little to and fro": { from: 0, far: 0.25, seconds: 0.5, times: 8 },
  "a little to and fro further down": { from: 2, far: 0.25, seconds: 0.5, times: 8 },
  "to and fro": { from: 0.1, far: 1.2, seconds: 0.9, times: 8 },
  "to and fro along a thin stream": { from: 1.6, far: 1, seconds: 0.8, times: 8 },
  "in a hurry": { from: 0, far: 7, seconds: 1.5, times: 3 },
  "slowly down": { from: 0, far: 7, seconds: 14, times: 1 },
  "slowly up": { from: 7, far: -7, seconds: 14, times: 1 },
};
// and one down and one up to anywhere on the page
for (let to = 0.6; to < 7.4; to += 0.23)
  for (const far of [0.9, -0.9])
    if (to - far > 0 && to - far < 7.9)
      SWIPES[`${far > 0 ? "down" : "up"} to ${to.toFixed(2)}`] = {
        from: to - far,
        far,
        seconds: 0.8,
        times: 1,
        thrown: true,
      };

/**
 * Turning round it reaches this far over the bank at most, in body lengths, and is out of the river
 * for no longer than so many seconds: it folds, and does not swing round.
 */
const OVER = 0.4;
const TURNS = 0.4;

/** Tail first it goes no further than this at a time, in body lengths, and only if it is faster than the water. */
const BACK = 0.3;
const DRIFTS = 0.4;
/** Faster than it can swim, in body lengths per second: it has come up in another place. */
const SPEEDS = 14;

/** The share of it that is in the window at most when it is drawn for the first time. */
const ALREADY = 0.25;

/** Seconds the side of the window may cut the salmon at a time: as long as it takes to swim in or out. */
const CUT = 0.75;

/** Where it has no place it may stand still for so many seconds, slower than this in body lengths per second. */
const STILL = 0.5;
const STANDS = 0.5;

/** Once they have gone this far one way, in windows, it looks that way within so many seconds. */
const TURNED = 0.1;
const HEEDS = 0.6;

/** The windows they swipe in. */
const PAGES = [
  [320, 488],
  [402, 714],
  [768, 1024],
  [1440, 900],
  [2560, 1440],
] as const;

let followed = 0;
let widest = -Infinity;
let longest = 0;
let backed = 0;
let stood = 0;
let heeded = 0;
for (const [river, bends] of Object.entries(RIVERS))
  for (const [
    [width, screen],
    [name, { from, far, seconds, times, thrown }],
    late,
  ] of PAGES.flatMap((page) =>
    Object.entries(SWIPES).flatMap((swipe) => [1, 7].map((n) => [page, swipe, n] as const)),
  )) {
    const label = `${river}, ${name}, ${width}x${screen}${late > 1 ? ", told late" : ""}`;
    Object.assign(globalThis, { innerWidth: width, innerHeight: screen });
    const { route, line, length } = winding(bends, width, screen);
    const fish = new Swimmer(length);
    const at = (time: number): number => {
      const k = Math.min(times - 1e-9, time / seconds);
      const t = k % 1;
      const there = thrown ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t);
      return screen * (from + far * (k & 1 ? 1 - there : there));
    };
    fish.place(route, at(0));
    let told = at(0);
    let looks = 1;
    let turned = 0;
    let came = false;
    let cut = 0;
    let back = 0;
    let over = 0;
    let under = 0;
    let still = 0;
    let lit = 1;
    let way = 1;
    let turns = at(0);
    let against = 0;
    let halved = false;
    const was = [0, 0];
    for (let i = 0; i < Math.round((seconds * times + 3) / STEP); i++) {
      const time = i * STEP;
      const top = at(time);
      if (i % late === 0) told = top;
      fish.swim(route, { time, step: STEP, top: told });
      const { spine } = fish;
      let inside = 0;
      let beside = 0;
      let out = -Infinity;
      for (let k = 0; k < NODES * 2; k += 2) {
        const [x, y] = [spine[k]!, spine[k + 1]!];
        if (y > top && y < top + screen) {
          if (x > 0 && x < width) inside++;
          else if (x < -10 || x > width + 10) beside++;
        }
        out = Math.max(out, nearest(line, x, y)[1]);
      }
      const nose = nearest(line, spine[0]!, spine[1]!)[0];
      const tail = nearest(line, spine.at(-2)!, spine.at(-1)!)[0];
      const looked = looks;
      if (Math.abs(nose - tail) * PATH_STEP > length * 0.4) looks = Math.sign(nose - tail);
      const light = afloat(fish);
      if (inside === 0 || light < 0.12) looks = 0; // whichever way it comes back is no turn
      followed++;
      const seen = inside > 0 && light > 0.12;
      // It swims in or comes up. It is never there, or gone, from one frame to the next.
      const sudden = i > 0 && Math.abs(light - lit) > 0.5;
      assert.ok(
        !sudden || inside <= NODES * ALREADY,
        `${label}: is suddenly ${lit < 0.5 ? "there" : "gone"} at ${time.toFixed(2)} s`,
      );
      const sinks = i > 0 && inside > NODES * 0.8 && lit > 0.5 && light <= 0.5;
      if (sinks && route.rests(top)) under++;
      lit = light;
      if (looks * looked < 0) {
        turned++;
        const again: boolean = came && times === 1 && route.rests(top);
        assert.ok(!again, `${label}: comes in and turns round at ${time.toFixed(2)} s`);
      }
      // The way they go, and how long it has been looking the other way in sight. One that the side
      // of the window cuts as the page stops may turn back into the window, and stay so.
      if ((top - turns) * way > 0) turns = top;
      else if (Math.abs(top - turns) > screen * TURNED) [way, turns] = [-way, top];
      const beyond = spine[0]! < 0 || spine[0]! > width;
      halved ||= time > seconds * times && looks === way && beyond;
      against = seen && !halved && looks === -way && route.rests(top) ? against + STEP : 0;
      heeded = Math.max(heeded, against);
      assert.ok(against < HEEDS, `${label}: swims the other way at ${time.toFixed(2)} s`);
      if (looks === 0) came = false;
      else if (looked === 0 && i > 0) came = true;
      // How fast its middle goes the way its nose points, in body lengths per second.
      const middle = (NODES >> 1) * 2;
      const [x, y] = [spine[middle]!, spine[middle + 1]!];
      const [ax, ay] = [spine[0]! - spine.at(-2)!, spine[1]! - spine.at(-1)!];
      const ahead =
        ((x - was[0]!) * ax + (y - was[1]!) * ay) / (Math.hypot(ax, ay) || 1) / STEP / length;
      const speed = Math.hypot(x - was[0]!, y - was[1]!) / STEP / length;
      [was[0], was[1]] = [x, y];
      still = seen && !route.rests(top) && speed < STANDS ? still + STEP : 0;
      stood = Math.max(stood, still);
      assert.ok(still < STILL, `${label}: stands where it has no place at ${time.toFixed(2)} s`);
      back = seen && i > 0 && ahead < -DRIFTS && ahead > -SPEEDS ? back - ahead * STEP : 0;
      backed = Math.max(backed, back);
      assert.ok(back < BACK, `${label}: swims tail first at ${time.toFixed(2)} s`);
      cut = seen && beside > 1 ? cut + STEP : 0;
      longest = Math.max(longest, cut);
      assert.ok(cut < CUT, `${label}: hangs at the side of the window at ${time.toFixed(2)} s`);
      if (seen) {
        widest = Math.max(widest, out);
        assert.ok(whole(spine, length), `${label}: breaks at ${time.toFixed(2)} s`);
        over = out > length * 0.12 ? over + STEP : 0;
        assert.ok(
          out < length * OVER && over < TURNS,
          `${label}: ${out.toFixed(0)} px out of the river at ${time.toFixed(2)} s`,
        );
      }
      if (time < seconds * times + 2.8) continue;
      if (route.rests(top))
        assert.ok(inside > NODES * 0.8 && light === 1, `${label}: is not there at the end`);
      else assert.ok(!seen, `${label}: is still there at the end`);
    }
    assert.equal(under, 0, `${label}: goes under in the middle of its river`);
    assert.ok(
      turned <= (far < 0.1 && far > 0 ? 0 : times),
      `${label}: turns round ${turned} times`,
    );
  }

/** Seconds and windows that the page glides at the end of a trip (`travel/index.ts`). */
const GLIDES = 0.62;
const COMES = 0.55;
let trips = 0;
for (const [river, bends] of Object.entries(RIVERS))
  for (const [width, screen] of PAGES)
    for (let place = 0; place < 7.9; place += 0.13)
      for (const [way, late] of [1, -1].flatMap((way) => [1, 7].map((n) => [way, n] as const))) {
        const from = place - way * COMES;
        if (from < 0 || from > 7.9) continue;
        const label = `${river}, a trip ${way > 0 ? "down" : "up"} to ${place.toFixed(2)}, ${width}x${screen}${late > 1 ? ", told late" : ""}`;
        Object.assign(globalThis, { innerWidth: width, innerHeight: screen });
        const { route, line, length } = winding(bends, width, screen);
        const at = (time: number): number =>
          screen * (place - way * COMES * (1 - Math.min(1, time / GLIDES)) ** 3.2);
        const fish = new Swimmer(length);
        const to = place * screen;
        fish.place(route, at(0), to);
        const rests = route.rests(to);
        let told = at(0);
        for (let i = 0; i < 3 / STEP; i++) {
          const time = i * STEP;
          const top = at(time);
          if (i % late === 0) told = top;
          fish.swim(route, { time, step: STEP, top: told });
          const { spine } = fish;
          let inside = 0;
          for (let k = 0; k < NODES * 2; k += 2) {
            const [x, y] = [spine[k]!, spine[k + 1]!];
            if (x > 0 && x < width && y > top && y < top + screen) inside++;
          }
          const light = afloat(fish);
          if (rests && time > GLIDES)
            assert.ok(
              inside > NODES * 0.8 && light === 1,
              `${label}: is not there at ${time.toFixed(2)} s`,
            );
          else if (!rests && time > 2.8)
            assert.ok(inside === 0 || light < 0.12, `${label}: is still there at the end`);
          const ahead = nearest(line, spine[0]!, spine[1]!)[0];
          const behind = nearest(line, spine.at(-2)!, spine.at(-1)!)[0];
          if (rests && inside > 0 && light > 0.12)
            assert.ok((ahead - behind) * way > 0, `${label}: turns round at ${time.toFixed(2)} s`);
        }
        if (rests) trips++;
      }

/** What the sea hears when it goes under and comes up again. */
const DIP = "in out ";

let count = 0;
let quickest = 0;
let clear = Infinity;
const WINDOWS = [
  [320, 420],
  [320, 488],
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
/** What the bars of a phone's browser take of the window until it folds them. */
const BARS = 90;
for (const [width, low, bars] of WINDOWS.flatMap(([width, screen]) =>
  (width < 500 ? [0, BARS] : [0]).map((bars) => [width, screen, bars] as const),
))
  for (const [name, visit] of Object.entries(VISITS))
    for (const greets of [false, true]) {
      const screen = low + bars;
      const label = `${name}, ${width}x${low}${bars ? ", folding its bars" : ""}${greets ? ", copying the address" : ""}`;
      Object.assign(globalThis, { innerWidth: width, innerHeight: screen });
      // half of the time the height without the bars is not known before they are folded
      const known = greets ? screen : low;
      const { route, length, lit } = river(width, low, Math.max(low, 420), known);
      const end = FOOT + Math.max(low, 420) - screen;
      if (!greets) route.fold(screen);
      let went = "";
      tide.sea = { ready: () => true, splash: (which) => (went += `${which} `) };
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
        if (greets && Math.abs(time - last + 2.2) < STEP / 2) fish.dip();
        fish.swim(route, { time, step: STEP, top });
        const { spine } = fish;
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
        // Once it is on its round no part of it is on the light.
        if (!greets && time > last - 1 && fish.away?.phase === "round")
          for (let k = 0; k < NODES; k++) {
            const off = Math.hypot(spine[k * 2]! - lit.x, spine[k * 2 + 1]! - FOOT - lit.y);
            clear = Math.min(clear, off - lit.r);
            assert.ok(off > lit.r + 8, `${label}: lies on the light at ${time.toFixed(2)} s`);
          }
      }
      const rests = visit.at(-1)![1];
      if (rests === 0) {
        assert.equal(
          fish.away?.phase,
          "round",
          `${label}: ends ${fish.away?.phase ?? "in the river"}`,
        );
        assert.ok(fish.light > 0.9, `${label}: is not to be seen at the end`);
      } else if (rests > 1) assert.equal(fish.away, undefined, `${label}: does not come back`);
      const dips = went.length / DIP.length;
      assert.equal(went, DIP.repeat(dips), `${label}: goes under "${went}"`);
      if (rests !== 0) continue;
      const arrivals = visit.filter(([, windows]) => windows === 0).length - 1;
      assert.ok(
        dips > Number(greets) && dips <= arrivals + Number(greets),
        `${label}: goes under ${dips} times`,
      );
    }
// Straight down to the end, at any pace: it does not look back up the river on its way.
for (const [width, screen] of WINDOWS)
  for (let seconds = 0.5; seconds < 4; seconds *= 1.13)
    for (const late of [1, 7]) {
      const label = `down in ${seconds.toFixed(2)} s, ${width}x${screen}${late > 1 ? ", told late" : ""}`;
      Object.assign(globalThis, { innerWidth: width, innerHeight: screen });
      const { route, length, end, whole: line } = river(width, screen, Math.max(screen, 420));
      const fish = new Swimmer(length);
      let top = end - screen * 1.5;
      fish.place(route, top);
      for (let i = 0; i < (seconds + 1.5) / STEP && !fish.away; i++) {
        const t = Math.min(1, (i * STEP) / seconds);
        if (i % late === 0) top = end - screen * 1.5 * (1 - t * t * (3 - 2 * t));
        fish.swim(route, { time: i * STEP, step: STEP, top });
        const { spine } = fish;
        const [nose, tail] = [0, NODES * 2 - 2].map((k) => {
          let [at, best] = [0, Infinity];
          for (let p = 0; p < line.length; p += 3) {
            const off = Math.hypot(line[p]! - spine[k]!, line[p + 1]! - spine[k + 1]!);
            if (off < best) [at, best] = [p, off];
          }
          return at;
        });
        assert.ok(nose! > tail!, `${label}: turns back at ${(i * STEP).toFixed(2)} s`);
      }
      assert.equal(fish.away?.phase, "round", `${label}: does not get to its round`);
    }

// The page jumps to its top while the salmon is on its way out: it does not come down the whole page.
for (const [width, screen] of WINDOWS)
  for (const windows of [0.6, 0.4, 0.2, 0]) {
    const label = `to the top from ${windows} windows before the end, ${width}x${screen}`;
    Object.assign(globalThis, { innerWidth: width, innerHeight: screen });
    const { route, length, end } = river(width, screen, Math.max(screen, 420));
    const fish = new Swimmer(length);
    let top = end - screen * 1.6;
    fish.place(route, top);
    for (let i = 0, before = Infinity; i < 400; i++) {
      if (top > 0) top = top >= end - screen * windows ? 0 : Math.min(end, top + screen / 40);
      fish.swim(route, { time: i * STEP, step: STEP, top });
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

/** Seconds until Safari shows what was drawn on a canvas that was moved. */
const LATE = 0.2;
let stale = 0;
let shown = 0;
let seed = 7;
const chance = (): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (const [screen, tall] of [
  [714, 1370],
  [793, 1370],
  [900, 1332],
] as const)
  for (const late of [1, 7]) {
    const turns = new Turns(tall);
    const since = [9, 9];
    let [top, told, before, pace, speed, next] = [0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 18000; k++) {
      if (k >= next) {
        speed = chance() < 0.3 ? 0 : (chance() * 2 - 1) * 3000;
        next = k + 20 + chance() * 90;
      }
      speed *= Math.exp(-2 * STEP);
      top = Math.min(14000, Math.max(0, top + speed * STEP));
      if (k % late === 0) told = top;
      pace += ((told - before) / STEP - pace) * (1 - Math.exp(-7 * STEP));
      before = told;
      const [a, b] = turns.tops;
      turns.follow(told, screen, pace);
      let covered = 0;
      turns.tops.forEach((lies, i) => {
        since[i] = lies === [a, b][i] ? since[i]! + STEP : 0;
        const part = Math.min(top + screen, lies + tall) - Math.max(top, lies);
        if (part <= 0) return;
        covered += part;
        shown++;
        if (since[i]! < LATE) stale++;
      });
      const gap = covered < screen - 1;
      assert.ok(!gap || late > 1, `the river ends in a window of ${screen} px at ${top} px`);
      if (gap) stale++;
    }
  }
assert.ok(stale < shown * 0.005, `a canvas moves in sight in ${stale} of ${shown} frames`);

console.log(
  `${followed} frames on the way down a page, never further than ${widest.toFixed(0)} px over the bank, cut by a side for ${longest.toFixed(2)} s, tail first for ${backed.toFixed(2)} of its length, still without a place for ${stood.toFixed(2)} s, looking the other way for ${heeded.toFixed(2)} s`,
);
console.log(`${trips} trips, and it lies in its place at the end of each`);
console.log(
  `${count} frames at the end of a page, at most ${quickest.toFixed(0)} px in one of them, never nearer to the light than ${clear.toFixed(0)} px`,
);
console.log(`${shown} frames of the water, ${stale} of them on a canvas that was just moved`);
