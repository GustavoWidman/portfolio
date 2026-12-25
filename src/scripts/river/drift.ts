/**
 * What drifts in the river of the blog's first page: the titles of its posts (`words.ts`).
 * The search says which of them it is about and stirs the water under its caret; the river, if
 * there is one, listens.
 */
interface Drift {
  /** Only the posts in `slugs` are lit; without them no search is on and all are alike. */
  light(slugs: ReadonlySet<string> | undefined): void;
  /** Something touches the water here, in the window. */
  touch(x: number, y: number): void;
  /** The title here in the window, if one is, with the place of its first letter. */
  at(x: number, y: number): Drifting | undefined;
  /** The hand is on the title of this post, or on none. */
  hand(slug: string | undefined): void;
  /** The title of this post leaves the water. */
  take(slug: string): void;
}

export interface Drifting {
  slug: string;
  text: string;
  left: number;
  top: number;
  /** How steeply it lies in the water, in radians. */
  slope: number;
}

let river: Drift | undefined;

export function onDrift(listener: Drift): void {
  river = listener;
}

export const drift: Drift = {
  light: (slugs) => river?.light(slugs),
  touch: (x, y) => river?.touch(x, y),
  at: (x, y) => river?.at(x, y),
  hand: (slug) => river?.hand(slug),
  take: (slug) => river?.take(slug),
};
