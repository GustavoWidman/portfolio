/**
 * Changes the whole page at once, its colours or its words, and shows that as a dissolve: what
 * the window held goes out over the page as it is by now. Everything on it changes at one pace,
 * and the page below does not stop for it. The browser takes the picture (a view transition);
 * one that has none, or a visitor who has motion off, gets the change at once.
 */
import { calm } from "./motion";

/** Resolves when the new page is all that is seen. `change` may run in the next frame. */
export async function dissolve(change: () => void): Promise<void> {
  if (calm() || !("startViewTransition" in document)) return change();
  const { ready, finished } = document.startViewTransition(change);
  // It is left out where nobody would see it, or when the next one follows; `change` ran anyway.
  ready.catch(() => undefined);
  await finished;
}
