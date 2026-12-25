/** Strings of the home page. Projects, career and papers live in `src/data/`. */
export const home = {
  home: {
    scope: {
      at: "At",
      delta: "Δ vs best other",
      deltaRow: "Δ vs best other proxy",
      nextBest: "next best",
      otherProxies: "other proxies",
      target: "Target",
      slowest: "slowest request",
      tableCaption: "Latency by percentile, plus the single slowest request",
      group:
        "Latency by percentile. Left and right arrow keys move the readout. The table below lists every value.",
    },
    columns: {
      attempt: "attempt",
    },
    hero: {
      lead: "i run my own servers with a proxy, a deployment system and monitoring i built. one of them boots my own kernel.",
      role: "software engineer @ azion, an edge computing platform. são paulo.",
    },
    about: {
      title: "about",
      lead: "i hate magic.",
      // `[words](slug)` links to a post when it is released.
      body: [
        "college asked for [udp from scratch](udp-impl). i asked if i could use rust, and it spiraled: then came [tcp](tcp-impl), then [http](http-impl), then [a reverse proxy](upstreamer), and that one served you this page.",
        "another assignment was [a small bootloader in c](based-kernel). i hate writing c, so i asked again. some time later i wrote a kernel that boots nixos.",
        "i've been writing software for a living since 2021. i write about what i build, always in lowercase, and i keep the numbers that make me look bad. most of it is named after myths: coeus turns the sky, phoebe is his wife, and the norns carve fate into the roots of a tree.",
      ],
    },
    career: {
      title: "how i got here",
    },
    work: {
      title: "work",
      index: "projects",
      writeup: "write-up",
    },
    research: {
      title: "research",
      paper: "paper",
      code: "code",
      post: "write-up",
    },
    writing: {
      title: "writing",
      all: (count: number): string => `all ${count} posts`,
    },
    contact: {
      title: "write to me",
      copy: "copy",
      copied: "copied",
      resume: "résumé",
    },
    still: "still the water",
    flow: "let it flow",
  },
} as const;
