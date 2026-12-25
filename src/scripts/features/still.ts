/** The footer's "still the water" button: stops and restarts all motion. Hidden when the system already asks for none. */
import { setStill } from "../motion";
import { reducedMotion } from "../util";

export function init(): void {
  for (const button of document.querySelectorAll<HTMLElement>("[data-still]:not(html)")) {
    const stop = button.textContent ?? "";
    const flow = button.dataset.flow ?? stop;
    const sync = (): void => {
      button.textContent = document.documentElement.hasAttribute("data-still") ? flow : stop;
    };
    button.hidden = reducedMotion();
    sync();
    button.addEventListener("click", () => {
      setStill(!document.documentElement.hasAttribute("data-still"));
      sync();
    });
  }
}
