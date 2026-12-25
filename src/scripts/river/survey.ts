/**
 * Reads the page and lays the river through it. Every line of text is a stone; the river
 * keeps to the side the text leaves free, and crosses where the page has room (`[data-reach]`).
 * There are two reaches: from the source down to the work stage, which covers the river, and
 * from below the stage to the mouth.
 */
import { clamp, mix } from "../clock";
import { cell, NARROW } from "./look";
import type { Course, Job, Stone } from "./solve";

interface Box extends Stone {
  x: number;
  y: number;
  height: number;
}

export interface Survey {
  width: number;
  /** Height of the holder, which is the height of the page without its footer. */
  height: number;
  jobs: [Job, Job];
  /** The stage covers the river between these. */
  cover: [number, number];
  /** Where the water starts to thin out into the sea. */
  fade: [number, number];
}

const GRID = 8;

export function survey(holder: HTMLElement): Survey | undefined {
  const page = holder.parentElement!;
  const home = holder.getBoundingClientRect();
  const width = home.width;
  const narrow = width < NARROW;
  const screen = innerHeight;
  const box = (element: Element): Box => {
    const r = element.getBoundingClientRect();
    const left = r.left - home.left;
    const top = r.top - home.top;
    return {
      left,
      top,
      right: left + r.width,
      bottom: top + r.height,
      x: left + r.width / 2,
      y: top + r.height / 2,
      height: r.height,
    };
  };
  const find = (selector: string): Box | undefined => {
    const element = page.querySelector(selector);
    return element ? box(element) : undefined;
  };

  // Boxes of the lines of text, not of the blocks they are set in, which are as wide as the column.
  const stones: Stone[] = [];
  const range = document.createRange();
  for (const block of page.querySelectorAll(".bank, .work__head > *")) {
    const texts = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      if (!texts.currentNode.nodeValue?.trim()) continue;
      range.selectNodeContents(texts.currentNode);
      for (const r of range.getClientRects()) {
        if (r.width < 2) continue;
        const trim = r.height * 0.14; // a line is taller than its letters
        stones.push({
          left: r.left - home.left,
          right: r.right - home.left,
          top: r.top - home.top + trim,
          bottom: r.bottom - home.top - trim,
        });
      }
    }
  }
  for (const picture of page.querySelectorAll(".research :is([data-art], figure, svg, canvas)")) {
    const { left, right, top, bottom } = box(picture);
    if (right > left) stones.push({ left, right, top, bottom });
  }
  // The links at the top of the page, where they are before it scrolls.
  for (const link of document.querySelectorAll("[data-bar] a, [data-bar] button")) {
    const r = link.getBoundingClientRect();
    if (r.width) stones.push({ left: r.left + 6, right: r.right - 6, top: 16, bottom: 40 });
  }

  const hero = find('[data-reach="hero"]');
  const about = find(".about .bank");
  const stops = [...page.querySelectorAll("[data-stop-card]")].map((stop) => ({
    ...box(stop),
    side: stop.hasAttribute("data-tributary"),
  }));
  const track = find(".track");
  const research = find(".research");
  const bend = find('.research [data-reach="bend"]');
  const mouth = find('[data-reach="mouth"]');
  if (!hero || !about || stops.length < 2 || !track || !research || !bend || !mouth)
    return undefined;

  const upper: Course = [];
  const lower: Course = [];
  let side: Job["side"];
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
    lower.push(
      [width * 0.5, track.bottom - 170, width * 0.75],
      [width * 0.54, track.bottom - 30, width * 0.7],
      [width * 0.86, track.bottom + 64, width * 0.34],
      [width + 60, track.bottom + 170, 52],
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
      [width * 0.5, page.scrollHeight + 90, width * 0.8],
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
    lower.push(
      [width * 0.5, track.bottom - 170, width * 0.64],
      [width * 0.54, track.bottom - 30, width * 0.58],
      [width * 0.83, track.bottom + 90, width * 0.24],
      [width - gutter * 0.44, track.bottom + 260, thin * 1.5],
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
      [width * 0.5, page.scrollHeight + 90, width * 0.66],
    );
  }

  const { step, line } = cell(width);
  const common = {
    width,
    stones,
    pads: (narrow ? [11, 24] : [20, 44]) as [number, number],
    grid: narrow ? 6 : GRID,
    margin: narrow ? 420 : 330,
    step,
    line,
    spill: narrow ? 90 : 170,
    quick: (narrow ? [46, 190] : [90, 380]) as [number, number],
  };
  const inReach = (top: number, bottom: number): Stone[] =>
    stones.filter((s) => s.bottom > top - 60 && s.top < bottom + 60);
  return {
    width,
    height: page.scrollHeight,
    jobs: [
      { ...common, top: -100, bottom: inset, course: upper, side, stones: inReach(-100, inset) },
      {
        ...common,
        top: track.bottom - 150,
        bottom: page.scrollHeight + 60,
        course: lower,
        stones: inReach(track.bottom - 150, page.scrollHeight + 60),
      },
    ],
    cover: [track.top, track.bottom],
    fade: [mouth.bottom - 200, mouth.bottom - 8],
  };
}
