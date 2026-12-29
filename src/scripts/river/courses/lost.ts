/**
 * The course of the 404 page: down the right side, across under the text, and from the left out
 * to sea.
 */
import { clamp } from "../../clock";
import type { Course } from "../solve";
import type { Ground, Plan } from "../survey";
import { mouthFade } from "./mouth";

export function lost({ width, height, narrow, find }: Ground): Plan | undefined {
  const water = find('[data-reach="hero"]');
  const mouth = find('[data-reach="mouth"]');
  if (!water || !mouth) return undefined;
  const { top, bottom } = water;
  const half = narrow ? clamp(water.height * 0.36, 80, 150) : clamp(width * 0.128, 130, 260);
  const across = (t: number): number => top + water.height * t;
  const course: Course = narrow
    ? [
        [width + half + 60, -200, half],
        [width + half + 60, top - 200, half],
        [width + half * 0.7, across(0), half],
        [width * 0.72, across(0.36), half],
        [width * 0.3, across(0.62), half * 0.95],
        [width * 0.08, bottom + 10, half * 0.8],
        [width * 0.14, mouth.top + mouth.height * 0.2, width * 0.3],
        [width * 0.42, mouth.top + mouth.height * 0.42, width * 0.5],
        [width * 0.5, mouth.top + mouth.height * 0.68, width * 0.78],
        [width * 0.5, height + 90, width * 0.8],
      ]
    : [
        [width + 250, -260, half * 1.05],
        [width + 190, top * 0.1, half * 1.1],
        [width * 0.97, top * 0.62, half * 1.05],
        [width * 0.72, across(0.22), half],
        [width * 0.42, across(0.62), half * 0.96],
        [width * 0.2, bottom + 20, half * 0.86],
        [width * 0.24, mouth.top + mouth.height * 0.3, width * 0.17],
        [width * 0.46, mouth.top + mouth.height * 0.54, width * 0.42],
        [width * 0.5, mouth.top + mouth.height * 0.78, width * 0.64],
        [width * 0.5, height + 90, width * 0.66],
      ];
  return { reaches: [{ top: -100, bottom: height + 60, course }], fade: mouthFade(mouth) };
}
