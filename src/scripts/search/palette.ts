/**
 * The search over any page: the water rises from below with the field on its surface, over a
 * page that pales behind it. It is a dialog of its own making and not a modal one, because the
 * letters of a title that is followed fly above it, which nothing can do above a modal dialog;
 * the page behind is inert as long as it is open.
 */
import { token } from "../art/ink";
import { jump } from "../features/scroll";
import { claimGround } from "../ground";
import { calm } from "../motion";
import { standIn } from "../stand-in";
import { Box, say } from "./box";
import { typed } from "./keys";
import { Surface } from "./surface";
import type { Finder } from "./find";

const RISE_MS = 460;
const SINK_MS = 240;
const RISE = "cubic-bezier(.16,1,.3,1)";

export class Palette {
  readonly #dialog = document.createElement("dialog");
  readonly #body: HTMLElement;
  readonly #canvas: HTMLCanvasElement;
  readonly #close: HTMLButtonElement;
  readonly #box: Box;
  #surface: Surface | undefined;
  #before: Element | null = null;
  #top = 0;
  #off = new AbortController();
  #going: Animation | undefined;

  constructor(finder: () => Promise<Finder>) {
    const dialog = this.#dialog;
    dialog.className = "find";
    dialog.dataset.lenisPrevent = "";
    dialog.setAttribute("aria-modal", "true");
    dialog.innerHTML = `<div class="find__veil"></div><div class="find__body"><div class="frame field__in"><input type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="go"><button type="button"></button></div><canvas class="surface" aria-hidden="true"></canvas><div class="find__water"><div class="frame"></div></div></div>`;
    this.#body = dialog.querySelector(".find__body")!;
    this.#canvas = dialog.querySelector("canvas")!;
    this.#close = dialog.querySelector("button")!;
    const input = dialog.querySelector("input")!;
    this.#box = new Box(input, {
      finder,
      opens: true,
      key: (x) => this.#surface?.touch(x, 7),
      follow: (row) => this.#follow(row),
      leave: () => this.#sink(),
    });
    dialog.querySelector(".find__water .frame")!.append(this.#box.element);
    this.#close.addEventListener("click", () => this.#sink());
    dialog.addEventListener("keydown", ({ key, isComposing }) => {
      if (key === "Escape" && !isComposing) this.#sink();
    });
    dialog.querySelector(".find__veil")!.addEventListener("click", () => this.#sink());
    // Only the list scrolls; a wheel or a finger elsewhere does not move the page behind.
    const hold = (event: WheelEvent | TouchEvent): void => {
      if (event.ctrlKey || ("touches" in event && event.touches.length > 1)) return; // a pinch
      const list = (event.target as Element).closest(".hits__list");
      if (!list || list.scrollHeight <= list.clientHeight) event.preventDefault();
    };
    dialog.addEventListener("wheel", hold, { passive: false });
    dialog.addEventListener("touchmove", hold, { passive: false });
  }

  get open(): boolean {
    return this.#dialog.open && !this.#going;
  }

  focus(): void {
    this.#box.input.focus({ preventScroll: true });
    this.#box.input.select();
  }

  /** Rises from the field `from`, if there is one in sight, else from below. */
  show(from?: HTMLElement): void {
    if (this.open) return;
    const dialog = this.#dialog;
    this.#finish();
    const words = say();
    const { input } = this.#box;
    dialog.lang = document.documentElement.lang;
    dialog.ariaLabel = input.ariaLabel = words.label;
    input.placeholder = words.label;
    this.#close.textContent = words.close;
    this.#before = document.activeElement;
    this.#top = scrollY;
    document.body.append(dialog);
    dialog.show();
    this.#off = new AbortController();
    this.#fit();
    input.value = typed();
    this.focus();
    const behind = [...document.body.children].filter(
      (one) => one !== dialog && !one.matches("script, [data-page-status], [inert]"),
    );
    for (const one of behind) one.toggleAttribute("inert", true);

    const { signal } = this.#off;
    signal.addEventListener("abort", () => {
      for (const one of behind) one.removeAttribute("inert");
    });
    const fit = (): void => this.#fit();
    visualViewport?.addEventListener("resize", fit, { signal });
    visualViewport?.addEventListener("scroll", fit, { signal });
    const colours = (): void => {
      this.#surface?.resize();
      claimGround("search", token("--bg"), token("--find-ground", dialog));
    };
    addEventListener("resize", () => this.#surface?.resize(), { signal });
    document.addEventListener("themechange", colours, { signal });
    this.#surface = new Surface(this.#canvas, "--find-ground");
    colours();
    void this.#box.look();
    if (calm()) return;

    const start = from
      ? from.querySelector("input")!.getBoundingClientRect().top - input.getBoundingClientRect().top
      : innerHeight * 0.42;
    this.#body.animate(
      { transform: [`translateY(${start}px)`, "none"] },
      { duration: RISE_MS, easing: RISE },
    );
    dialog.animate({ opacity: [0, 1] }, { duration: 130, easing: "ease-out" });
    // It has come up in a hurry, and settles.
    this.#surface.touch(innerWidth * 0.5, 9);
  }

  /** Keeps to what the keyboard of a phone leaves of the window. */
  #fit(): void {
    const { height = innerHeight, offsetTop = 0 } = visualViewport ?? {};
    this.#dialog.style.setProperty("--tall", `${height}px`);
    this.#dialog.style.setProperty("--off", `${offsetTop}px`);
  }

  /** Closes at once, without giving anything back: the page is another one. */
  leave(): void {
    if (this.open) this.#fade({ opacity: [1, 0] });
  }

  #sink(): void {
    if (!this.open) return;
    this.#off.abort();
    if (
      this.#before instanceof HTMLElement &&
      this.#before.isConnected &&
      (matchMedia("(hover: hover)").matches || !this.#before.matches("input"))
    )
      this.#before.focus({ preventScroll: true });
    else this.#box.input.blur();
    if (Math.abs(scrollY - this.#top) > 1) jump(this.#top);
    this.#body.animate(
      { transform: ["none", `translateY(${innerHeight * 0.3}px)`] },
      { duration: calm() ? 0 : SINK_MS, easing: "ease-in", fill: "forwards" },
    );
    this.#fade({ opacity: [1, 0] });
  }

  #fade(to: Keyframe | PropertyIndexedKeyframes): void {
    this.#off.abort();
    claimGround("search", undefined);
    this.#dialog.inert = true;
    const going = this.#dialog.animate(to as PropertyIndexedKeyframes, {
      duration: calm() ? 0 : SINK_MS,
      easing: "ease-in",
      fill: "forwards",
    });
    this.#going = going;
    going.finished.then(
      () => this.#going === going && this.#finish(),
      () => undefined,
    );
  }

  /** Puts everything away. */
  #finish(): void {
    if (!this.#dialog.open) return;
    this.#off.abort();
    this.#surface?.stop();
    this.#box.close();
    // A selection whose field goes away is one that WebKit scrolls to.
    const selection = getSelection();
    if (this.#dialog.contains(selection?.anchorNode ?? null)) selection!.removeAllRanges();
    this.#dialog.close();
    this.#dialog.remove();
    this.#going?.cancel();
    this.#going = undefined;
    for (const one of this.#body.getAnimations()) one.cancel();
    this.#dialog.inert = false;
  }

  /**
   * The link is followed by whoever follows links on this site, right after this. The title is
   * given a stand-in in the page, since that is where its letters set out from.
   */
  #follow(row: HTMLAnchorElement): void {
    const title = row.querySelector<HTMLElement>("[data-title]")!;
    const { left, top, width } = title.getBoundingClientRect();
    const { font, color, letterSpacing } = getComputedStyle(title);
    standIn(title.dataset.title!, title.textContent!, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      font,
      color,
      letterSpacing,
    });
    row.style.visibility = "hidden";
    if (Math.abs(scrollY - this.#top) > 1) jump(this.#top);
    this.leave();
  }
}
