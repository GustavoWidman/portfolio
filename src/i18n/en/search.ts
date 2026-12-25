/** Strings of the search, on the blog's first page and in the palette. */
export const search = {
  search: {
    label: "search the posts",
    placeholder: (count: number): string =>
      count === 1 ? "search 1 post" : `search ${count} posts`,
    results: "posts",
    newest: "newest",
    found: (count: number): string => (count === 1 ? "1 post" : `${count} posts`),
    nothing: "no post says that.",
    closest: "no post says that. the closest:",
    failed: "the posts did not load. try again.",
    close: "close",
  },
} as const;
