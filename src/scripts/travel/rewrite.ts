/**
 * One text in the place of another: a stretch of the current runs through every line, first
 * through the ones nearest to where the visitor pressed. The old letters go under in front of it
 * and the new ones come up behind it, so a line is never empty.
 *
 * The page has its new words from the start, behind masks. The old ones lie over it as copies of
 * just the elements that held them. Everything else on the page goes on, and a picture whose
 * place has changed glides there.
 */
import { clamp, onFrame, smoothstep } from "../clock";
import { calm } from "../motion";
import { PAD, WATER, blocks, cover, pass, sheet, uncover } from "./lines";
import type { Block, Line } from "./lines";

/** What holds words. */
const PARTS = ["#content", "[data-bar]", "#contact"];
/** What moves as one, with the words in it. */
const BOXES = "[data-art], figure, pre, table, blockquote, .adopt__prompt";
/** What stands on the lower edge of its box, and goes with that when the box gets another height. */
const FOOT = "[data-foot]";

/** What a browser shows of the page behind its lower bar, under the window. */
const BELOW = 160;

/** Seconds until the current has come to the lines furthest away, and for a picture to move. */
const AWAY = 0.5;
const GLIDE = 0.55;
/** The stretch of water: its part of the window's width, and its least and greatest length. */
const STRETCH = { part: 0.4, least: 130, most: 260 };
/** Pixels it covers in a second, for each pixel of the window's width. */
const SPEED = { part: 2.3, least: 900, most: 1700 };

/** A picture or another box, and how far it was from its new place. */
interface Box {
  element: HTMLElement;
  /** The box it stands in. */
  within: Box | undefined;
  left: number;
  top: number;
  bottom: number;
  dx: number;
  dy: number;
  wait: number;
}

interface Text extends Block {
  /** What it says and where. One in a box moves with the picture there, so its box is enough. */
  key: string;
  box: Box | undefined;
  /** It stays with the window when the page is scrolled. */
  held: boolean;
}

/** The bar may be away, and of the projects on the stage one is in sight. */
function seen(element: Element): boolean {
  const panel = element.closest("[data-stage][data-on] [data-panel]");
  if (panel && panel.id !== panel.closest<HTMLElement>("[data-stage]")!.dataset.at) return false;
  return element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
}

/** The boxes of the page in their order, and the texts that are in the window. */
function read(): { boxes: Box[]; texts: Text[] } {
  const parts = PARTS.map((part) => document.querySelector<HTMLElement>(part)!);
  const boxes: Box[] = [];
  for (const element of parts.flatMap((part) => [
    ...part.querySelectorAll<HTMLElement>(`${BOXES}, ${FOOT}`),
  ])) {
    const within = boxes.findLast((box) => box.element.contains(element));
    if (within && !element.matches(FOOT)) continue;
    const { left, top, bottom } = element.getBoundingClientRect();
    boxes.push({ element, within, left, top, bottom, dx: 0, dy: 0, wait: 0 });
  }
  const texts = parts
    .filter((part) => part.getBoundingClientRect().top < innerHeight + BELOW && seen(part))
    .flatMap((part) => blocks(part, BELOW))
    .filter(({ element }) => seen(element))
    .map((block) => {
      const { element, lines } = block;
      const at = boxes.findLastIndex((box) => box.element.contains(element));
      const place = at < 0 ? [lines[0]!.left, lines[0]!.top].map(Math.round) : `box ${at}`;
      return {
        ...block,
        box: boxes[at],
        key: `${place}|${element.textContent}`,
        held: element.closest("[data-bar], [data-stage][data-on]") !== null,
      };
    });
  return { boxes, texts };
}

/**
 * Copies of texts, each where its text is now. An element looks as it does through the rules for
 * what is around it, so a copy stands in empty copies of that, which have no boxes of their own.
 */
class Copies {
  readonly #layers = [false, true].map((held) => {
    const layer = document.createElement("div");
    layer.className = "ghost";
    layer.toggleAttribute("data-held", held);
    layer.inert = true;
    layer.setAttribute("aria-hidden", "true");
    return layer;
  });
  readonly #around = new Map<Element, HTMLElement>();
  readonly #of = new Map<Text, HTMLElement>();

  constructor(texts: Text[]) {
    for (const text of texts) this.#copy(text);
  }

  #copy(text: Text): void {
    const { element, lines, held } = text;
    const { width, height } = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const copy = element.cloneNode(true) as HTMLElement;
    let opacity = Number(style.opacity);
    for (let one = element.parentElement!; one !== document.body; one = one.parentElement!)
      opacity *= Number(getComputedStyle(one).opacity);
    Object.assign(copy.style, {
      position: "absolute",
      inset: "0 auto auto 0",
      boxSizing: "border-box",
      width: `${width}px`,
      height: `${height}px`,
      margin: "0",
      opacity: String(opacity),
      transform: "none",
      translate: "none",
      transition: "none",
      animation: "none",
    });
    if (lines.length === 1 && style.whiteSpace === "normal") copy.style.whiteSpace = "nowrap";
    // What the size of the box around decides, which a copy does not have.
    const inner = [element, ...element.querySelectorAll<HTMLElement>("*")];
    [copy, ...copy.querySelectorAll<HTMLElement>("*")].forEach((one, i) => {
      const { display, fontSize, lineHeight } = getComputedStyle(inner[i]!);
      Object.assign(one.style, { display, fontSize, lineHeight });
    });
    this.#home(element.parentElement!, held).append(copy);
    this.#of.set(text, copy);
  }

  /** The copy of what is around a text, down from the layer. */
  #home(element: Element, held: boolean): HTMLElement {
    if (element === document.body) return this.#layers[Number(held)]!;
    let copy = this.#around.get(element);
    if (!copy) {
      copy = element.cloneNode(false) as HTMLElement;
      copy.dataset.around = "";
      this.#around.set(element, copy);
      this.#home(element.parentElement!, held).append(copy);
    }
    return copy;
  }

  /** Lays the copies of `texts` over the page and lets go of the others. */
  show(texts: Text[]): Block[] {
    const shown = new Set(texts);
    for (const [text, copy] of this.#of) if (!shown.has(text)) copy.remove();
    document.body.append(...this.#layers);
    const all = texts.map((text) => ({ element: this.#of.get(text)!, lines: text.lines }));
    // All are at the corner of their layer: now each goes where its first line is on the first
    // line of the text.
    const range = document.createRange();
    const places = all.map(({ element, lines }) => {
      range.selectNodeContents(element);
      const first = [...range.getClientRects()].find(
        ({ width, height }) => width >= 1 && height >= lines[0]!.size * 0.6,
      );
      return first && [lines[0]!.left - first.left, lines[0]!.top - first.top];
    });
    all.forEach(({ element }, i) => {
      const [x, y] = places[i] ?? [0, 0];
      element.style.translate = `${x}px ${y}px`;
    });
    return all;
  }

  remove(): void {
    for (const layer of this.#layers) layer.remove();
  }
}

/** Where water runs: along every line that is new, and every old one that has none in its place. */
function beds(fresh: Text[], gone: Text[]): { line: Line; text: Text }[] {
  const all = (texts: Text[]): { line: Line; text: Text }[] =>
    texts.flatMap((text) => text.lines.map((line) => ({ line, text })));
  const now = all(fresh);
  const alone = all(gone).filter(({ line: { left, top, width, height } }) => {
    const over = now.find(
      ({ line }) =>
        Math.abs(line.top + line.height / 2 - top - height / 2) < line.height / 4 &&
        left < line.left + line.width &&
        left + width > line.left,
    );
    // It runs on to the end of the longer one.
    if (over) over.line.reach = Math.max(over.line.reach ?? 0, left + width - over.line.left);
    return !over;
  });
  return [...now, ...alone];
}

/** Changes the words of the page with `change`, and shows how, from the height `from` on. */
export async function rewrite(
  change: () => void,
  from: number,
  signal: AbortSignal,
): Promise<void> {
  if (calm()) return change();
  const before = read();
  const copies = new Copies(before.texts);
  change();
  const after = read();
  const at = scrollY;

  const stays = new Set(after.texts.map(({ key }) => key));
  const stayed = new Set(before.texts.filter(({ key }) => stays.has(key)).map(({ key }) => key));
  const fresh = after.texts.filter(({ key }) => !stayed.has(key));
  const gone = before.texts.filter(({ key }) => !stayed.has(key));

  const waits = (y: number): number => (Math.abs(y - from) / innerHeight) * AWAY;
  for (const { lines } of [...fresh, ...gone])
    for (const line of lines) line.wait = waits(line.top + line.height / 2);
  const moving = after.boxes.filter((box, i) => {
    const was = before.boxes[i];
    if (before.boxes.length !== after.boxes.length || !was) return false;
    const { within, element } = box;
    // Of one that begins above the window its end is seen.
    const end = within !== undefined || was.top < 0;
    const dx = was.left - box.left - (within?.dx ?? 0);
    const dy = (end ? was.bottom - box.bottom : was.top - box.top) - (within?.dy ?? 0);
    box.wait = within?.wait ?? waits(clamp(was.top, 0, innerHeight));
    const near = Math.abs(dy) < innerHeight / 2 && was.top < innerHeight && was.bottom > 0;
    if (!near || Math.hypot(dx, dy) < 0.5 || !seen(element)) return false;
    [box.dx, box.dy] = [dx, dy];
    return true;
  });
  // A text that goes on inside a box may have another place in there.
  const were = new Map<string, Text[]>();
  for (const text of before.texts)
    if (text.box && stayed.has(text.key)) were.set(text.key, [...(were.get(text.key) ?? []), text]);
  for (const { key, box, element, lines } of after.texts) {
    const was = were.get(key)?.shift();
    if (!was || !box || getComputedStyle(element).display === "inline") continue;
    let dx = was.lines[0]!.left - lines[0]!.left;
    let dy = was.lines[0]!.top - lines[0]!.top;
    for (let one: Box | undefined = box; one; one = one.within)
      [dx, dy] = [dx - one.dx, dy - one.dy];
    if (Math.hypot(dx, dy) >= 0.5) moving.push({ ...box, element, within: box, dx, dy });
  }
  const water = beds(fresh, gone);
  const old = copies.show(gone);

  const wide = document.documentElement.clientWidth;
  const stretch = clamp(wide * STRETCH.part, STRETCH.least, STRETCH.most);
  const speed = clamp(wide * SPEED.part, SPEED.least, SPEED.most);
  /** The old letters go under at once, the new ones come up slowly. */
  const edge = { out: 22, in: stretch * 0.5 };
  /** The water of the page goes under the bar. */
  const bar = document.querySelector("[data-bar]")!;
  const roof = seen(bar) ? bar.getBoundingClientRect().bottom : 0;
  let time = 0;
  const head = ({ wait }: Line): number => (time - wait) * speed;
  const tail = (line: Line): number => head(line) - stretch * 0.4;
  const away = ({ dx, dy, wait }: Box): [number, number] => {
    const left = 1 - smoothstep(0, GLIDE, time - wait);
    return [dx * left, dy * left];
  };
  const step = (): boolean => {
    let done = true;
    for (const text of old) if (!pass(text, "out", head, edge.out)) done = false;
    for (const text of fresh) if (!pass(text, "in", tail, edge.in)) done = false;
    for (const box of moving) {
      const [x, y] = away(box);
      box.element.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
      if (x || y) done = false;
    }
    return done;
  };
  for (const text of old) cover(text, "out", edge.out);
  for (const text of fresh) cover(text, "in", edge.in);
  step();

  const to = sheet.open();
  await new Promise<void>((resolve) => {
    const end = (): void => {
      stop();
      signal.removeEventListener("abort", end);
      copies.remove();
      fresh.forEach(uncover);
      for (const { element } of moving) element.style.removeProperty("translate");
      sheet.close();
      resolve();
    };
    const stop = onFrame((_, passed) => {
      // The lines are other ones in a window of another width.
      if (document.documentElement.clientWidth !== wide) return end();
      time += passed;
      const done = step();
      to.clearRect(0, 0, innerWidth, innerHeight);
      water.forEach(({ line, text }, i) => {
        let [x, y] = [0, 0];
        for (let box = text.box; box; box = box.within) {
          const [dx, dy] = away(box);
          x += dx;
          y += dy;
        }
        const scrolled = text.held ? 0 : scrollY - at;
        const under = !bar.contains(text.element) && line.top + line.height + y - scrolled < roof;
        if (!under) run(to, line, i, head(line) - PAD, stretch, time, x, y - scrolled);
      });
      to.globalAlpha = 1;
      if (done) end();
    }, 4);
    signal.addEventListener("abort", end, { once: true });
  });
}

/** Draws the stretch of water whose head is `head` pixels along a line. */
function run(
  to: CanvasRenderingContext2D,
  line: Line,
  row: number,
  head: number,
  stretch: number,
  time: number,
  x: number,
  y: number,
): void {
  const width = Math.max(line.width, line.reach ?? 0);
  if (head < 0 || head - stretch > width) return;
  const step = line.size * 0.6;
  const middle = line.top + line.height * 0.54 + y;
  const tick = Math.floor(time * 24);
  to.font = `400 ${line.size.toFixed(1)}px "Commit Mono", monospace`;
  const last = Math.min(Math.floor(head / step), Math.floor(width / step));
  for (let cell = Math.max(0, Math.ceil((head - stretch) / step)); cell <= last; cell++) {
    const behind = (head - cell * step) / stretch;
    to.globalAlpha = (1 - behind) ** 0.8;
    to.fillText(
      WATER[(cell * 5 + row * 3 + tick * ((cell % 3) + 1)) % WATER.length]!,
      line.left + x + (cell + 0.5) * step,
      middle + Math.sin(cell * 0.7 - time * 16 + row) * line.size * 0.14,
    );
  }
}
