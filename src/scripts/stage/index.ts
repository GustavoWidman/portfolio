/**
 * The work section: one project fills the window at a time. The stage stays put while the
 * page scrolls through it, and between two projects the next one's water rises over the last
 * (`Shore`). Everything follows the scroll position, so it runs backwards too.
 *
 * With a finger one swipe turns one page (scroll snapping, only while inside the stage, since
 * on the root it would shorten every other swipe too). Without this script, or with motion
 * off, the projects are ordinary screens one below the other.
 */
import { hostArt, setShown } from "../art/art";
import { token } from "../art/ink";
import { clamp, onFrame, smoothstep } from "../clock";
import { nudge } from "../features/scroll";
import { between as blend, claimGround } from "../ground";
import { calm, onCalm } from "../motion";
import { feature } from "../page";
import { placeOf, travel } from "../travel";
import { Crossing } from "./crossing";
import { Shore } from "./shore";
import type { Page } from "../page";

/**
 * Screens of scrolling per project, and the parts of them where the next one starts to rise and
 * where it has arrived. A swipe slows down long before it ends, so with a finger the water
 * arrives before the page rests.
 */
const WHEEL = { step: 1.25, rest: 0.52, full: 1 };
const TOUCH = { step: 0.9, rest: 0.05, full: 0.86 };
const BAR = 28; // the middle of the bar at the top
/** Seconds a project is looked at before the arrow that leads on comes up. */
const LOOKED = 2;

/** Where the reader is: at a position in projects, or some pixels past (or before) the end of the stage. */
type Spot = { at: number } | { past: number } | undefined;

const root = document.documentElement;
/** A window this short (a phone on its side) cannot hold a project; they stay one below the other. */
const tall = matchMedia("(min-height: 540px)");

function start(stage: HTMLElement, { signal }: Page): void {
  const track = stage.parentElement!;
  const section = track.closest("section")!;
  const panels = [...stage.querySelectorAll<HTMLElement>("[data-panel]")];
  const names = [...stage.querySelectorAll<HTMLAnchorElement>("[data-stage-name]")];
  const row = stage.querySelector<HTMLElement>("[data-names]")!;
  const mark = stage.querySelector<HTMLElement>("[data-names-mark]")!;
  const touch = matchMedia("(pointer: coarse)").matches;
  const pace = touch ? TOUCH : WHEEL;
  const onward = stage.querySelector<HTMLElement>("[data-onward]")!;
  const rising = new Shore(stage.querySelector("[data-shore=rise]")!);
  const salmon = new Crossing();
  const first = new Shore(track.querySelector("[data-shore=in]")!);
  const last = new Shore(track.querySelector("[data-shore=out]")!);
  const ends = [first, last];
  let width = 0;
  let height = 0;
  let step = 1;
  let top = 0;
  let current = -1;
  let front = -1;
  let tints: string[] = [];
  let stop: (() => void) | undefined;

  const colours = (): void => {
    const line = token("--water");
    tints = panels.map((panel) => token("--tint", panel));
    first.colours(tints[0]!, line);
    last.colours(token("--bg"), line);
    front = -1;
  };

  /**
   * The stage is much longer than the same projects one below the other, so whenever it
   * changes size, starts or stops, the page moves under the reader. `spot` is where they were
   * just before, and `keep` takes them back there. Above the stage nothing moves.
   */
  let spot: Spot;

  const keep = (): void => {
    if (!spot) return;
    const box = track.getBoundingClientRect();
    let by = "past" in spot ? box.bottom + spot.past : 0;
    if ("at" in spot)
      by = stop
        ? box.top + spot.at * step
        : panels[Math.round(spot.at)]!.getBoundingClientRect().top;
    if (Math.abs(by) >= 1) scrollTo({ top: scrollY + by, behavior: "instant" });
  };

  const note = (): void => {
    if (stop) {
      const into = scrollY - top;
      const length = track.offsetHeight;
      if (into < -2) spot = undefined;
      else if (into > length - height / 2) spot = { past: into - length };
      else spot = { at: clamp(into / step, 0, panels.length - 1) };
      return;
    }
    const { top: above, bottom } = track.getBoundingClientRect();
    const at = panels.findIndex((panel) => panel.getBoundingClientRect().bottom > innerHeight / 2);
    spot = above > 2 ? undefined : bottom < innerHeight ? { past: -bottom } : { at };
  };

  const measure = (): void => {
    top = track.getBoundingClientRect().top + scrollY;
    if (width === stage.clientWidth && height === stage.offsetHeight) return;
    width = stage.clientWidth;
    height = stage.offsetHeight;
    // Not `innerHeight`, which changes as a phone's browser folds its bars.
    const hem = parseFloat(getComputedStyle(stage).getPropertyValue("--hem"));
    step = (height - hem) * pace.step;
    track.style.height = `${height + step * (panels.length - 1 + pace.rest * 0.5)}px`;
    rising.resize(width);
    salmon.resize(width);
    for (const shore of ends) shore.resize(width);
    track.querySelectorAll<HTMLElement>("[data-stop]").forEach((mark, i) => {
      mark.style.top = `${(i - 1) * step}px`;
    });
    point("instant");
    front = -1;
  };

  /** Puts the mark under the name of the project on stage, and the name in the middle of its row. */
  const point = (behavior: ScrollBehavior): void => {
    const link = names[current];
    if (!link) return;
    const room = parseFloat(getComputedStyle(link).paddingLeft);
    mark.style.setProperty("--x", `${link.offsetLeft + room}px`);
    mark.style.setProperty("--w", `${link.offsetWidth - room * 2}`);
    const left = link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2;
    row.scrollTo({ left, behavior });
  };

  const name = (i: number): void => {
    if (i === current) return;
    const behavior = current < 0 ? "instant" : "smooth";
    current = i;
    names.forEach((link, j) => {
      if (i === j) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    point(behavior);
    stage.dataset.at = panels[i]?.id;
  };

  /**
   * With a wheel or the keyboard the page may stop while one project is still washing over
   * another. After a moment it finishes the way it was going, so the smallest turn of the
   * wheel is enough for the next project. Never while a pointer is down, which may be holding
   * the scrollbar.
   */
  let glides = false;
  let still = 0;
  let lastY = 0;
  let back = false;
  const settle = (elapsed: number, i: number, rise: number): void => {
    const moved = scrollY - lastY;
    lastY = scrollY;
    if (Math.abs(moved) < 0.5) still += elapsed;
    else {
      still = 0;
      back = moved < 0;
    }
    if (!glides || touch || rise <= 0 || rise >= 1 || still < 0.3) return;
    still = -1.5;
    nudge(top + (back ? i + pace.rest * 0.98 : i + 1) * step);
  };

  /**
   * The stage stays put while the page scrolls, so a project looks like the end of the page.
   * The arrow says that it is not, once a project has been whole for a while.
   */
  let looked = 0;
  const lead = (elapsed: number, whole: boolean): void => {
    looked = whole ? looked + elapsed : 0;
    onward.toggleAttribute("data-shown", looked > LOOKED);
  };

  const frame = (time: number, elapsed: number): void => {
    const into = scrollY - top;
    // The bar changes ground when the edge of the water passes its middle.
    const under = into > -BAR && into < track.offsetHeight - last.height * 0.6 - BAR;
    if (!under) claimGround("stage", undefined);
    // The stops outside the first and the last project let a swipe leave; past them nothing snaps.
    root.toggleAttribute("data-walk", touch && into > 4 - step && into < step * panels.length - 4);
    note();
    if (into < -height * 1.3 || into > track.offsetHeight + height * 0.3) {
      lead(elapsed, false);
      return;
    }
    for (const shore of ends) shore.draw(time);

    const at = clamp(into / step, 0, panels.length - 1);
    const i = Math.min(Math.floor(at), panels.length - 2);
    const rise = clamp((at - i - pace.rest) / (pace.full - pace.rest));
    settle(elapsed, i, rise);
    const pinned = into > -4 && into < track.offsetHeight - height + 4;
    lead(elapsed, pinned && (rise <= 0 || rise >= 1));
    const band = rising.height;
    const line = Math.round((height + band) * (1 - rise)); // where the next ground starts being whole
    name(rise > 0.5 ? i + 1 : i);
    panels.forEach((panel, j) => {
      const arrived = j === 0 ? smoothstep(-0.75, -0.1, into / height) : 1;
      const shown =
        j === i
          ? arrived - smoothstep(0.35, 1, rise)
          : j === i + 1
            ? smoothstep(0.1, 0.95, rise)
            : 0;
      setShown(panel, shown);
      const cut =
        j === i && rise < 1
          ? `inset(0 0 ${Math.max(0, height - line)}px 0)`
          : j === i + 1 && rise > 0
            ? `inset(${Math.max(0, line)}px 0 0 0)`
            : "inset(100% 0 0 0)";
      if (panel.style.clipPath !== cut) panel.style.clipPath = cut;
    });
    if (under) {
      // The ends of the window change with the water: the lower one as it comes in, the upper
      // one as it arrives.
      const [low, high] = [tints[i]!, tints[i + 1]!];
      const top = blend(low, high, smoothstep(height * 0.34, -band * 0.4, line));
      claimGround("stage", top, blend(low, high, smoothstep(0.01, 0.2, rise)));
    }
    const between = rise > 0 && rise < 1;
    rising.canvas.style.visibility = between ? "visible" : "hidden";
    if (between) {
      if (front !== i) {
        rising.colours(tints[i + 1]!, token("--water"));
        front = i;
      }
      rising.canvas.style.transform = `translate3d(0, ${line - band}px, 0)`;
      salmon.swim(i, rise, rising, time, elapsed);
      rising.draw(time, salmon);
    }
  };

  /**
   * The browser goes to the target of a link by itself, and leaves room for the bar above
   * it. A project fills the window, and the work begins with the first one.
   */
  const aim = (): void => {
    const above = section.getBoundingClientRect().top - track.getBoundingClientRect().top;
    section.style.scrollMarginTop = stop ? `${above}px` : "";
    for (const panel of panels) panel.style.scrollMarginTop = stop ? "0" : "";
  };

  const sync = (): void => {
    const off = calm() || !tall.matches;
    stage.toggleAttribute("data-on", !off);
    track.toggleAttribute("data-on", !off);
    if (off) {
      stop?.();
      stop = undefined;
      width = height = 0;
      track.style.height = "";
      root.removeAttribute("data-walk");
      claimGround("stage", undefined);
      for (const panel of panels) {
        panel.style.clipPath = "";
        setShown(panel, 1);
      }
      aim();
      keep();
      return;
    }
    measure();
    colours();
    stop ??= onFrame(frame, 1, signal);
    aim();
    keep();
  };

  sync();
  onCalm(sync, signal);
  tall.addEventListener("change", sync, { signal });
  addEventListener("scroll", () => stop || note(), { passive: true, signal });
  const fit = (): void => {
    if (!stop) return;
    const was = { top, width, height };
    measure();
    // Taking the page anywhere ends the swipe that is under way, so only for a real change.
    if (Math.abs(top - was.top) < 1 && width === was.width && height === was.height) return;
    aim();
    keep();
  };
  addEventListener("resize", fit, { signal });
  const size = new ResizeObserver(fit);
  size.observe(document.body);
  signal.addEventListener(
    "abort",
    () => {
      size.disconnect();
      root.removeAttribute("data-walk");
      claimGround("stage", undefined);
    },
    { once: true },
  );
  document.addEventListener("themechange", colours, { signal });
  // The names of the other language do not say which project is on stage, and the text above it
  // is longer or shorter. The reader was held in place already.
  const translated = (): void => {
    current = -1;
    if (stop) measure();
    note();
  };
  document.addEventListener("languagechange", translated, { signal });
  for (const type of ["wheel", "keydown"])
    addEventListener(type, () => (glides = true), { passive: true, signal });
  addEventListener("pointerdown", () => (glides = false), { signal });

  onward.addEventListener(
    "click",
    () => {
      const next = panels[current + 1] ?? track.nextElementSibling;
      if (next instanceof HTMLElement) void travel(placeOf(next));
    },
    { signal },
  );

  const rest = (panel: HTMLElement): number => top + panels.indexOf(panel) * step + 1;
  const answers = (target: HTMLElement, panel: HTMLElement): void =>
    target.addEventListener("whereis", (event) => {
      if (!stop || event.target !== target) return;
      event.preventDefault();
      (event as CustomEvent<{ top: number }>).detail.top = rest(panel);
    });
  // Links to the work, or to a project from its name in the index or from elsewhere, land where it rests.
  answers(section, panels[0]!);
  for (const panel of panels) {
    answers(panel, panel);
    // Tabbing into a project that is not on stage brings it there.
    panel.addEventListener("focusin", () => {
      if (stop && panels[current] !== panel) nudge(rest(panel));
    });
  }
  // Find in page selects what it finds, which may be on a project that is not on stage.
  document.addEventListener(
    "selectionchange",
    () => {
      const selection = getSelection();
      if (!stop || !selection || selection.isCollapsed) return;
      const panel = panels.find((one) => one.contains(selection.anchorNode));
      if (panel && panels[current] !== panel) nudge(rest(panel));
    },
    { signal },
  );

  /**
   * A link straight to a project (`/#norn`) opens on it; the browser would stop at the
   * section. Only the first time: going back to an entry of the history, or reloading it,
   * returns to where the visitor left it. That place is kept in the entry, because the
   * browser restores a scroll position before the stage has its length.
   */
  const arrive = (): void => {
    const entry = history.state as { seen?: boolean; spot?: Spot } | null;
    if (!entry?.seen) {
      history.replaceState({ ...entry, seen: true }, "");
      const linked = panels.findIndex(
        (panel, i) =>
          location.hash === `#${panel.id}` || (!i && location.hash === `#${section.id}`),
      );
      spot = linked < 0 ? undefined : { at: linked + 1 / step };
    } else if (entry.spot) spot = entry.spot;
    else return;
    if (stop) keep();
  };
  arrive();
  addEventListener(
    "hashchange",
    () => {
      if (!(history.state as { seen?: boolean } | null)?.seen) arrive();
    },
    { signal },
  );
  addEventListener(
    "pagehide",
    () => {
      note();
      history.replaceState({ ...(history.state as object | null), seen: true, spot }, "");
    },
    { signal },
  );
}

feature("[data-stage]", start);
feature("[data-art]", (_, { signal }) => hostArt(signal));
