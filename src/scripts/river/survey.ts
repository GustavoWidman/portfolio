/**
 * Reads the page and lays the river through it. Every line of text is a stone; the river
 * keeps to the side the text leaves free, and crosses where the page has room (`[data-reach]`).
 * Each kind of page has its own course (`courses/`), cut into reaches that meet where nobody
 * sees it: beside the window, or under the work stage.
 */
import { blog } from "./courses/blog";
import { home } from "./courses/home";
import { lost } from "./courses/lost";
import { post } from "./courses/post";
import { cell, NARROW } from "./look";
import type { PageKind } from "../page";
import type { Course, Job, Stone } from "./solve";

export interface Box extends Stone {
  x: number;
  y: number;
  height: number;
}

/** What a course is laid on. Boxes are in the coordinates of the page. */
export interface Ground {
  /** The page itself, without the copy of it that lies above while its language changes. */
  page: HTMLElement;
  width: number;
  /** Down to the footer. */
  height: number;
  /** Height of the window. */
  screen: number;
  narrow: boolean;
  box: (element: Element) => Box;
  find: (selector: string) => Box | undefined;
}

export interface ReachPlan {
  top: number;
  bottom: number;
  course: Course;
  side?: Job["side"];
  /** Ground that parts the water of this reach alone. */
  land?: Stone;
  /** Only this part of the page across, for a brook that keeps to one edge; all of it if left out. */
  across?: [number, number];
}

/** A course from the source to the mouth. */
export interface Plan {
  reaches: ReachPlan[];
  /** The stage covers the river between these, after the first reach. */
  cover?: [number, number];
  /** Where the water starts to thin out into the sea. */
  fade: [number, number];
  /** Things that part the water besides the lines of text. */
  stones?: Stone[];
}

export interface Survey {
  width: number;
  /** Height of the holder, which is the height of the page without its footer. */
  height: number;
  jobs: Job[];
  cover?: [number, number];
  fade: [number, number];
}

const COURSES: Partial<Record<PageKind, (ground: Ground) => Plan | undefined>> = {
  home,
  blog,
  post,
  "not-found": lost,
};
/** The text the river meets. */
const TEXT = ".bank, .work__head > *, [data-bank]";
/** Text that opens over the water. It has its boxes while it is closed, too. */
const AFLOAT = "[data-menu] ul";
const GRID = 8;

/** Boxes of the lines of text, not of the blocks they are set in, which are as wide as the column. */
function textStones(page: HTMLElement, home: DOMRect): Stone[] {
  const stones: Stone[] = [];
  const range = document.createRange();
  for (const block of page.querySelectorAll(TEXT)) {
    if (block.parentElement?.closest(TEXT)) continue;
    const texts = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode;
      if (!text.nodeValue?.trim() || text.parentElement?.closest(AFLOAT)) continue;
      range.selectNodeContents(text);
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
  return stones;
}

export function survey(holder: HTMLElement, kind: PageKind): Survey | undefined {
  const page = holder.parentElement!.querySelector<HTMLElement>("#content")!;
  const home = holder.getBoundingClientRect();
  const { width, height } = home;
  const narrow = width < NARROW;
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
  const plan = COURSES[kind]?.({ page, width, height, screen: innerHeight, narrow, box, find });
  if (!plan) return undefined;

  const stones = [...textStones(page, home), ...(plan.stones ?? [])];
  for (const picture of page.querySelectorAll(".research :is([data-art], figure, svg, canvas)")) {
    const { left, right, top, bottom } = box(picture);
    if (right > left) stones.push({ left, right, top, bottom });
  }
  // The links at the top of the page, where they are before it scrolls.
  for (const link of document.querySelectorAll("[data-bar] a, [data-bar] button")) {
    const r = link.getBoundingClientRect();
    if (r.width) stones.push({ left: r.left + 6, right: r.right - 6, top: 16, bottom: 40 });
  }

  const { step, line } = cell(width);
  const margin = narrow ? 420 : 330;
  const jobs = plan.reaches.map(({ top, bottom, course, side, land, across }): Job => ({
    width,
    top,
    bottom,
    course,
    side,
    stones: [...stones, ...(land ? [land] : [])].filter(
      (s) => s.bottom > top - 60 && s.top < bottom + 60,
    ),
    pads: narrow ? [11, 24] : [20, 44],
    grid: narrow ? 6 : GRID,
    across: across ?? [-margin, width + margin],
    step,
    line,
    spill: narrow ? 90 : 170,
    quick: narrow ? [46, 190] : [90, 380],
  }));
  return {
    width,
    height,
    jobs,
    cover: plan.cover,
    fade: plan.fade,
  };
}
