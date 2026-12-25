/**
 * A post image over the page, at a size it can be read at: a terminal of 3,000 pixels is an
 * inch and a half wide in a phone's column. It grows out of its place in the post, keeps the
 * point that was pressed under the finger, and scrolls whichever way it is larger than the
 * window. A press, Escape or the button puts it back.
 */
import css from "../styles/look.css?inline";
import { calm } from "./motion";

const GROW = "cubic-bezier(.16,1,.3,1)";
const GROW_MS = 420;
const BACK_MS = 260;
/** The room around an image that is wholly in view. */
const MARGIN = 24;
/** A picture of a screen is taken at twice its size. */
const SHARP = 1800;

const style = document.createElement("style");
style.textContent = css;

/** As large as it reads well, or all of it in view where that is not much smaller. */
function scaleOf(width: number, height: number): number {
  const spare = innerWidth < 720 ? 0 : MARGIN * 2;
  const fit = Math.min((innerWidth - spare) / width, (innerHeight - spare) / height);
  const readable = width > SHARP ? 0.5 : 1;
  return fit > readable * 0.6 ? Math.min(fit, readable) : readable;
}

/** The way from the box of the large image to the place of the small one. */
function towards(from: DOMRect, to: DOMRect): string {
  return `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width})`;
}

export function look(link: HTMLAnchorElement, press: { x: number; y: number }, left: AbortSignal) {
  const small = link.querySelector("img")!;
  const place = small.getBoundingClientRect();
  const [width, height] = [small.width, small.height].map(Number) as [number, number];
  const natural = {
    width: Number(small.getAttribute("width")) || width,
    height: Number(small.getAttribute("height")) || height,
  };
  const scale = scaleOf(natural.width, natural.height);

  if (!style.isConnected) document.head.append(style);
  const dialog = document.createElement("dialog");
  dialog.className = "look";
  dialog.dataset.lenisPrevent = "";
  dialog.lang = document.documentElement.lang;
  dialog.ariaLabel = small.alt;
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = link.dataset.look!;
  const large = document.createElement("img");
  large.alt = small.alt;
  if (small.dataset.dark !== undefined) large.dataset.dark = "";
  large.style.cssText = `width:${Math.round(natural.width * scale)}px;height:${Math.round(natural.height * scale)}px`;
  // the small one until the large one is here
  large.style.backgroundImage = `url("${small.currentSrc || small.src}")`;
  large.src = link.href;
  const room = document.createElement("div");
  room.className = "look__room";
  room.append(large);
  dialog.append(close, room);
  document.body.append(dialog);
  dialog.showModal();

  const [across, down] = [
    (press.x - place.left) / place.width,
    (press.y - place.top) / place.height,
  ];
  dialog.scrollLeft = across * large.offsetWidth - press.x;
  dialog.scrollTop = down * large.offsetHeight - press.y;

  large.style.transformOrigin = "0 0";
  small.style.visibility = "hidden";
  const ground = getComputedStyle(dialog).backgroundColor;
  if (!calm()) {
    large.animate(
      { transform: [towards(large.getBoundingClientRect(), place), "none"] },
      { duration: GROW_MS, easing: GROW },
    );
    dialog.animate({ backgroundColor: ["transparent", ground] }, { duration: 180 });
    close.animate({ opacity: [0, 1] }, { duration: GROW_MS });
  }

  const off = new AbortController();
  const { signal } = off;
  const gone = (): void => {
    off.abort();
    small.style.visibility = "";
    dialog.close();
    dialog.remove();
  };
  let closing = false;
  const back = (): void => {
    if (closing) return;
    closing = true;
    if (calm()) {
      gone();
      return;
    }
    const way = { duration: BACK_MS, easing: "ease-in-out", fill: "forwards" } as const;
    close.style.visibility = "hidden";
    dialog.animate({ backgroundColor: [ground, "transparent"] }, way);
    large
      .animate(
        {
          transform: [
            "none",
            towards(large.getBoundingClientRect(), small.getBoundingClientRect()),
          ],
        },
        way,
      )
      .finished.then(gone, gone);
  };
  dialog.addEventListener("click", back);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    back();
  });
  // The page behind does not move, whichever way the image still can.
  const hold = (event: WheelEvent | TouchEvent): void => {
    if (event.ctrlKey || ("touches" in event && event.touches.length > 1)) return; // a pinch
    const { scrollWidth, scrollHeight, clientWidth, clientHeight } = dialog;
    if (scrollWidth <= clientWidth && scrollHeight <= clientHeight) event.preventDefault();
  };
  dialog.addEventListener("wheel", hold, { passive: false });
  dialog.addEventListener("touchmove", hold, { passive: false });
  addEventListener("resize", back, { signal });
  left.addEventListener("abort", gone, { signal });
}
