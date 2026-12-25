/** Small menus (`<details data-menu>`): only one is open, and a press outside or Escape closes it. */
import { closest } from "../util";

export function init(): void {
  const open = (): NodeListOf<HTMLDetailsElement> =>
    document.querySelectorAll<HTMLDetailsElement>("details[data-menu][open]");
  document.addEventListener("click", (event) => {
    const inside = closest(event, "details[data-menu]");
    const chosen = closest(event, "details[data-menu] a");
    for (const menu of open()) if (menu !== inside || chosen) menu.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    for (const menu of open()) {
      menu.open = false;
      menu.querySelector("summary")?.focus();
    }
  });
  document.addEventListener("focusout", ({ relatedTarget }) => {
    if (!(relatedTarget instanceof Node)) return;
    for (const menu of open()) if (!menu.contains(relatedTarget)) menu.open = false;
  });
}
