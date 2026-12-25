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
import { scrollToTarget } from "../features/scroll";
import { claimGround } from "../ground";
import { calm, onCalm } from "../motion";
import { Crossing } from "./crossing";
import { Shore } from "./shore";

/** Screens of scrolling per project, and the part of them where it rests. */
const WHEEL = { step: 1.25, rest: 0.52 };
const TOUCH = { step: 0.9, rest: 0.12 };
const BAR = 28; // the middle of the bar at the top

/** Where the reader is: at a position in projects, or some pixels past (or before) the end of the stage. */
type Spot = { at: number } | { past: number } | undefined;

const root = document.documentElement;
/** A window this short (a phone on its side) cannot hold a project; they stay one below the other. */
const tall = matchMedia("(min-height: 540px)");

function start(stage: HTMLElement): void {
  const track = stage.parentElement!;
  const section = track.closest("section")!;
  const panels = [...stage.querySelectorAll<HTMLElement>("[data-panel]")];
  const names = [...stage.querySelectorAll<HTMLAnchorElement>("[data-stage-name]")];
  const index = names[0]?.closest<HTMLElement>("[data-stage-index]");
  const touch = matchMedia("(pointer: coarse)").matches;
  const pace = touch ? TOUCH : WHEEL;
  const rising = new Shore(stage.querySelector("[data-shore=rise]")!);
  const salmon = new Crossing();
  const first = new Shore(track.querySelector("[data-shore=in]")!);
  const last = new Shore(track.querySelector("[data-shore=out]")!);
  const ends = [first, last];
  const canvas = stage.querySelector<HTMLElement>("[data-shore=rise]")!;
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
    salmon.colours();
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
    front = -1;
  };

  const name = (i: number): void => {
    if (i === current) return;
    current = i;
    names.forEach((link, j) => {
      if (i === j) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    const link = names[i];
    if (index && link)
      index.scrollTo({ left: link.offsetLeft - index.clientWidth * 0.3, behavior: "smooth" });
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
    scrollToTarget(top + (back ? i + pace.rest * 0.98 : i + 1) * step);
  };

  const frame = (time: number, elapsed: number): void => {
    const into = scrollY - top;
    // The bar changes ground when the edge of the water passes its middle.
    const under = into > -BAR && into < track.offsetHeight - last.height * 0.6 - BAR;
    if (!under) claimGround("stage", undefined);
    // The stops outside the first and the last project let a swipe leave; past them nothing snaps.
    root.toggleAttribute("data-walk", touch && into > 4 - step && into < step * panels.length - 4);
    note();
    if (into < -height * 1.3 || into > track.offsetHeight + height * 0.3) return;
    for (const shore of ends) shore.draw(time);

    const at = clamp(into / step, 0, panels.length - 1);
    const i = Math.min(Math.floor(at), panels.length - 2);
    const rise = clamp((at - i - pace.rest) / (1 - pace.rest));
    settle(elapsed, i, rise);
    const band = rising.height;
    const line = Math.round((height + band) * (1 - rise)); // where the next ground starts being whole
    name(at - i > (1 + pace.rest) / 2 ? i + 1 : i);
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
      panel.style.setProperty("--shown", shown.toFixed(3));
    });
    if (under) claimGround("stage", line < BAR ? tints[i + 1] : tints[i]);
    const between = rise > 0 && rise < 1;
    canvas.style.visibility = between ? "visible" : "hidden";
    if (between) {
      if (front !== i) {
        rising.colours(tints[i + 1]!, token("--water"));
        front = i;
      }
      canvas.style.transform = `translate3d(0, ${line - band}px, 0)`;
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
    stop ??= onFrame(frame, 1);
    aim();
    keep();
  };

  sync();
  onCalm(sync);
  tall.addEventListener("change", sync);
  addEventListener("scroll", () => stop || note(), { passive: true });
  const fit = (): void => {
    if (!stop) return;
    const was = { top, width, height };
    measure();
    // Taking the page anywhere ends the swipe that is under way, so only for a real change.
    if (Math.abs(top - was.top) < 1 && width === was.width && height === was.height) return;
    aim();
    keep();
  };
  addEventListener("resize", fit);
  new ResizeObserver(fit).observe(document.body);
  document.addEventListener("themechange", colours);
  for (const type of ["wheel", "keydown"])
    addEventListener(type, () => (glides = true), { passive: true });
  addEventListener("pointerdown", () => (glides = false));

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
      if (stop && panels[current] !== panel) scrollToTarget(rest(panel));
    });
  }
  // Find in page selects what it finds, which may be on a project that is not on stage.
  document.addEventListener("selectionchange", () => {
    const selection = getSelection();
    if (!stop || !selection || selection.isCollapsed) return;
    const panel = panels.find((one) => one.contains(selection.anchorNode));
    if (panel && panels[current] !== panel) scrollToTarget(rest(panel));
  });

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
  addEventListener("hashchange", () => {
    if (!(history.state as { seen?: boolean } | null)?.seen) arrive();
  });
  addEventListener("pagehide", () => {
    note();
    history.replaceState({ ...(history.state as object | null), seen: true, spot }, "");
  });
}

const stage = document.querySelector<HTMLElement>("[data-stage]");
if (stage) start(stage);
hostArt();
