import { AUTHOR } from "../lib/config";
import { both } from "./types";
import type { Localized } from "./types";

export const PROFILE = {
  name: AUTHOR.name,
  /** The name as pages and titles show it. Machine-readable data keeps `name`. */
  shownName: AUTHOR.name.toLowerCase(),
  /** Under the name in titles and Open Graph images. */
  shortRole: both("software engineer", "engenheiro de software"),
  /** Job title and employer for structured data. */
  jobTitle: both("Software Engineer II", "Engenheiro de Software II"),
  employer: "Azion",
  college: "Inteli",
  /** What the site is about, for search engines. */
  topics: [
    "Rust",
    "systems programming",
    "reverse proxies",
    "edge computing",
    "operating system kernels",
    "computer networking",
    "distributed systems",
    "NixOS",
  ],
  contact: {
    email: AUTHOR.email,
    github: AUTHOR.github,
    linkedin: AUTHOR.linkedin,
    x: AUTHOR.x,
    resume: { en: "/resume-en.pdf", pt: "/resume-pt.pdf" } satisfies Localized,
  },
  source: AUTHOR.source,
} as const;
