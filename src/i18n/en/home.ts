/** Strings of the home page. Projects, career and papers live in `src/data/`. */
export const home = {
  home: {
    hero: {
      lead: "systems engineer obsessed with rebuilding the\u00a0wheel. because\u00a0why\u00a0not?",
      role: "software engineer @ azion, an edge computing platform.",
    },
    about: {
      title: "about",
      lead: "i hate magic, and i love rust.",
      // Rich text (`components/home/Rich.astro`).
      body: [
        "college asked for [udp from scratch](udp-impl). i asked if i could use rust, and it spiraled: then came [tcp](tcp-impl), then [http](http-impl), then [a full reverse proxy](upstreamer), which today is the one that served you this page.",
        "another assignment was [a small bootloader in c](based-kernel). i hate writing c, so i asked again, got to do it in rust. some time later i decided to write an entire kernel that boots nixos and runs linux binaries faster than linux itself. it runs the reverse proxy that served you this page, without a single line from linux itself.",
        "i've been writing software for a living since 2021, and as a passion for a bit longer than that. sometimes i like to write about what i build. i try to keep the numbers that make me look bad, forgive me if i don't.",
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
    },
    still: "still the water",
    flow: "let it flow",
  },
} as const;
