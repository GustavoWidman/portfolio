/**
 * The prompt after the projects: pressing it, or its button, copies it. A mouse need not even let
 * go; a finger may be about to scroll, so it does. Without a clipboard it is there to select.
 */
import { sayCopied } from "../util";
import type { Page } from "../page";

export function init(prompt: HTMLElement, { signal }: Page): void {
  if (!navigator.clipboard) return;
  const button = prompt.querySelector<HTMLButtonElement>("[data-copy-prompt]")!;
  const box = prompt.querySelector<HTMLElement>("[data-press]")!;
  const said = box.querySelector<HTMLElement>("[data-copied]")!;
  const words = box.querySelector("pre")!;
  const copy = (says: HTMLElement): void => {
    navigator.clipboard.writeText(words.textContent).then(
      () => sayCopied(says),
      () => getSelection()?.selectAllChildren(words),
    );
  };
  button.hidden = false;
  box.dataset.press = "ready";
  button.addEventListener("click", () => copy(button), { signal });
  box.addEventListener("click", () => copy(said), { signal });
  box.addEventListener(
    "pointerdown",
    ({ pointerType, button: pressed }) => {
      if (pointerType === "mouse" && pressed === 0) copy(said);
    },
    { signal },
  );
}
