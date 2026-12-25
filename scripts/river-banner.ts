/**
 * The opening of the site as an animated SVG, for places that show no more than an image, like a
 * readme on GitHub: the name, the river that parts round it and the salmon in it.
 *
 *   bun scripts/river-banner.ts <out-dir>     (writes river-light.svg and river-dark.svg)
 *
 * The water is solved as on the site. Every line of it is a dashed path whose dashes move by one
 * period of their pattern and start over; the salmon is a path that goes through the poses of a
 * stroke. Both run in an `<img>`, without a script.
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

import satori from "satori";

import { PROFILE } from "../src/data/profile";
import { readFont, textLines } from "../src/og/render";
import { berth, dust, pose, SALMON, wake } from "../src/og/river";
import { MARK, MARKS, paintFish } from "../src/scripts/river/fish";
import { STRIDE } from "../src/scripts/river/format";
import { solve } from "../src/scripts/river/solve";
import type { Course } from "../src/scripts/river/solve";

const WIDTH = 1200;
const HEIGHT = 410;
const THEMES = {
  light: { ink: "#14211f", deep: "#12454f", pale: "#78a3a6", salmon: "#c23a26", back: "#5b4038" },
  dark: { ink: "#e4edeb", deep: "#a9d0d3", pale: "#46696e", salmon: "#f2785f", back: "#c99a8f" },
} as const;

/** Dashes: their length, and from the start of one to the start of the next. */
const DASH = 9.5;
const STEP = 16;
/** Dashes until a line repeats itself, and pixels it runs in a second. */
const PERIOD = 40;
const PACE = 26;
/** Poses in a stroke of the salmon, and how long it takes. */
const POSES = 8;
const STROKE = 2.2;

const course: Course = [
  [WIDTH + 330, -320, 120],
  [WIDTH + 270, -80, 120],
  [WIDTH * 1.01, 100, 116],
  [WIDTH * 0.82, 268, 96],
  [WIDTH * 0.52, 316, 82],
  [WIDTH * 0.24, 296, 80],
  [-60, 326, 84],
  [-250, 500, 90],
  [-280, HEIGHT + 300, 90],
];

const root = process.cwd();
const out = resolve(root, process.argv[2] ?? "dist-og");
const { resolve: find } = createRequire(join(root, "package.json"));
const onest = find("@fontsource-variable/onest/files/onest-latin-wght-normal.woff2");
const fonts = [];
for (const weight of [400, 600] as const)
  fonts.push({ name: "Onest", weight, style: "normal" as const, data: await readFont(onest) });
const name = await satori(
  {
    type: "div",
    props: {
      style: {
        marginLeft: -4,
        fontFamily: "Onest",
        fontSize: 150,
        fontWeight: 600,
        letterSpacing: -6.7,
      },
      children: PROFILE.shownName,
    },
  } as unknown as Parameters<typeof satori>[0],
  {
    width: WIDTH,
    height: HEIGHT,
    fonts,
  },
);
/** Satori draws the bold cut as the regular one with a stroke of this width. */
const [, letters = "", heft = "0"] =
  /<path[^>]* d="([^"]+)"[^>]* stroke-width="([\d.]+)"/.exec(name) ?? [];

const { data, path } = solve({
  width: WIDTH,
  top: -300,
  bottom: HEIGHT + 300,
  course,
  stones: textLines(name, 6),
  pads: [20, 52],
  grid: 10,
  across: [-400, WIDTH + 460],
  step: STEP,
  line: 17,
  spill: 250,
  quick: [120, 540],
});

let nose = 0;
while (path[nose * 3]! > WIDTH * 0.5) nose++;
const spine = pose(path, nose, 0);

/** Lines of water as pieces of one strength: points, how strong, how far down the line they start. */
interface Piece {
  points: string[];
  strength: number;
  from: number;
  line: number;
}
const pieces: Piece[] = [];
const rows = new Map<number, number[]>();
for (let o = 0; o < data.length; o += STRIDE) {
  const row = rows.get(data[o + 3]!) ?? [];
  row.push(o);
  rows.set(data[o + 3]!, row);
}
const LEVELS = 4;
for (const [line, offsets] of rows) {
  offsets.sort((a, b) => data[a + 2]! - data[b + 2]! || data[b + 7]! - data[a + 7]!);
  let piece: Piece | undefined;
  let run = 0;
  let last: readonly [number, number] | undefined;
  let slot = -1;
  for (const o of offsets) {
    const [x, y] = [data[o]!, data[o + 1]!];
    if (data[o + 2] === slot) continue;
    const gap = data[o + 2]! !== slot + 1;
    slot = data[o + 2]!;
    const [dx, dy, r] = berth(spine, x, y);
    const fade = Math.min(1, Math.max(0, (Math.hypot(dx, dy) / r - 0.35) / 0.5));
    const strength = Math.round(data[o + 5]! * fade * LEVELS);
    const at = wake(spine, x, y);
    if (last) run += Math.hypot(at[0] - last[0], at[1] - last[1]);
    last = at;
    const point = `${at[0].toFixed(1)} ${at[1].toFixed(1)}`;
    const seen = x > -20 && x < WIDTH + 20 && y > -20 && y < HEIGHT + 20;
    if (piece && !gap) piece.points.push(point);
    if (!piece || gap || strength !== piece.strength || !seen) {
      piece = strength && seen ? { points: [point], strength, from: run, line } : undefined;
      if (piece) pieces.push(piece);
    }
  }
}

/** Which dashes of a line are dark: groups of them, so that light seems to travel with the water. */
const LENGTH = PERIOD * STEP;
const KINDS = 5;
const patterns = Array.from({ length: KINDS }, (_, kind) => {
  const dark = Array.from({ length: PERIOD }, (__, i) => {
    const wave =
      Math.sin((i / PERIOD) * Math.PI * 4 + kind) +
      Math.sin((i / PERIOD) * Math.PI * 10 + kind * 2);
    return wave + dust(i, kind) * 0.9 > 0.5;
  });
  const dashes = (keep: (i: number) => boolean): string => {
    const list: number[] = [];
    for (let i = 0; i < PERIOD; i++) {
      if (keep(i)) list.push(DASH, STEP - DASH);
      else if (list.length) list[list.length - 1]! += STEP;
      else list.push(0, STEP);
    }
    return list.join(" ");
  };
  return {
    deep: dashes((i) => dark[i]!),
    pale: dashes((i) => !dark[i] && dust(i, kind + 9) > 0.25),
  };
});

const water = (tone: "deep" | "pale"): string =>
  pieces
    .filter(({ points }) => points.length > 1)
    .map(({ points, strength, from, line }) => {
      const late = ((-(from + dust(line, 3) * LENGTH) % LENGTH) + LENGTH) % LENGTH;
      const opacity = ((strength / LEVELS) * (tone === "deep" ? 1 : 0.9)).toFixed(2);
      return `<path class="w k${line % KINDS}${tone[0]}" d="M${points.join("L")}" opacity="${opacity}" style="animation-delay:-${(late / PACE).toFixed(2)}s"/>`;
    })
    .join("");

/** The salmon at one moment of its stroke, as strokes grouped by how they are inked. */
function salmon(beat: number): Map<string, string> {
  const marks = new Float32Array(MARKS * MARK);
  const count = paintFish(pose(path, nose, (beat / POSES) * Math.PI * 2), SALMON, marks);
  const groups = new Map<string, string>();
  for (let o = 0; o < count * MARK; o += MARK) {
    const [x, y, slope, , ink, bold, size, warm] = marks.subarray(o, o + MARK);
    const half = 4.3 * size!;
    const [c, s] = [Math.cos(slope!) * half, Math.sin(slope!) * half];
    const key = `${warm! < 0.7 ? "back" : "salmon"} ${bold! > 0.85 ? 2.7 : 1.7} ${(Math.round(ink! * 5) / 5).toFixed(1)}`;
    const stroke = `M${(x! - c).toFixed(1)} ${(y! - s).toFixed(1)}L${(x! + c).toFixed(1)} ${(y! + s).toFixed(1)}`;
    groups.set(key, (groups.get(key) ?? "") + stroke);
  }
  return groups;
}
const poses = Array.from({ length: POSES }, (_, i) => salmon(i));

for (const [theme, colors] of Object.entries(THEMES)) {
  const fish = (moving: boolean): string =>
    [...poses[0]!]
      .map(([key, d]) => {
        const [color, width, ink] = key.split(" ") as ["back" | "salmon", string, string];
        const frames = [...poses, poses[0]!].map((one) => one.get(key)!).join(";");
        const swim = moving
          ? `<animate attributeName="d" dur="${STROKE}s" repeatCount="indefinite" values="${frames}"/>`
          : "";
        return `<path d="${d}" stroke="${colors[color]}" stroke-width="${width}" opacity="${ink}">${swim}</path>`;
      })
      .join("");
  const kinds = patterns
    .map(
      ({ deep, pale }, i) => `.k${i}d{stroke-dasharray:${deep}}.k${i}p{stroke-dasharray:${pale}}`,
    )
    .join("");
  const style = [
    `path{fill:none}.w{animation:run ${(LENGTH / PACE).toFixed(2)}s linear infinite}`,
    `@keyframes run{to{stroke-dashoffset:-${LENGTH}}}`,
    kinds,
    ".still{display:none}",
    "@media(prefers-reduced-motion:reduce){.w{animation-play-state:paused}.swim{display:none}.still{display:inline}}",
  ].join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${PROFILE.shownName}"><style>${style}</style><linearGradient id="banks"><stop stop-color="#000"/><stop offset=".05" stop-color="#fff"/><stop offset=".95" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="ends"><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#banks)"/></mask><g mask="url(#ends)"><g stroke="${colors.pale}" stroke-width="1.5">${water("pale")}</g><g stroke="${colors.deep}" stroke-width="2.3">${water("deep")}</g></g><g class="swim">${fish(true)}</g><g class="still">${fish(false)}</g><path style="fill:${colors.ink}" stroke="${colors.ink}" stroke-width="${heft}" d="${letters}"/></svg>\n`;
  const file = join(out, `river-${theme}.svg`);
  writeFileSync(file, svg);
  console.log(`${file} ${Math.round(svg.length / 1024)} KB`);
}
