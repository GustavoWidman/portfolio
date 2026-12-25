/**
 * Calls `then` once, when `target` is within `margin` of the window, in a tab that is being
 * looked at.
 */
export function onSight(
  target: Element,
  then: () => void,
  { margin = "0px", signal }: { margin?: string; signal?: AbortSignal | undefined } = {},
): void {
  if (signal?.aborted) return;
  if (document.hidden) {
    const again = (): void => onSight(target, then, { margin, signal });
    document.addEventListener("visibilitychange", again, { once: true, ...(signal && { signal }) });
    return;
  }
  const sight = new IntersectionObserver(
    (entries) => {
      if (!entries.at(-1)?.isIntersecting) return;
      sight.disconnect();
      then();
    },
    { rootMargin: margin },
  );
  sight.observe(target);
  signal?.addEventListener("abort", () => sight.disconnect(), { once: true });
}
