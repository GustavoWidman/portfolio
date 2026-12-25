/** The prompt after the projects: its button copies it. Without a clipboard it is there to select. */
import { sayCopied } from "../util";
import type { Page } from "../page";

export function init(prompt: HTMLElement, { signal }: Page): void {
  if (!navigator.clipboard) return;
  const button = prompt.querySelector<HTMLButtonElement>("[data-copy-prompt]")!;
  const words = prompt.querySelector("pre")!;
  button.hidden = false;
  button.addEventListener(
    "click",
    () => {
      navigator.clipboard.writeText(words.textContent).then(
        () => sayCopied(button),
        () => getSelection()?.selectAllChildren(words),
      );
    },
    { signal },
  );
}
