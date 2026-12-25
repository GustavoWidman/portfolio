/**
 * A title that is on both pages goes from its place on one to its place on the other, letter
 * by letter, as if the current carried them. They leave the page as soon as the visitor does
 * and float where they were until the next page is there.
 */
import { onFrame } from "../clock";

export interface Letters {
  slug: string;
  text: string;
  size: number;
  places: { x: number; y: number }[];
  layer: HTMLElement;
  /** Seconds they have been afloat. */
  time: number;
  stop(): void;
}

const TRIP_MS = 640;
const LAG_MS = 8;

const bob = (i: number, time: number): number =>
  Math.sin(i * 0.55 + time * 5.2) * 5 * Math.min(1, time * 3);

function each(element: HTMLElement, visit: (range: Range, char: string) => void): void {
  const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (texts.nextNode()) {
    const node = texts.currentNode;
    const text = node.nodeValue ?? "";
    for (let i = 0; i < text.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      visit(range, text[i]!);
    }
  }
}

/** A letter for each one of `element`, over its place in the window. */
function copy(element: HTMLElement): {
  layer: HTMLElement;
  places: Letters["places"];
  size: number;
} {
  const style = getComputedStyle(element);
  const layer = document.createElement("div");
  layer.className = "letters";
  layer.setAttribute("aria-hidden", "true");
  layer.style.font = style.font;
  layer.style.color = style.color;
  const places: Letters["places"] = [];
  each(element, (range, char) => {
    const { left, top, height } = range.getBoundingClientRect();
    places.push({ x: left, y: top });
    const letter = document.createElement("span");
    letter.textContent = char;
    letter.style.lineHeight = `${height}px`;
    letter.style.transform = `translate(${left}px,${top}px)`;
    layer.append(letter);
  });
  return { layer, places, size: parseFloat(style.fontSize) };
}

const float = (letters: HTMLElement, places: Letters["places"], time: number): void => {
  places.forEach(({ x, y }, i) => {
    (letters.children[i] as HTMLElement).style.transform =
      `translate(${x}px,${y + bob(i, time)}px)`;
  });
};

/** Takes the title off the page. */
export function lift(element: HTMLElement, slug: string): Letters {
  const { layer, places, size } = copy(element);
  document.body.append(layer);
  element.style.visibility = "hidden";
  const letters: Letters = {
    slug,
    text: element.textContent ?? "",
    size,
    places,
    layer,
    time: 0,
    stop: () => {},
  };
  letters.stop = onFrame((_, step) => {
    letters.time += step;
    float(layer, places, letters.time);
  }, 4);
  return letters;
}

/** They have nowhere to go. */
export function drop({ layer, stop }: Letters): void {
  stop();
  layer
    .animate({ opacity: [1, 0] }, { duration: 160, fill: "forwards" })
    .finished.finally(() => layer.remove());
}

/** Lets `letters` travel to `to`, which says the same and is already in its place. */
export async function carry(letters: Letters, to: HTMLElement, signal: AbortSignal): Promise<void> {
  letters.stop();
  letters.layer.remove();
  const { layer, places, size } = copy(to);
  const scale = letters.size / size;
  const trips = places.map(({ x, y }, i) => {
    const from = letters.places[i] ?? { x, y };
    const start = from.y + bob(i, letters.time);
    const [dx, dy] = [from.x - x, start - y];
    return layer.children[i]!.animate(
      [
        { transform: `translate(${from.x}px,${start}px) scale(${scale})` },
        {
          transform: `translate(${x + dx * 0.34}px,${y + dy * 0.4 + Math.sin(i * 0.7) * 10}px) scale(${1 + (scale - 1) * 0.4})`,
          offset: 0.45,
        },
        { transform: `translate(${x}px,${y}px)` },
      ],
      {
        duration: TRIP_MS,
        delay: Math.min(i * LAG_MS, 300),
        easing: "cubic-bezier(.35,.1,.2,1)",
        fill: "both",
      },
    );
  });
  document.body.append(layer);
  to.style.visibility = "hidden";
  const end = (): void => {
    to.style.removeProperty("visibility");
    layer.remove();
  };
  signal.addEventListener("abort", end, { once: true });
  await Promise.allSettled(trips.map((trip) => trip.finished));
  signal.removeEventListener("abort", end);
  end();
}
