/**
 * The address: pressing a link with it, or "copy", copies it. What was pressed says so for a
 * moment. Without a clipboard the links stay mail links.
 */
import { closest, sayCopied } from "../util";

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
        sayCopied(says);
      },
      () => location.assign(link.href),
    );
  });
}
