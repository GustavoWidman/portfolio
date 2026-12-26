/**
 * The course of the blog's first page: from side to side under the opening, where the titles of
 * the posts drift in it, then beside the posts, and out to sea. In a narrow window the posts
 * have the whole width, so the river passes beside it and crosses once more between them.
 */
import { clamp } from "../../clock";
import type { Course } from "../solve";
import type { Box, Ground, Plan, ReachPlan } from "../survey";
import { mouthFade, mouthReach } from "./mouth";
import type { Side } from "./mouth";

/** How far beside the window the river passes between two crossings. */
const ASIDE = 190;

/**
 * From left to right in one long bend. It falls a little all the way, so that the fish has one
 * place that is nearest to the height it likes, and moves on downstream when the page does.
 */
function opening({ width, screen, narrow }: Ground, water: Box): ReachPlan {
  const { top, bottom, height } = water;
  const half = height * 0.42;
  const rest = clamp(
    screen * (narrow ? 0.83 : 0.72),
    top + height * 0.48,
    top + height * (narrow ? 0.62 : 0.56),
  );
  const fall = height * 0.13;
  const out = ASIDE + 30;
  const course: Course = [
    [-out, top - 420, 90],
    [-out, top - 160, 90],
    [-out * 0.75, rest - fall * 1.2, half * 0.7],
    [0, rest - fall * 0.62, half],
    [width * 0.4, rest - fall * 0.36, half],
    [width * (narrow ? 0.56 : 0.84), rest - fall * (narrow ? 0 : 0.06), half],
    [width * 1.02, rest + fall * (narrow ? 0.8 : 0.4), half],
    [width + out * 0.75, rest + fall * 1.5, half * 0.7],
    [width + out, bottom + 180, 90],
    [width + out, bottom + 420, 90],
  ];
  return { top: top - 300, bottom: bottom + 330, course };
}

/** A brook on the side the text leaves free. */
function brook({ width, screen }: Ground, water: Box, column: Box): ReachPlan {
  const bank = column.right + 40;
  const room = width - bank;
  const middle = bank + room * 0.56;
  const thin = clamp(room * 0.1, 14, 40);
  const sway = clamp(room * 0.16, 6, 74);
  const from = water.bottom + screen * 0.12;
  const course: Course = [
    [width + 190, water.bottom - 260, 90],
    [width + 170, from - 60, 90],
    [middle + sway * 1.4, from + 190, thin * 2],
  ];
  // It is gone again before the mouth, which takes the whole width.
  const end = column.bottom - 460;
  for (let y = from + 470, n = 0; y < end; y += 320, n++)
    course.push([
      middle + Math.sin(n * 1.21 + 2.6) * sway,
      y,
      thin * (1 + 0.5 * Math.sin(n * 0.9)),
    ]);
  course.push(
    [width - 10, end + 170, thin * 1.6],
    [width + 140, end + 340, 60],
    [width + 150, end + 620, 60],
  );
  return { top: water.bottom - 200, bottom: end + 420, course, across: [bank - 120, width + 330] };
}

/** Back from the right to the left, for the narrow window. */
function ford({ width }: Ground, { y, height }: Box): ReachPlan {
  const half = height * 0.36;
  const course: Course = [
    [width + 96, y - height * 1.6, half],
    [width + 96, y - height * 0.8, half],
    [width * 0.8, y - height * 0.12, half],
    [width * 0.2, y + height * 0.12, half],
    [-96, y + height * 0.8, half],
    [-96, y + height * 1.6, half],
  ];
  return { top: y - height * 1.4, bottom: y + height * 1.4, course };
}

export function blog(ground: Ground): Plan | undefined {
  const { narrow, find } = ground;
  const water = find('[data-reach="hero"]');
  const mouth = find('[data-reach="mouth"]');
  const column = find("[data-column]");
  if (!mouth || !water || !column) return undefined;
  const between = find('[data-reach="ford"]');
  const reaches = [opening(ground, water)];
  if (!narrow) reaches.push(brook(ground, water, column));
  else if (between?.height) reaches.push(ford(ground, between));
  // It leaves on the right, unless it has crossed back between the posts.
  const side: Side = narrow && between?.height ? "left" : "right";
  reaches.push(mouthReach(ground, mouth, side));
  // The surface lies still: all of the water keeps below it.
  const { width } = ground;
  const air = { left: -500, right: width + 500, top: water.top - 640, bottom: water.top - 10 };
  // No water between a title and its date.
  const list = {
    left: column.left - 60,
    right: column.right + 24,
    top: column.top + water.height * 0.2,
    bottom: column.bottom + 24,
  };
  const stones = narrow ? [air] : [air, list];
  return { reaches, fade: mouthFade(mouth), stones };
}
