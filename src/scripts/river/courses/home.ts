/**
 * The course of the home page: from the source at the top of the window down to the work
 * stage, which covers the river, and from below the stage to the mouth.
 */
import { clamp, mix } from "../../clock";
import type { Course, Job, Stone } from "../solve";
import type { Box, Ground, Plan } from "../survey";
import { mouthFade, shore } from "./mouth";

export function home(ground: Ground): Plan | undefined {
  const { page, width, height, screen, narrow, find, box } = ground;
  const hero = find('[data-reach="hero"]');
  const about = find(".about .bank");
  const stops = [...page.querySelectorAll("[data-stop-card]")].map((stop) => ({
    ...box(stop),
    side: stop.hasAttribute("data-tributary"),
  }));
  const track = find(".track");
  const leave = find("[data-leave]")?.top;
  const research = find(".research");
  const bend = find('.research [data-reach="bend"]');
  const mouth = find('[data-reach="mouth"]');
  const prompt = find(".adopt__prompt");
  if (
    !hero ||
    !about ||
    stops.length < 2 ||
    !track ||
    leave === undefined ||
    !research ||
    !bend ||
    !mouth ||
    !prompt
  )
    return undefined;

  const upper: Course = [];
  const lower: Course = [];
  let side: Job["side"];
  /** How far the last stretch keeps to the left edge before it opens into the mouth. */
  let rim = 0;
  let bank: Stone | undefined;
  const last = stops.length - 1;
  const inset = track.top + 150;

  if (narrow) {
    // Across the first screen, then down the left edge as a rail that grows with every stop.
    const half = clamp(hero.height * 0.36, 92, 190);
    const rail = (t: number): number => mix(20, width < 600 ? 47 : 84, t);
    const edge = (t: number): number => mix(17, width < 600 ? 38 : 70, t);
    upper.push(
      [width + half + 90, -200, half],
      [width + half + 90, hero.top - 160, half],
      [width + half * 0.9, hero.top + hero.height * 0.16, half],
      [width * 0.8, hero.top + hero.height * 0.36, half],
      [width * 0.36, hero.top + hero.height * 0.52, half],
      [width * 0.06, hero.top + hero.height * 0.76, half * 0.78],
      [-6, hero.bottom - 4, half * 0.42],
      [edge(0), hero.bottom + 90, rail(0.1)],
      [edge(0), about.y, rail(0)],
    );
    stops.forEach((stop, i) => {
      const t = i / last;
      if (i === 0) upper.push([edge(0), stop.top - 40, rail(0)]);
      upper.push([edge(t), stop.y, rail(t)]);
      if (stop.side) {
        const y = stop.top - (stop.top - stops[i - 1]!.bottom) * 0.5;
        side = {
          flux: 0.34,
          course: [
            [width + 400, y - 26, 15],
            [width + 30, y - 22, 15],
            [width * 0.6, y - 4, 15],
            [width * 0.3, y + 6, 15],
            [edge(t) + 4, y + 54, 17],
          ],
        };
      }
    });
    const head = stops[last]!.bottom;
    upper.push(
      [edge(1) + 6, head - 10, rail(1)],
      [width * 0.42, mix(head, track.top, 0.62), width * 0.36],
      [width * 0.5, track.top - 20, width * 0.72],
      [width * 0.5, inset, width * 0.75],
    );
    const w = clamp(bend.height * 0.32, 60, 130);
    // Down the free ground beside the heading, which the edge of the window banks, and out
    // above the prompt.
    const free = prompt.top - leave;
    bank = {
      left: width + 14,
      right: width + 400,
      top: leave + 20,
      bottom: leave + free * 0.7,
    };
    lower.push(
      [width * 0.5, leave - 170, width * 0.75],
      [width * 0.5, leave - 30, width * 0.66],
      [width * 0.78, leave + free * 0.36, width * 0.32],
      [width * 0.82, leave + free * 0.62, width * 0.2],
      [width + 60, leave + free - 15, 52],
      [width + 90, bend.top - 160, 52],
      [width + w * 0.8, bend.top + 10, w],
      [width * 0.7, bend.y - 14, w],
      [width * 0.3, bend.y + 14, w],
      [-w * 0.8, bend.bottom - 10, w],
      [-90, bend.bottom + 160, 52],
      [-90, mouth.top - 90, 60],
      [0, mouth.top + 60, width * 0.24],
      [width * 0.42, mouth.top + mouth.height * 0.36, width * 0.5],
      [width * 0.5, mouth.top + mouth.height * 0.66, width * 0.78],
      [width * 0.5, height + 90, width * 0.8],
    );
  } else {
    const half = clamp(width * 0.128, 130, 260);
    const left = about.left;
    /** The middle of the free ground on the side the text does not take. */
    const free = (b: Box, share: number): number =>
      b.left > width * 0.36 ? b.left * share : mix(b.right, width, 1 - share);
    const w = (t: number): number => mix(width * 0.024, width * 0.135, t ** 1.25);
    upper.push(
      [width + 250, -260, half * 1.05],
      [width + 190, screen * 0.05, half * 1.1],
      [width * 0.97, screen * 0.36, half * 1.05],
      [width * 0.7, screen * 0.63, half],
      [width * 0.42, screen * 0.81, half * 0.98],
      [width * 0.235, hero.bottom + 40, half * 0.6],
      [left * 0.5, about.top + 20, w(0.1)],
      [left * 0.46, about.y, w(0)],
      [left * 0.54, about.bottom, w(0)],
    );
    stops.forEach((stop, i) => {
      const t = i / last;
      const x = free(stop, i === last ? 0.52 : 0.5);
      if (i === 0) upper.push([left * 0.5, stop.top - 60, w(0)]);
      upper.push([x, stop.y, w(t)]);
      if (stop.side) {
        side = {
          flux: 0.36,
          course: [
            [width + 290, stop.top - 60, width * 0.017],
            [width + 40, stop.top - 40, width * 0.017],
            [mix(x, width, 0.62), stop.top + 20, width * 0.017],
            [x + w(t) * 0.4, stop.bottom + 26, width * 0.02],
          ],
        };
      }
    });
    const end = stops[last]!;
    upper.push(
      [free(end, 0.55), end.bottom + 30, width * 0.17],
      [width * 0.56, mix(end.bottom, track.top, 0.72), width * 0.36],
      [width * 0.5, track.top + 30, width * 0.62],
      [width * 0.5, inset, width * 0.64],
    );
    const gutter =
      parseFloat(getComputedStyle(page.querySelector(".frame")!).paddingLeft) +
      Math.max(0, (width - 1396) / 2);
    const thin = clamp(gutter * 0.24, 15, 40);
    const h = clamp(bend.height * 0.32, 80, 140);
    rim = gutter * 0.4 + thin * 1.25 + 44;
    lower.push(
      [width * 0.5, leave - 170, width * 0.64],
      [width * 0.54, leave - 30, width * 0.58],
      [width * 0.83, leave + 90, width * 0.24],
      [width - gutter * 0.44, leave + 260, thin * 1.5],
      [width - gutter * 0.4, bend.top - 60, thin],
      [width * 0.8, bend.top + bend.height * 0.38, h * 0.9],
      [width * 0.5, bend.y, h],
      [width * 0.2, bend.top + bend.height * 0.62, h * 0.9],
      [gutter * 0.4, bend.bottom + 60, thin],
      [gutter * 0.4, mouth.top - 40, thin],
      [gutter * 0.7, mouth.top + 50, thin * 1.8],
      [width * 0.24, mouth.top + mouth.height * 0.32, width * 0.17],
      [width * 0.46, mouth.top + mouth.height * 0.54, width * 0.42],
      [width * 0.5, mouth.top + mouth.height * 0.78, width * 0.64],
      [width * 0.5, height + 90, width * 0.66],
    );
  }

  return {
    reaches: [
      { top: -100, bottom: inset, course: upper, side },
      {
        top: leave - 150,
        bottom: height + 60,
        course: lower,
        land: shore(ground, mouth, "left", rim, bend.bottom + 40),
      },
    ],
    cover: [track.top, leave],
    fade: mouthFade(mouth),
    stones: bank && [bank],
  };
}
