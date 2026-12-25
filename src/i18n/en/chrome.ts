/** Strings of the shared chrome: document head, header, footer. */
export const chrome = {
  locale: "en-US",
  languageName: "english",
  site: {
    title: "gustavo widman",
    description:
      "systems engineer obsessed with rebuilding the wheel. software engineer @ azion, an edge computing platform.",
    skipToContent: "skip to content",
  },
  nav: {
    label: "main",
    brand: "gustavo widman, home",
    home: "home",
    about: "about",
    work: "work",
    research: "research",
    writing: "writing",
    blog: "blog",
    contact: "contact",
    language: "language",
    theme: "dark mode",
  },
  footer: {
    source: "source",
  },
  contacts: {
    label: "contact",
    email: "email",
    copied: "copied",
    resume: "résumé",
    resumeIn: { en: "in english", pt: "in portuguese" },
  },
} as const;
