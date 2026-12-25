/**
 * Post images with more in them than their column shows (`a[data-look]`): a press opens them
 * over the page. The viewer (`look.ts`) is fetched when somebody points at one. Without it the
 * link leads to the image itself.
 */
import { closest } from "../util";
import type { Page } from "../page";

const viewer = (): Promise<typeof import("../look")> => import("../look");

export function init(_found: HTMLElement, { signal }: Page): void {
  for (const type of ["pointerover", "touchstart", "focusin"])
    document.addEventListener(
      type,
      (event) => {
        if (closest(event, "[data-look]")) viewer().catch(() => undefined);
      },
      { passive: true, signal },
    );
  document.addEventListener(
    "click",
    (event) => {
      const link = closest<HTMLAnchorElement>(event, "[data-look]");
      if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      const { left, top, width, height } = link.getBoundingClientRect();
      // the keyboard has no place on the image
      const press = event.detail
        ? { x: event.clientX, y: event.clientY }
        : { x: left + width / 2, y: top + height / 2 };
      viewer().then(
        ({ look }) => signal.aborted || look(link, press, signal),
        () => location.assign(link.href),
      );
    },
    { signal },
  );
}
