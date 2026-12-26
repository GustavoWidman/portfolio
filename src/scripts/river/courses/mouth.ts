/** The last stretch of every page: the river comes back into the window and opens into the sea. */
import type { Course, Stone } from "../solve";
import type { Box, Ground, ReachPlan } from "../survey";

/** The side of the window the river comes back on: the one it has left by. */
export type Side = "left" | "right";

export function mouthReach(ground: Ground, mouth: Box, side: Side): ReachPlan {
  const { page, width, narrow } = ground;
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
        [-100, mouth.top - 300, 60],
        [-60, mouth.top - 90, 70],
        [width * 0.07, mouth.top + 40, width * 0.07],
        [width * 0.24, mouth.top + mouth.height * 0.3, width * 0.17],
        [width * 0.46, mouth.top + mouth.height * 0.54, width * 0.42],
        [width * 0.5, mouth.top + mouth.height * 0.78, width * 0.64],
        [width * 0.5, height + 90, width * 0.66],
      ];
  const top = mouth.top - 240;
  return {
    top,
    bottom: height + 60,
    course: side === "left" ? course : course.map(([x, y, half]) => [width - x, y, half]),
    land: shore(ground, mouth, side, 0, top - 100),
  };
}

/**
 * The ground above the mouth, from the height `top`. The river widens so fast there that its
 * bed would reach up between the texts, and the water would come in over them instead of along
 * the edge of the window, of which `rim` pixels are left to it.
 */
export function shore({ width }: Ground, mouth: Box, side: Side, rim: number, top: number): Stone {
  const far = width + 500;
  return {
    left: side === "left" ? rim : width - far,
    right: side === "left" ? far : width - rim,
    top,
    bottom: mouth.top - 12,
  };
}

/** Where the water thins out into the sea. */
export const mouthFade = (mouth: Box): [number, number] => [mouth.bottom - 200, mouth.bottom - 8];
