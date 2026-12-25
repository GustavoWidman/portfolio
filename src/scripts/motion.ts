/**
 * Whether things move. Motion is off under `prefers-reduced-motion` and after "still the
 * water" (`data-still` on <html>, kept for the browser session). Everything that animates
 * asks `calm()` and listens with `onCalm`.
 */
const query = matchMedia("(prefers-reduced-motion: reduce)");
const listeners = new Set<(calm: boolean) => void>();
const KEY = "still";

export function calm(): boolean {
  return query.matches || document.documentElement.hasAttribute("data-still");
}

/** Calls `listener` on every change, until `signal` is aborted. */
export function onCalm(listener: (calm: boolean) => void, signal?: AbortSignal): void {
  listeners.add(listener);
  signal?.addEventListener("abort", () => listeners.delete(listener), { once: true });
}

function tell(): void {
  for (const listener of listeners) listener(calm());
}

export function setStill(still: boolean): void {
  document.documentElement.toggleAttribute("data-still", still);
  try {
    if (still) sessionStorage.setItem(KEY, "1");
    else sessionStorage.removeItem(KEY);
  } catch {
    // Blocked site data: the choice holds for this page.
  }
  tell();
}

query.addEventListener("change", tell);
try {
  if (sessionStorage.getItem(KEY)) document.documentElement.setAttribute("data-still", "");
} catch {
  // Blocked site data.
}
