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
import { pace as sparing } from "../art/pace";
import { clamp, mix, onFrame, smoothstep } from "../clock";
import { nudge } from "../features/scroll";
import { between as blend, claimGround } from "../ground";
import { calm, onCalm } from "../motion";
import { feature } from "../page";
import { placeOf, travel } from "../travel";
import { Crossing } from "./crossing";
import { Glide } from "./glide";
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
/**
 * In a narrow window the next project's water already stands at the foot of the last one: how much
 * of it shows, the size of the name that lies in it, how high the swell runs there, and how far
 * the water is lifted now and then.
 */
const WAITS = { depth: 54, name: 21, might: 0.2, lift: 9 };

/** Where the reader is: at a position in projects, or some pixels past (or before) the end of the stage. */
type Spot = { at: number } | { past: number } | undefined;

const root = document.documentElement;
/** A window this short (a phone on its side) cannot hold a project; they stay one below the other. */
const tall = matchMedia("(min-height: 540px)");
const narrow = matchMedia("(max-width: 720px)");

/** Now and then the water that waits laps a little higher: 0 to 1, `time` since the first. */
function lapping(time: number): number {
  const into = time % 5;
  return time > 0 && into < 1.5 ? Math.sin((into / 1.5) * Math.PI) ** 2 : 0;
}

function start(stage: HTMLElement, { signal }: Page): void {
  const track = stage.parentElement!;
  const section = track.closest("section")!;
  const panels = [...stage.querySelectorAll<HTMLElement>("[data-panel]")];
  const names = [...stage.querySelectorAll<HTMLAnchorElement>("[data-stage-name]")];
  const mark = stage.querySelector<HTMLElement>("[data-names-mark]")!;
  const touch = matchMedia("(pointer: coarse)").matches;
  let pace = touch ? TOUCH : WHEEL;
  const onward = stage.querySelector<HTMLElement>("[data-onward]")!;
  /** The name of the next project, which rides on its water and grows into the title. */
  const rider = stage.querySelector<HTMLElement>("[data-rider]")!;
  const after = track.nextElementSibling?.querySelector("h3");
  const pages = panels.map((panel) => panel.querySelector<HTMLElement>(".panel__in")!);
  const titles = panels.map((panel) => panel.querySelector<HTMLElement>(".panel__name")!);
  const rising = new Shore(stage.querySelector("[data-shore=rise]")!);
  const salmon = new Crossing();
  const first = new Shore(track.querySelector("[data-shore=in]")!);
  const last = new Shore(track.querySelector("[data-shore=out]")!);
  const ends = [first, last];
  let width = 0;
  let height = 0;
  let step = 1;
  let top = 0;
  /** Height of the part of the window that no bar of the browser covers. */
  let sill = 0;
  /** Where the name of a project stands, its size, and how wide the one that rides is at that size. */
  let title = { x: 0, y: 0, size: 1 };
  let long = 0;
  let current = -1;
  let front = -1;
  const hues = panels.map((panel) => token("--hue", panel));
  /** The ground of every project, as `home.css` mixes it, whatever light a panel is in. */
  let tints: string[] = [];
  let stop: (() => void) | undefined;

  const colours = (): void => {
    const line = token("--water");
    // After the last project comes the ground of the page.
    const [lightness, chroma] = [token("--tint-l"), token("--tint-c")];
    tints = [...hues.map((hue) => `oklch(${lightness} ${chroma} ${hue})`), token("--bg")];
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
  const glide = new Glide();

  const keep = (): void => {
    if (!spot) return;
    const box = track.getBoundingClientRect();
    let by = "past" in spot ? box.bottom + spot.past : 0;
    if ("at" in spot)
      by = stop
        ? box.top + spot.at * step
        : panels[Math.round(spot.at)]!.getBoundingClientRect().top;
    if (Math.abs(by) < 1) return;
    glide.reset();
    scrollTo({ top: scrollY + by, behavior: "instant" });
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
    pace = touch ? TOUCH : narrow.matches ? { ...WHEEL, full: TOUCH.full } : WHEEL;
    step = (height - hem) * pace.step;
    sill = narrow.matches ? pages[0]!.offsetHeight : 0;
    title = {
      x: titles[0]!.offsetLeft,
      y: titles[0]!.offsetTop,
      size: parseFloat(getComputedStyle(titles[0]!).fontSize),
    };
    track.style.height = `${height + step * (panels.length - 1 + pace.rest * 0.5)}px`;
    rising.resize(width);
    salmon.resize(width);
    for (const shore of ends) shore.resize(width);
    track.querySelectorAll<HTMLElement>("[data-stop]").forEach((mark, i) => {
      mark.style.top = `${(i - 1) * step}px`;
    });
    point();
    rider.dataset.rider = "";
    front = -1;
  };

  /** Puts the mark under the name of the project on stage. */
  const point = (): void => {
    const link = names[current];
    if (!link) return;
    const room = parseFloat(getComputedStyle(link).paddingLeft);
    mark.style.setProperty("--x", `${link.offsetLeft + room}px`);
    mark.style.setProperty("--w", `${link.offsetWidth - room * 2}`);
  };

  const name = (i: number): void => {
    if (i === current) return;
    current = i;
    names.forEach((link, j) => {
      if (i === j) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    point();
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
  const settle = (elapsed: number, i: number, share: number): void => {
    const moved = scrollY - lastY;
    lastY = scrollY;
    if (Math.abs(moved) < 0.5) still += elapsed;
    else {
      still = 0;
      back = moved < 0;
    }
    if (!glides || touch || share <= pace.rest || share >= 0.995 || still < 0.3) return;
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

  /**
   * Puts the name of project `j` in its water, whose edge lies at `line`: as deep as the water
   * that waits at `low`, or as far on the way to the title as `rise`. Returns where it ends.
   */
  const ride = (j: number, rise: number, low: number, line: number, time: number): number => {
    const { size } = title;
    const scale = mix(WAITS.name / size, 1, rise);
    const rest = low - rising.height + rising.level + (WAITS.depth - WAITS.name) / 2 + 2;
    const bob = rising.surface(60, time, 1) - rising.surface(60, time, 1, 0);
    const y = mix(rest + bob * 0.6, title.y, rise);
    const x = title.x + 0.05 * size * (1 - scale);
    const name = panels[j]?.id ?? after?.textContent ?? "";
    if (rider.dataset.rider !== name) {
      rider.dataset.rider = rider.textContent = name;
      long = rider.offsetWidth;
    }
    rider.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
    const from = rising.height - line;
    rising.clear.set([x - 6, y + from - 2, x + long * scale + 8, y + from + size * scale * 1.1]);
    return y + size * scale * 1.15;
  };

  const worth = sparing();
  const frame = (time: number, elapsed: number): void => {
    const told = scrollY - top;
    // The stops outside the first and the last project let a swipe leave; past them nothing snaps.
    const walks = touch && told > 4 - step && told < step * panels.length - 4;
    root.toggleAttribute("data-walk", walks);
    const into = touch ? glide.read(told, elapsed, walks ? step : 0) : told;
    // The bar changes ground when the edge of the water passes its middle.
    const tail = sill ? height - sill + WAITS.depth : last.height * 0.6;
    const under = into > -BAR && into < track.offsetHeight - tail - BAR;
    if (!under) claimGround("stage", undefined);
    note();
    if (into < -height * 1.3 || into > track.offsetHeight + height * 0.3) {
      lead(elapsed, false);
      return;
    }
    for (const shore of ends) shore.draw(time);

    const at = clamp(into / step, 0, panels.length - 1);
    const i = Math.min(Math.floor(at), panels.length - 2);
    const share = at - i;
    const rise = clamp((share - pace.rest) / (pace.full - pace.rest));
    settle(elapsed, i, share);
    const pinned = into > -4 && into < track.offsetHeight - height + 4;
    lead(elapsed, pinned && (rise <= 0 || rise >= 1));
    const band = rising.height;
    // In a narrow window the water of the one after comes in as soon as the next one is up.
    const waits = sill > 0 && rise >= 1;
    const j = waits ? i + 1 : i; // the one that this water washes over
    // Where the next ground starts being whole: before it moves, and now.
    const lifted = WAITS.lift * lapping(looked - LOOKED);
    const low = sill ? sill - WAITS.depth - lifted + band - rising.level : height + band;
    const come = smoothstep(pace.full, 1, share);
    const line = waits ? mix(height, low, come) : mix(low, 0, rise);
    name(rise > 0.5 ? i + 1 : i);
    panels.forEach((panel, k) => {
      const arrived = k === 0 ? smoothstep(-0.75, -0.1, into / height) : 1;
      const shown =
        k === i
          ? arrived - smoothstep(0.35, 1, rise)
          : k === i + 1
            ? smoothstep(0.1, 0.95, rise)
            : 0;
      setShown(panel, shown);
      const edge = Math.floor(line) - 1; // under the last row of the water
      const cut =
        k === j && (waits || rise < 1)
          ? `inset(0 0 ${Math.max(0, height - edge)}px 0)`
          : k === j + 1 && (sill || rise > 0)
            ? `inset(${Math.max(0, edge)}px 0 0 0)`
            : "inset(100% 0 0 0)";
      if (panel.style.clipPath !== cut) panel.style.clipPath = cut;
    });
    if (under) {
      // The ends of the window change with the water: the lower one as it comes in, the upper
      // one as it arrives.
      const [now, next] = [tints[j]!, tints[j + 1]!];
      const top = blend(now, next, smoothstep(height * 0.34, -band * 0.4, line));
      const wet = sill ? smoothstep(height, low, line) : smoothstep(0.01, 0.2, rise);
      claimGround("stage", top, blend(now, next, wet));
    }
    const between = waits || (rise < 1 && (rise > 0 || sill > 0));
    rising.canvas.style.visibility = between ? "visible" : "hidden";
    rider.style.visibility = between && sill ? "visible" : "hidden";
    // The title that follows the last project comes up with the page.
    const past = into - (panels.length - 1) * step;
    rider.style.opacity = past > 20 ? String(1 - smoothstep(20, 130, past)) : "";
    let named = 0;
    if (between) {
      const moves = !waits && rise > 0;
      rising.might = sill ? mix(WAITS.might, 1, moves ? smoothstep(0, 0.3, rise) : 0) : 1;
      if (front !== j) {
        rising.colours(tints[j + 1]!, token("--water"));
        front = j;
      }
      rising.canvas.style.transform = `translate3d(0, ${line - band}px, 0)`;
      if (sill) named = ride(j + 1, waits ? 0 : rise, waits ? line : low, line, time);
      if (moves) salmon.swim(i, rise, rising, time, elapsed);
      if (worth(time, elapsed, moves)) rising.draw(time, moves ? salmon : undefined);
    }
    // The name uncovers its page on the way up, and stands for the title until it is there.
    pages.forEach((page, k) => {
      const afloat = named > 0 && !waits && k === i + 1;
      const cut = afloat ? `inset(${Math.round(named)}px 0 0 0)` : "";
      if (page.style.clipPath !== cut) page.style.clipPath = cut;
      titles[k]!.toggleAttribute("data-afloat", afloat);
    });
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
      for (const page of pages) page.style.clipPath = "";
      for (const one of titles) one.removeAttribute("data-afloat");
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
  document.addEventListener("light", colours, { signal });
  // The names of the other language do not say which project is on stage, and the text above it
  // is longer or shorter. The markup has no title that comes with the water, so it went, too. The
  // reader was held in place already.
  const translated = (): void => {
    current = -1;
    rider.dataset.rider = "";
    if (stop) measure();
    note();
  };
  document.addEventListener("languagechange", translated, { signal });
  for (const type of ["wheel", "keydown"])
    addEventListener(type, () => (glides = true), { passive: true, signal });
  addEventListener("pointerdown", () => (glides = false), { signal });
  for (const [type, follow] of [
    ["touchstart", (y: number, time: number) => glide.hold(y, time)],
    ["touchmove", (y: number, time: number) => glide.drag(y, time)],
    ["touchend", (_: number, time: number) => glide.release(time)],
    ["touchcancel", (_: number, time: number) => glide.release(time)],
  ] as const)
    addEventListener(
      type,
      ({ touches, timeStamp }) => {
        // A second finger zooms.
        if (touches.length > 1) glide.reset();
        else follow(touches[0]?.clientY ?? 0, timeStamp);
      },
      { passive: true, signal },
    );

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
