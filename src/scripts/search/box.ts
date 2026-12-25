/**
 * A field and the list of what it finds, as a combobox: the focus stays in the field while the
 * arrows choose a row. The first row is chosen from the start, and a `~` in salmon lies beside
 * the chosen one. A row that stays in the list keeps its element, so only what is new is
 * written and nothing blinks.
 */
import { search as en } from "../../i18n/en/search";
import { search as pt } from "../../i18n/pt/search";
import { calm } from "../motion";
import { language } from "../travel/pages";
import { keep } from "./keys";
import type { Finder, Found, Piece, Result } from "./find";

export const say = (): typeof pt.search => (language() === "pt" ? pt : en).search;

/** Rows that are shown at most, and how many of the newest before anything is typed. */
const MOST = 8;
const NEWEST = 5;

let boxes = 0;

const make = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  name: string,
): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.className = name;
  return element;
};

/** Milliseconds in which the current writes a row, and by which each row is later than the one above. */
const WRITE = 150;
const LATER = 12;

/** The current runs along both lines of a row and leaves the words behind it. */
function write(row: HTMLElement, i: number): void {
  if (calm()) return;
  const timing = { duration: WRITE, delay: i * LATER, fill: "backwards" as const };
  for (const part of row.children)
    part.animate({ clipPath: ["inset(-4px 100% -4px 0)", "inset(-4px 0)"] }, timing);
  const run = [
    { transform: "none", opacity: 1 },
    { opacity: 1, offset: 0.7 },
    { transform: `translateX(${row.clientWidth}px)`, opacity: 0 },
  ];
  for (const pseudoElement of ["::before", "::after"])
    row.animate(run, { ...timing, pseudoElement });
}

function fill(to: HTMLElement, pieces: Piece[]): void {
  to.replaceChildren(
    ...pieces.map(({ text, mark }) => {
      if (!mark) return text;
      const lit = document.createElement("mark");
      lit.textContent = text;
      return lit;
    }),
  );
}

interface Hooks {
  finder: () => Promise<Finder>;
  /** Called with every change of what is found; without it nothing is looked for. */
  found?: (slugs: ReadonlySet<string> | undefined) => void;
  /** A character was typed or taken away, this far from the left of the window. */
  key?: (x: number) => void;
  /** A row is followed, in this window. */
  follow?: (row: HTMLAnchorElement) => void;
  /** Escape was pressed with nothing left to close. */
  leave: () => void;
  /** Whether the newest posts show before anything is typed. */
  opens: boolean;
}

export class Box {
  readonly input: HTMLInputElement;
  /** The line above the rows and the rows. */
  readonly element = make("div", "hits");
  readonly #say = make("p", "hits__say");
  readonly #list = make("div", "hits__list");
  readonly #mark = make("span", "hits__mark");
  readonly #status = make("p", "visually-hidden");
  readonly #hooks: Hooks;
  readonly #name = `hits-${++boxes}`;
  #rows: HTMLAnchorElement[] = [];
  #chosen = 0;
  #turn = 0;
  #ruler: CanvasRenderingContext2D | undefined;

  constructor(input: HTMLInputElement, hooks: Hooks, signal?: AbortSignal) {
    this.input = input;
    this.#hooks = hooks;
    const on = { signal };
    this.#list.id = this.#name;
    this.#list.role = "listbox";
    this.#mark.textContent = "~";
    this.#mark.ariaHidden = "true";
    this.#status.role = "status";
    this.element.append(this.#say, this.#list, this.#status);
    this.element.hidden = true;
    input.setAttribute("aria-controls", this.#name);

    input.addEventListener(
      "input",
      () => {
        keep(input.value);
        hooks.key?.(this.caret());
        void this.look();
      },
      on,
    );
    input.addEventListener("keydown", (event) => this.#key(event), on);
    this.#list.addEventListener(
      "pointermove",
      (event) => {
        const row = (event.target as Element).closest("a");
        if (row && event.pointerType !== "touch" && (event.movementX || event.movementY))
          this.#choose(this.#rows.indexOf(row));
      },
      on,
    );
    // A press on a row does not take the focus out of the field.
    this.element.addEventListener("mousedown", (event) => event.preventDefault(), on);
    this.#list.addEventListener(
      "click",
      (event) => {
        const row = (event.target as Element).closest("a");
        if (!row || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        hooks.follow?.(row);
      },
      on,
    );
  }

  get open(): boolean {
    return !this.element.hidden;
  }

  /** Where the caret is, from the left of the window. */
  caret(): number {
    const { input } = this;
    const style = getComputedStyle(input);
    this.#ruler ??= document.createElement("canvas").getContext("2d")!;
    this.#ruler.font = style.font;
    const before = input.value.slice(0, input.selectionEnd ?? undefined);
    const width =
      this.#ruler.measureText(before).width +
      before.length * (parseFloat(style.letterSpacing) || 0);
    const { left, right } = input.getBoundingClientRect();
    return Math.min(right, left + width - input.scrollLeft);
  }

  /** Looks for what is typed and shows it, in this frame if the texts are there. */
  async look(): Promise<void> {
    const mine = ++this.#turn;
    const words = say();
    this.#list.ariaLabel = words.results;
    let finder: Finder;
    try {
      const coming = this.#hooks.finder();
      finder = ready.get(coming) ?? (await coming);
      ready.set(coming, finder);
    } catch {
      if (mine !== this.#turn) return;
      this.#show([], words.failed);
      this.#status.textContent = words.failed;
      return;
    }
    if (mine !== this.#turn) return;
    const query = this.input.value.trim();
    if (!query) {
      if (this.#hooks.opens) this.#show(finder.newest(NEWEST), words.newest);
      else this.close();
      this.#hooks.found?.(undefined);
      return;
    }
    const { results, loose }: Found = finder.find(this.input.value, MOST);
    this.#show(results, loose ? (results.length ? words.closest : words.nothing) : "");
    this.#hooks.found?.(new Set(loose ? [] : results.map(({ slug }) => slug)));
    this.#status.textContent = loose ? this.#say.textContent : words.found(results.length);
  }

  close(): void {
    this.#turn++;
    this.element.hidden = true;
    this.input.ariaExpanded = "false";
    this.input.removeAttribute("aria-activedescendant");
    this.#list.replaceChildren();
    this.#rows = [];
    this.#status.textContent = "";
  }

  #show(results: Result[], above: string): void {
    const before = this.#rows;
    const first = !this.open || !before.length;
    const known = new Map(before.map((row) => [row.dataset.slug!, row]));
    this.element.hidden = false;
    this.#say.textContent = above;
    this.#say.hidden = !above;
    this.#rows = results.map((result, i) => this.#row(result, i, known.get(result.slug)));
    this.#list.replaceChildren(this.#mark, ...this.#rows);
    this.input.ariaExpanded = String(this.#rows.length > 0);
    this.#list.scrollTop = 0;
    this.#mark.style.transition = first ? "none" : "";
    this.#mark.hidden = !this.#rows.length;
    this.#choose(0);
    // A row that kept its place is left alone: it may be the one that is being read.
    this.#rows.forEach((row, i) => row !== before[i] && write(row, i));
  }

  #row(result: Result, i: number, old: HTMLAnchorElement | undefined): HTMLAnchorElement {
    const { slug, id, title, heading, around, date } = result;
    const row = old ?? make("a", "hit");
    if (!old) {
      row.dataset.slug = slug;
      row.role = "option";
      row.tabIndex = -1;
      row.append(make("span", "hit__title"), make("span", "hit__date"), make("span", "hit__where"));
    }
    row.id = `${this.#name}-${i}`;
    const blog = document.documentElement.dataset.host === "main" ? "/blog/" : "/";
    row.href = `${blog}${slug}${id && `#${encodeURIComponent(id)}`}`;
    const [name, day, where] = row.children as unknown as HTMLElement[];
    // The title flies to its place in the post, and is found by this (`travel/`).
    name!.dataset.title = slug;
    fill(name!, title);
    day!.textContent = date;
    const under = make("b", "");
    fill(under, heading);
    fill(where!, around);
    if (heading.length) where!.prepend(under, " ");
    return row;
  }

  #choose(i: number): void {
    const row = this.#rows[i];
    this.#chosen = i;
    this.#rows.forEach((one, k) => (one.ariaSelected = String(k === i)));
    if (!row) {
      this.input.removeAttribute("aria-activedescendant");
      return;
    }
    this.input.setAttribute("aria-activedescendant", row.id);
    this.#mark.style.transform = `translateY(${row.offsetTop}px)`;
    // The list scrolls by itself, never the page.
    const { scrollTop, clientHeight } = this.#list;
    const end = row.offsetTop + row.offsetHeight;
    if (row.offsetTop < scrollTop) this.#list.scrollTop = i ? row.offsetTop : 0;
    else if (end > scrollTop + clientHeight) this.#list.scrollTop = end - clientHeight;
  }

  #key(event: KeyboardEvent): void {
    const { key, metaKey, ctrlKey, isComposing } = event;
    if (isComposing) return;
    const count = this.#rows.length;
    const steps: Record<string, number> = {
      ArrowDown: this.#chosen + 1,
      ArrowUp: this.#chosen - 1,
      PageDown: Math.min(count - 1, this.#chosen + 4),
      PageUp: Math.max(0, this.#chosen - 4),
    };
    const next = steps[key];
    if (next !== undefined && !metaKey && !ctrlKey) {
      event.preventDefault();
      if (count) this.#choose((next + count) % count);
      else if (!this.open) void this.look();
    } else if (key === "Enter") {
      event.preventDefault();
      const row = this.#rows[this.#chosen];
      if (row && (metaKey || ctrlKey)) window.open(row.href, "_blank", "noopener");
      else row?.click();
    } else if (key === "Escape") {
      event.preventDefault();
      this.#hooks.leave();
    }
  }
}

const ready = new WeakMap<Promise<Finder>, Finder>();
