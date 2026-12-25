/** The last stretch of every page: the river comes back into the window and opens into the sea. */
import type { Course } from "../solve";
import type { Box, Ground, ReachPlan } from "../survey";

export function mouthReach({ page, width, narrow }: Ground, mouth: Box): ReachPlan {
  const height = page.scrollHeight;
  const course: Course = narrow
    ? [
        [-90, mouth.top - 300, 52],
        [-90, mouth.top - 90, 60],
        [0, mouth.top + 60, width * 0.24],
        [width * 0.42, mouth.top + mouth.height * 0.36, width * 0.5],
        [width * 0.5, mouth.top + mouth.height * 0.66, width * 0.78],
        [width * 0.5, height + 90, width * 0.8],
      ]
    : [
        [width + 100, mouth.top - 300, 60],
        [width + 60, mouth.top - 90, 70],
        [width * 0.93, mouth.top + 40, width * 0.07],
        [width * 0.76, mouth.top + mouth.height * 0.3, width * 0.17],
        [width * 0.54, mouth.top + mouth.height * 0.54, width * 0.42],
        [width * 0.5, mouth.top + mouth.height * 0.78, width * 0.64],
        [width * 0.5, height + 90, width * 0.66],
      ];
  return { top: mouth.top - 240, bottom: height + 60, course };
}

/** Where the water thins out into the sea. */
export const mouthFade = (mouth: Box): [number, number] => [mouth.bottom - 200, mouth.bottom - 8];
