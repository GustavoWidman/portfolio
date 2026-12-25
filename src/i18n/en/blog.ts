import { search } from "./search";

/** Strings of the blog index, post pages, post rows and the search. */
export const blog = {
  ...search,
  blog: {
    title: "blog",
    heading: "writing",
    description:
      "articles on rust systems, networking from raw sockets up, edge/cdn infrastructure, nixos and performance work.",
    lede: "what i build, how it works and what it measured.",
    empty: "no posts yet.",
    newest: "newest",
    start: "start here",
    all: "everything",
  },
  post: {
    readingTime: (minutes: number): string => `${minutes} min`,
    readIn: "in english",
    toc: "contents",
    tocLabel: "table of contents",
    sections: (count: number): string => (count === 1 ? "1 section" : `${count} sections`),
    keyFigures: "key figures",
    previous: "previous",
    next: "next",
    moreWriting: "more writing",
    backToBlog: "all writing",
    copyCode: "copy",
    copiedCode: "copied",
    wrapCode: "wrap",
    unwrapCode: "unwrap",
    closeImage: "close",
    replay: {
      play: "play",
      pause: "pause",
      again: "replay",
      position: "command {n} of {total}",
      seek: "command of the session",
      failed: "failed builds",
      commands: "commands",
      minutes: "minutes",
      passed: "hidden tests passed",
      notes: "moments of the session",
    },
    markdown: "markdown",
  },
  scheduled: {
    badge: "coming soon",
    units: { days: "d", hours: "h", minutes: "m", seconds: "s" },
    released: "released. reload the page to read it.",
  },
} as const;
