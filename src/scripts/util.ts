/** Writes to localStorage; the value is not kept when storage is unavailable. */
export function store(key: string, value: string | undefined): void {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private mode or blocked site data.
  }
}

export function reducedMotion(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const SAID_MS = 2200;

/** What was pressed to copy something says that it did, with its `data-copied`, for a moment. */
export function sayCopied(pressed: HTMLElement): void {
  if (pressed.hasAttribute("data-done")) return;
  const label = pressed.textContent;
  const copied = pressed.dataset.copied!;
  pressed.textContent = copied;
  pressed.toggleAttribute("data-done", true);
  setTimeout(() => {
    pressed.removeAttribute("data-done");
    // The page may have changed its language in the meantime.
    if (pressed.textContent === copied) pressed.textContent = label;
  }, SAID_MS);
}

/** The element matching `selector` that the event happened in, if any. */
export function closest<T extends Element>(event: Event, selector: string): T | null {
  return event.target instanceof Element ? event.target.closest<T>(selector) : null;
}
