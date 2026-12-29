/**
 * One text in the place of another: the current runs down the window once, from the left to the
 * right of every line, with the new words behind it and the old ones still ahead of it. There is
 * something to read everywhere at every moment.
 *
 * The browser holds a picture of the old words over the page (a view transition), and of nothing
 * else: the river, the salmon and the sea go on below. The picture and the new words are cut
 * along the same front, and `lines.ts` draws the water where that meets a line.
 */
import { onFrame } from "../clock";
import { calm } from "../motion";
import { blocks, pens, sheet } from "./lines";
import type { Line } from "./lines";

/** What holds words, by the name of its picture. */
const PARTS = { page: "#content", bar: ".bar__in", foot: ".foot__in" };
type Part = keyof typeof PARTS;

/** Milliseconds from the first line of the window to the last, and to cross one of them. */
const DOWN = 420;
const ACROSS = { least: 240, most: 480, perPixel: 0.42 };
/** Room beside the window, for what hangs over its edges. */
const ROOM = 80;
/** The front is a wave: its height, and pixels of the window to a radian of it. */
const SWELL = 9;
const LENGTH = 38;
/** Pixels between two points of the front. */
const STEP = 12;

const root = document.documentElement;
const partOf = (name: Part): HTMLElement => document.querySelector<HTMLElement>(PARTS[name])!;
let turns = 0;

/** The bar may be away, and of the projects on the stage one is in sight. */
function seen(element: Element): boolean {
  const panel = element.closest("[data-stage][data-on] [data-panel]");
  if (panel && panel.id !== panel.closest<HTMLElement>("[data-stage]")!.dataset.at) return false;
  return element.checkVisibility({ opacityProperty: true });
}

/** The parts that are in the window. */
const inSight = (): Part[] =>
  (Object.keys(PARTS) as Part[]).filter((name) => {
    const { top, bottom } = partOf(name).getBoundingClientRect();
    return bottom > 0 && top < innerHeight && seen(partOf(name));
  });

/** The lines of the window now, by what they say and where. */
function said(): Map<string, Line> {
  const lines = new Map<string, Line>();
  for (const name of inSight())
    for (const { element, lines: own } of blocks(partOf(name)))
      if (seen(element))
        own.forEach((line, i) => {
          const place = `${Math.round(line.left)}|${Math.round(line.top)}`;
          lines.set(`${i}|${place}|${element.textContent}`, line);
        });
  return lines;
}

/** The lines the pens follow: the new ones, and the old ones where there is nothing any more. */
function written(before: Map<string, Line>, after: Map<string, Line>): Line[] {
  const fresh = [...after].filter(([key]) => !before.has(key)).map(([, line]) => line);
  const gone = [...before].filter(([key]) => !after.has(key)).map(([, line]) => line);
  const taken = ({ left, top, width, height }: Line): boolean =>
    fresh.some(
      (line) =>
        Math.abs(line.top + line.height / 2 - top - height / 2) < line.height / 2 + 2 &&
        left < line.left + line.width &&
        left + width > line.left,
    );
  return [...fresh, ...gone.filter((line) => !taken(line))];
}

/** Runs `change`, which gives the page its other words, and shows how the water writes them. */
export async function rewrite(change: () => void): Promise<void> {
  if (calm() || !("startViewTransition" in document)) return change();
  const turn = ++turns;
  const { clientWidth: wide } = root;
  const { innerHeight: high } = window;
  const across = Math.min(ACROSS.most, Math.max(ACROSS.least, wide * ACROSS.perPixel));
  const duration = DOWN + across;
  const speed = (wide + ROOM * 2) / across;
  /** How far across the window the front is `time` after the start, at the height `y` of it. */
  const front = (y: number, time: number): number =>
    (time - (DOWN * y) / high) * speed - ROOM + SWELL * Math.sin(y / LENGTH);

  const names = inSight();
  const tops = new Map(names.map((name) => [name, partOf(name).getBoundingClientRect().top]));
  const before = said();
  root.dataset.telling = "";
  for (const name of names) partOf(name).style.viewTransitionName = name;
  const { ready, finished } = document.startViewTransition(() => {
    for (const name of names) partOf(name).style.viewTransitionName = "";
    change();
  });
  const shown = await ready.then(
    () => true,
    // It is left out where nobody would see it, or when the next one follows.
    () => false,
  );
  if (shown) {
    /** What is behind the bar is not in the picture, which lies over it. */
    const roof = seen(partOf("bar")) ? partOf("bar").getBoundingClientRect().bottom : 0;
    const [near, far] = [-ROOM, wide + ROOM];
    /**
     * The window on one side of the front, for something whose upper edge is at `top`. Out of
     * the picture's reach, behind the bar and behind that of the browser, the words are new.
     */
    const side = (way: "old" | "new", from: number, top: number, time: number): string => {
      const points: [x: number, y: number][] = [];
      for (let y = from; y < high; y += STEP) points.push([front(y, time), y]);
      points.push([front(high, time), high], [far, high]);
      if (way === "old") points.push([far, from]);
      else points.push([far, high * 2], [near, high * 2], [near, -high], [far, -high], [far, from]);
      return `polygon(${points.map(([x, y]) => `${x.toFixed(1)}px ${(y - top).toFixed(1)}px`)})`;
    };
    const cuts = names.flatMap((name) => {
      const from = name === "bar" ? 0 : roof;
      const cut = (way: "old" | "new", top: number, picture?: string): Animation =>
        (picture ? root : partOf(name)).animate(
          { clipPath: [0, duration].map((time) => side(way, from, top, time)) },
          { duration, fill: "backwards", pseudoElement: picture },
        );
      return [
        cut("old", tops.get(name)!, `::view-transition-old(${name})`),
        cut("new", partOf(name).getBoundingClientRect().top),
      ];
    });
    const lines = written(before, said());
    const to = sheet.open();
    const stop = onFrame(() => {
      const time = Number(cuts[0]!.currentTime ?? duration);
      to.clearRect(0, 0, wide, high);
      pens(to, lines, time / 1000, (line) => front(line.top + line.height / 2, time) - line.left);
    }, 4);
    await finished;
    stop();
    sheet.close();
    for (const cut of cuts) cut.cancel();
  }
  if (turn === turns) delete root.dataset.telling;
}
