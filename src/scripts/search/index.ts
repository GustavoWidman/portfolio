/**
 * The search of the posts. On the blog's first page it lies on the river: what is found is
 * written into the water under the field and the titles that drift there light up. Anywhere
 * else, and where the window is too small for that, the water rises over the page with the
 * field on its surface.
 */
import css from "../../styles/search.css?inline";
import { onPage } from "../page";
import { drift } from "../river/drift";
import { NARROW } from "../river/look";
import { language } from "../travel/pages";
import { Box } from "./box";
import { Finder } from "./find";
import { Palette } from "./palette";
import { Surface } from "./surface";
import type { Page } from "../page";
import type { IndexedPost } from "./format";

const style = document.createElement("style");
style.textContent = css;
document.head.append(style);

const finders = new Map<string, Promise<Finder>>();

/** The posts in the language of the page, fetched once and ready to be searched. */
export function texts(): Promise<Finder> {
  const lang = language();
  let coming = finders.get(lang);
  if (!coming) {
    coming = fetch(`/search.json?lang=${lang}`).then(async (response) => {
      if (!response.ok) throw new Error(`search.json: ${response.status}`);
      return Finder.read((await response.json()) as IndexedPost[]);
    });
    finders.set(lang, coming);
    coming.catch(() => finders.delete(lang));
  }
  return coming;
}

const palette = new Palette(texts);
onPage(() => palette.leave());

/** Room under the field that the results need to be read there. */
const ROOM = 300;

/** The field of this page, if it has one. */
let field: HTMLElement | undefined;

/** Whether the results fit under the field where it is. */
function fits(root: HTMLElement): boolean {
  const { top, bottom } = root.getBoundingClientRect();
  return innerWidth >= NARROW && top > 0 && innerHeight - bottom > ROOM;
}

const inSight = (root: HTMLElement): boolean => {
  const { top, bottom } = root.getBoundingClientRect();
  return top > 0 && bottom < innerHeight;
};

export function open(): void {
  if (palette.open) {
    palette.focus();
    return;
  }
  const root = field ?? document.querySelector<HTMLElement>("[data-search]") ?? undefined;
  if (root && fits(root)) {
    const input = root.querySelector("input")!;
    input.focus({ preventScroll: true });
    input.select();
  } else palette.show(root && inSight(root) ? root : undefined);
}

/** Brings the field in the page to life. */
export function mount(root: HTMLElement, page: Page): void {
  const { signal } = page;
  const input = root.querySelector("input")!;
  const line = root.querySelector<HTMLElement>(".field__line")!;
  const canvas = document.createElement("canvas");
  canvas.className = "surface";
  line.append(canvas);
  const surface = new Surface(canvas);
  const box = new Box(
    input,
    {
      finder: texts,
      opens: false,
      found: (slugs) => {
        root.toggleAttribute("data-open", box.open);
        drift.light(slugs);
      },
      key: (x) => {
        surface.touch(x, 6);
        drift.touch(x, line.getBoundingClientRect().bottom + 24);
      },
      leave: () => {
        if (!input.value && !box.open) input.blur();
        input.value = "";
        input.dispatchEvent(new Event("input"));
      },
    },
    signal,
  );
  root.append(box.element);

  const small = (): boolean => !fits(root);
  const rise = (): void => palette.show(root);
  const reach = (): void => {
    const { bottom } = root.getBoundingClientRect();
    box.element.style.setProperty("--room", `${innerHeight - bottom - 20}px`);
  };
  const start = (): void => {
    surface.touch(box.caret(), 5);
    reach();
    if (input.value) void box.look();
  };
  input.addEventListener(
    "mousedown",
    (event) => {
      if (!small()) return;
      event.preventDefault(); // the field on the risen water takes the focus instead
      rise();
    },
    { signal },
  );
  input.addEventListener("focus", () => small() || start(), { signal });
  input.addEventListener(
    "beforeinput",
    (event) => {
      if (!small()) return;
      event.preventDefault();
      rise();
    },
    { signal },
  );
  input.addEventListener(
    "blur",
    () => {
      if (!document.hasFocus()) return; // another window, not another place in this one
      box.close();
      root.removeAttribute("data-open");
      drift.light(undefined);
    },
    { signal },
  );
  addEventListener("resize", () => (surface.resize(), reach()), { signal });
  document.addEventListener("themechange", () => surface.resize(), { signal });
  signal.addEventListener("abort", () => {
    surface.stop();
    drift.light(undefined);
    if (field === root) field = undefined;
  });
  field = root;
  // The focus came before this script did.
  if (document.activeElement !== input) return;
  if (small()) rise();
  else start();
}
