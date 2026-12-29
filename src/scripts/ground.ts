/**
 * The colour of the ground that fills the window now, as `--ground` on the two that take it: the
 * bar at the top, and <body>, whose background Safari continues behind its own bars. The two
 * ends of the window may stand on different grounds; <body> knows the upper one as
 * `--ground-top`. Neither is inherited, so a change does not restyle the page. Whoever covers the
 * window claims it and lets go afterwards.
 */
interface Claim {
  top: string;
  bottom: string;
}

const claims = new Map<string, Claim>();
const shown = new Map<string, string | undefined>();

function paint(selector: string, name: string, color: string | undefined): void {
  const key = selector + name;
  if (shown.get(key) === color) return;
  shown.set(key, color);
  const taker = document.querySelector<HTMLElement>(selector);
  if (color === undefined) taker?.style.removeProperty(name);
  else taker?.style.setProperty(name, color);
}

export function claimGround(owner: string, top: string | undefined, bottom = top): void {
  if (top === undefined || bottom === undefined) claims.delete(owner);
  else claims.set(owner, { top, bottom });
  const last = [...claims.values()].at(-1);
  paint("[data-bar]", "--ground", last?.top);
  paint("body", "--ground", last?.bottom);
  paint("body", "--ground-top", last?.top);
}

/** The ground between `from` and `to`, in steps: Safari redraws its bars with every new colour. */
export function between(from: string, to: string, share: number): string {
  const part = Math.round(share * 10) * 10;
  if (part <= 0) return from;
  return part >= 100 ? to : `color-mix(in oklab, ${to} ${part}%, ${from})`;
}
