/**
 * The course of a post. In a wide window a brook keeps the reader company on the side the text
 * leaves free. In a narrow one the text has the whole width: the river crosses above the title
 * and again before every section, one way and then the other, and passes beside the window in
 * between, and the salmon with it.
 */
import { clamp } from "../../clock";
import type { Course } from "../solve";
import type { Box, Ground, Plan, ReachPlan } from "../survey";
import { mouthFade, mouthReach } from "./mouth";
import type { Side } from "./mouth";

/** Height of a crossing, and how far beside the window the river passes between two of them. */
const FORD = 104;
const ASIDE = 96;

/** The crossings, and the side of the window the river is on after the last. */
function fords({ page, width, box, find }: Ground): [reaches: ReachPlan[], side: Side] {
  const spring = find('[data-reach="spring"]');
  const reaches: ReachPlan[] = [];
  let side = 1; // it comes from the right
  const cross = (y: number, height: number, rise: number): void => {
    const from = side > 0 ? width + ASIDE : -ASIDE;
    const to = side > 0 ? -ASIDE : width + ASIDE;
    const half = height * 0.36;
    const course: Course = [
      [from, y - height * 1.6, half],
      [from, y - height * 0.8, half],
      [width / 2 + side * width * 0.3, y - height * rise, half],
      [width / 2 - side * width * 0.3, y + height * rise, half],
      [to, y + height * 0.8, half],
      [to, y + height * 1.6, half],
    ];
    reaches.push({ top: y - height * 1.4, bottom: y + height * 1.4, course });
    side = -side;
  };
  if (spring) cross(spring.y + 6, Math.max(FORD, spring.height), 0.12);
  for (const heading of page.querySelectorAll(".prose > h2")) {
    const { top } = box(heading);
    if (spring && top - spring.bottom < innerHeight * 0.9) continue;
    cross(top - FORD * 0.62, FORD, 0.1);
  }
  return [reaches, side > 0 ? "right" : "left"];
}

function brook({ page, width, screen, box }: Ground, column: Box): ReachPlan {
  const bank = column.right + 24;
  const room = width - bank;
  const middle = bank + room * 0.6;
  const thin = clamp(room * 0.085, 13, 34);
  const sway = clamp(room * 0.13, 6, 60);
  const course: Course = [
    [width + 190, -260, room * 0.7],
    [width + 120, screen * 0.02, room * 0.66],
    [width - room * 0.12, screen * 0.3, room * 0.42],
    [middle + sway, screen * 0.62, room * 0.24],
  ];
  // It widens a little beside every heading, and leans over to the other side between them.
  const pools = [...page.querySelectorAll(".prose > h2")].map((heading) => box(heading).y);
  const end = column.bottom - 80;
  for (let y = screen * 0.95, n = 0; y < end; y += 340, n++) {
    const near = Math.min(...pools.map((pool) => Math.abs(pool - y)), 1e4);
    const pool = Math.exp(-((near / 190) ** 2));
    course.push([middle + Math.sin(n * 1.13 + 0.6) * sway, y, thin * (1 + 0.9 * pool)]);
  }
  course.push(
    [width - 20, end + 160, thin * 1.4],
    [width + 120, end + 330, thin * 2],
    [width + 140, end + 620, thin * 2],
  );
  return { top: -100, bottom: end + 420, course, across: [bank - 90, width + 330] };
}

export function post(ground: Ground): Plan | undefined {
  const mouth = ground.find('[data-reach="mouth"]');
  if (!mouth) return undefined;
  const column = ground.find(".post__main");
  if (!column) return undefined;
  const [run, side] = ground.narrow ? fords(ground) : ([[brook(ground, column)], "right"] as const);
  return {
    reaches: [...run, mouthReach(ground, mouth, side)],
    fade: mouthFade(mouth),
  };
}
