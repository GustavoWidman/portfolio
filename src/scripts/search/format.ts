/**
 * `search.json`, one per language and release: the posts as the search reads them, newest
 * first. It is written by `src/lib/machine/search.ts` and is as good as its texts, since the
 * words are only sorted into an index once it has arrived.
 */
export interface IndexedPost {
  slug: string;
  title: string;
  excerpt: string;
  /** Separated by spaces. */
  tags: string;
  /** As it is shown. */
  date: string;
  /** Heading and text of each part, and its anchor where that does not follow from the heading. */
  parts: [heading: string, text: string, id?: string][];
}

/** The anchor most headings have. */
export const anchorOf = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "")
    .replaceAll(" ", "-");
