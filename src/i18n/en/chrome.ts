/** Strings of the shared chrome: document head, header, footer. */
export const chrome = {
  locale: "en-US",
  languageName: "english",
  site: {
    title: "gustavo widman",
    description:
      "software engineer @ azion. i run my own servers with a proxy, a deployment system and monitoring i built, and one of them boots my own kernel.",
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
    contact: "contact",
    language: "language",
    theme: "dark mode",
  },
  footer: {
    source: "source",
    feed: "rss",
    llms: "llms.txt",
  },
} as const;
