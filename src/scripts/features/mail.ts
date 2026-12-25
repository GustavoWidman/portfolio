/**
 * The address: pressing a link with it, or "copy", copies it. What was pressed says so for a
 * moment. Without a clipboard the links stay mail links.
 */
import { closest } from "../util";

const SHOWN_MS = 2200;

export function init(): void {
  if (!navigator.clipboard) return;
  const link = document.querySelector<HTMLAnchorElement>("[data-copy-mail]")!;
  const button = document.querySelector<HTMLButtonElement>("[data-copy-mail-button]")!;
  button.hidden = false;
  document.addEventListener("click", (event) => {
    const pressed = closest<HTMLElement>(event, "[data-copy-mail], [data-copy-mail-button]");
    if (!pressed || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const says = pressed.dataset.copied ? pressed : button;
    navigator.clipboard.writeText(link.href.replace("mailto:", "")).then(
      () => {
        // A press from the keyboard has no position; it counts as one in the middle of what was pressed.
        const box = pressed.getBoundingClientRect();
        const detail = event.detail
          ? { x: event.clientX, y: event.clientY }
          : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        document.dispatchEvent(new CustomEvent("mailcopied", { detail }));
        if (says.hasAttribute("data-done")) return;
        const label = says.textContent;
        const copied = says.dataset.copied!;
        says.textContent = copied;
        says.toggleAttribute("data-done", true);
        setTimeout(() => {
          says.removeAttribute("data-done");
          // The page may have changed its language in the meantime.
          if (says.textContent === copied) says.textContent = label;
        }, SHOWN_MS);
      },
      () => location.assign(link.href),
    );
  });
}
