/**
 * What the stage makes of a scroll that is reported late (`src/scripts/stage/glide.ts`). Swipes
 * are acted out as iOS carries them out: the page follows the finger, then nears the next stop,
 * or runs on where there is none. The place is told in every frame, or in every seventh as while
 * Safari folds its bar, up to two frames late. Whatever the swipe, the place worked out is a
 * number, stays near the page, does not turn round on the way and ends where the page ends.
 *
 *   bun scripts/check-glide.ts
 */
import assert from "node:assert/strict";

import { Glide } from "../src/scripts/stage/glide";

const FRAME = 1000 / 60;
const STEP = 678;
const PROJECTS = 9;
/** As on the stage: outside the first and the last stop the page may rest anywhere. */
const stops = (told: number): number => (told > 4 - STEP && told < STEP * PROJECTS - 4 ? STEP : 0);

/** What can be seen of a place: before the first project and after the last the stage stands still. */
const seen = (place: number): number => Math.min(Math.max(place, 0), STEP * (PROJECTS - 1));

Object.assign(globalThis, { innerHeight: 754 });

interface Swipe {
  /** Where the page is, in projects, and the pixels per frame the finger takes it. */
  at: number;
  speed: number;
  /** Frames the finger is down, and frames between two reports. */
  held: number;
  every: number;
  late: number;
  phase: number;
}

/** The places of the page, frame by frame, from the finger's coming down to long after it left. */
function page({ at, speed, held }: Swipe): number[] {
  const places = [at * STEP];
  for (let i = 1; i <= held; i++) places.push(places.at(-1)! + speed);
  const left = places.at(-1)!;
  const to = (speed > 0 ? Math.ceil(left / STEP) : Math.floor(left / STEP)) * STEP;
  for (let i = 1; i <= 90; i++) {
    const seconds = (i * FRAME) / 1000;
    places.push(
      stops(left)
        ? to + (left - to) * Math.exp(-seconds / 0.0995)
        : left + ((speed * 1000) / FRAME) * 0.5 * (1 - Math.exp(-seconds / 0.5)),
    );
  }
  for (let i = 0; i < 40; i++) places.push(places.at(-1)!);
  return places;
}

let count = 0;
let worst = 0;
for (const at of [-2, -1, 0, 1, 4, PROJECTS - 1, PROJECTS])
  for (const speed of [-40, -19, -12, 12, 19, 40])
    for (const held of [4, 8, 20])
      for (const every of [1, 7])
        for (const late of [0, 1, 2])
          for (let phase = 0; phase < every; phase += 2) {
            const swipe = { at, speed, held, every, late, phase };
            let rough = 0;
            const name = JSON.stringify(swipe);
            const places = page(swipe);
            const glide = new Glide();
            let told = places[0]!;
            let shown = glide.read(told, FRAME / 1000, stops(told));
            places.forEach((place, i) => {
              const now = i * FRAME;
              if (i === 0) glide.hold(600, now);
              else if (i <= held) glide.drag(600 - i * speed, now);
              else if (i === held + 1) glide.release(now);
              if (i % every === phase) told = places[Math.max(0, i - late)]!;
              const last = shown;
              shown = glide.read(told, FRAME / 1000, stops(told));
              assert.ok(Number.isFinite(shown), `${name}: ${shown} in frame ${i}`);
              const miss = Math.abs(seen(shown) - seen(place));
              if (i > held + 1 + every + late) rough = Math.max(rough, miss);
              // Told in every frame, it is as far behind as the report is late; told less often, it
              // knows nothing until the first report.
              const most = every > 1 ? STEP : 0.16 * STEP * late + 1;
              assert.ok(
                miss < most,
                `${name}: ${miss.toFixed(0)} px beside the page in frame ${i}`,
              );
              const back = (seen(last) - seen(shown)) * Math.sign(speed);
              assert.ok(back < 12, `${name}: ${back.toFixed(0)} px backwards in frame ${i}`);
            });
            const end = places.at(-1)!;
            assert.ok(Math.abs(shown - end) < 1, `${name}: ends at ${shown}, the page at ${end}`);
            worst = Math.max(worst, rough);
            count += 1;
          }
console.log(
  `glide: ${count} swipes followed, ${worst.toFixed(0)} px beside the page at worst once a report is in`,
);
