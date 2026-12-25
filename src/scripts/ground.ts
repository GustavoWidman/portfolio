/**
 * The colour of the ground that fills the window now, as `--ground` on the two that take it: the
 * bar at the top, and <body>, whose background Safari continues behind its own bars. It is not
 * inherited, so a change does not restyle the page. Whoever covers the window claims it and
 * lets go afterwards.
 */
const claims = new Map<string, string>();
let shown: string | undefined;

export function claimGround(owner: string, color: string | undefined): void {
  if (claims.get(owner) === color) return;
  if (color === undefined) claims.delete(owner);
  else claims.set(owner, color);
  const next = [...claims.values()].at(-1);
  if (next === shown) return;
  shown = next;
  for (const taker of document.querySelectorAll<HTMLElement>("body, [data-bar]")) {
    if (next === undefined) taker.style.removeProperty("--ground");
    else taker.style.setProperty("--ground", next);
  }
}
