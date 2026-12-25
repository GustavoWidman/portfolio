/** Contact: pressing the address or "copy" copies it. Without a clipboard the address stays a mail link. */
import { closest } from "../util";

const SHOWN_MS = 2200;

export function init(): void {
  const link = document.querySelector<HTMLAnchorElement>("[data-copy-mail]")!;
  const button = document.querySelector<HTMLButtonElement>("[data-copy-mail-button]");
  if (!button || !navigator.clipboard) return;
  const copy = button.textContent ?? "";
  let timer = 0;
  button.hidden = false;
  document.addEventListener("click", (event) => {
    const pressed = closest(event, "[data-copy-mail]") ?? closest(event, "[data-copy-mail-button]");
    if (!pressed || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    navigator.clipboard.writeText(link.textContent?.trim() ?? "").then(
      () => {
        button.textContent = button.dataset.copied ?? copy;
        button.toggleAttribute("data-done", true);
        // A press from the keyboard has no position; it counts as one in the middle of what was pressed.
        const box = pressed.getBoundingClientRect();
        const detail = event.detail
          ? { x: event.clientX, y: event.clientY }
          : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        document.dispatchEvent(new CustomEvent("mailcopied", { detail }));
        clearTimeout(timer);
        timer = window.setTimeout(() => {
          button.textContent = copy;
          button.removeAttribute("data-done");
        }, SHOWN_MS);
      },
      () => location.assign(link.href),
    );
  });
}
