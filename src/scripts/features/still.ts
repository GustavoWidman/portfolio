/** The footer's "still the water" button: stops and restarts all motion. Hidden when the system already asks for none. */
import { onCalm, setStill } from "../motion";
import { reducedMotion } from "../util";

export function init(): void {
  const root = document.documentElement;
  const button = document.querySelector<HTMLElement>("[data-still]:not(html)")!;
  const sync = (): void => {
    const { stop, flow } = button.dataset;
    button.textContent = (root.hasAttribute("data-still") ? flow : stop) ?? "";
    button.hidden = reducedMotion();
  };
  sync();
  onCalm(sync);
  document.addEventListener("languagechange", sync);
  button.addEventListener("click", () => setStill(!root.hasAttribute("data-still")));
}
