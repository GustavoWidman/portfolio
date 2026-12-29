/** Strings of the home page. Projects, career and papers live in `src/data/`. */
import { SITE_URL } from "../../lib/config";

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
        "another assignment was [a small bootloader in c](based-kernel). i hate writing c, so i asked again, got to do it in rust. some time later i decided to write an entire kernel that boots nixos and runs linux binaries faster than linux itself. it runs the reverse proxy that served you this page, without a single line from linux itself. and since every kernel needs something to start it, i ended up writing [a bootloader](#surtr) after all.",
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
      next: "next",
    },
    adopt: {
      title: "anything here for you?",
      lead: "give this to your agent. it reads what i've built and how, looks at what you have, and tells you what is worth taking.",
      prompt: `read ${SITE_URL}/llms.txt and open the projects listed under "work" in it: the readmes, the docs, the tests, the benchmarks. then get to know what i have here: the code, the infrastructure, the tools i use and the way i work.

then tell me two things.

1. what should i be using? judge the projects by how well they are made and by what was measured, and show me the numbers. for the ones that fit, tell me where they would go and how i can try them today. for the others, tell me if there is a part worth borrowing.

2. what can i learn from how gustavo works? look at how the projects are tested, measured, documented and released. pick the habits that would make my own projects better, and for each one show me where gustavo does it and where i would.

start with what would change the most for me. don't install or change anything until i say so.`,
      copy: "copy the prompt",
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
