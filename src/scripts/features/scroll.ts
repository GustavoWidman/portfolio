/**
 * Smooth scrolling. The wheel and the keys glide (Lenis, driven by the page's own clock); a
 * finger keeps the system's scrolling, which is smooth already. Links to a section on the
 * page travel there on both. Off under reduced motion, where links jump.
 */
import Lenis from "lenis";

import { onFrame } from "../clock";
import { calm, onCalm } from "../motion";

let lenis: Lenis | undefined;

/** Scrolls to a position or an element, gliding unless motion is off. */
export function scrollToTarget(target: number | HTMLElement): void {
  if (lenis && !calm()) {
    lenis.scrollTo(target, {
      duration: 1.1,
      easing: (t) => 1 - Math.pow(1 - t, 4),
      lock: false,
      force: true,
    });
    return;
  }
  const top =
    typeof target === "number"
      ? target
      : target.getBoundingClientRect().top +
        scrollY -
        parseFloat(getComputedStyle(target).scrollMarginTop || "0");
  scrollTo({ top, behavior: "instant" });
}

export function init(): void {
  let stop: (() => void) | undefined;
  const sync = (off: boolean): void => {
    if (off) {
      stop?.();
      stop = undefined;
      lenis?.destroy();
      lenis = undefined;
      return;
    }
    if (lenis) return;
    lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1, smoothKeyboard: true, autoRaf: false });
    stop = onFrame((time) => lenis?.raf(time * 1000), 0);
  };
  sync(calm());
  onCalm(sync);

  // Back to where a link was followed. Chrome goes to the target of the entry before instead.
  addEventListener("popstate", ({ state }) => {
    const left = (state as { left?: number } | null)?.left;
    if (left !== undefined)
      requestAnimationFrame(() => scrollTo({ top: left, behavior: "instant" }));
  });

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey)
      return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href*="#"]');
    if (
      !link ||
      link.origin !== location.origin ||
      link.pathname !== location.pathname ||
      !link.hash
    )
      return;
    const id = decodeURIComponent(link.hash.slice(1));
    const target = id === "top" ? document.body : document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    const entry = history.state as object | null;
    history.replaceState({ ...entry, seen: true, left: scrollY }, "");
    history.pushState(
      { seen: true },
      "",
      id === "top" ? location.pathname + location.search : link.hash,
    );
    // The projects do not sit where they are shown; the stage answers for them.
    const at = new CustomEvent("whereis", { bubbles: true, cancelable: true, detail: { top: 0 } });
    if (!target.dispatchEvent(at)) scrollToTarget(at.detail.top);
    else if (target === document.body) scrollToTarget(0);
    // The end of the page is shown whole, down to its last line.
    else if (target.matches("footer"))
      scrollToTarget(document.documentElement.scrollHeight - innerHeight);
    else scrollToTarget(target);
    if (id === "top") return;
    // The keyboard goes on from there, as it does after a jump by the browser. Not for longer
    // than that: going back in the history, Chrome focuses such a target and scrolls to it.
    if (!target.matches("a[href], button, input, [tabindex]")) {
      target.tabIndex = -1;
      target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
    }
    target.focus({ preventScroll: true });
  });
}
