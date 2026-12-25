import { AUTHOR, DEFAULT_LANGUAGE, LANGUAGES } from "../config";
import { canonical } from "../urls";
import type { Language } from "../config";
import type { Epoch } from "../epochs";
import type { Post } from "../posts";

export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** A page of the sitemap: its URL in a language, and when that version last changed. */
interface SitemapPage {
  url: (lang: Language) => string;
  changed: Partial<Record<Language, Date>>;
}

/**
 * `sitemap.xml`: home, blog index and every released post, once per language, each with its
 * other language beside it (canonical main-host URLs). `posts` are all released versions,
 * newest first. `lastmod` is the newest release for the blog, the publication instant for
 * posts, and the epoch reference time for the home page.
 */
export function sitemapXml(posts: Post[], epoch: Epoch): string {
  const now = new Date(epoch.now);
  const newest = posts[0]?.published ?? now;
  const pages: SitemapPage[] = [
    { url: canonical.home, changed: { en: now, pt: now } },
    { url: canonical.blog, changed: { en: newest, pt: newest } },
  ];
  for (const slug of new Set(posts.map((post) => post.slug))) {
    const versions = posts.filter((post) => post.slug === slug);
    pages.push({
      url: (lang) => canonical.post(slug, lang),
      changed: Object.fromEntries(versions.map(({ lang, published }) => [lang, published])),
    });
  }
  const entries = pages.flatMap(({ url, changed }) => {
    const languages = LANGUAGES.filter((lang) => changed[lang]);
    const links = [...languages, "x-default" as const].map((lang) => {
      const href = escapeXml(url(lang === "x-default" ? DEFAULT_LANGUAGE : lang));
      return `<xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>`;
    });
    return languages.map((lang) =>
      [
        "<url>",
        `<loc>${escapeXml(url(lang))}</loc>`,
        `<lastmod>${changed[lang]!.toISOString()}</lastmod>`,
        ...(languages.length > 1 ? links : []),
        "</url>",
      ].join("\n"),
    );
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join("\n")}\n</urlset>\n`;
}

const FEED_TEXT: Record<Language, { title: string; description: string; language: string }> = {
  en: {
    title: `${AUTHOR.name} · Blog`,
    description:
      "Articles on Rust systems, networking from raw sockets up, edge/CDN infrastructure, NixOS and performance work.",
    language: "en",
  },
  pt: {
    title: `${AUTHOR.name} · Blog`,
    description:
      "Artigos sobre sistemas em Rust, redes a partir de raw sockets, infraestrutura de edge/CDN, NixOS e trabalho de performance.",
    language: "pt-BR",
  },
};

/** RSS 2.0 feed of the posts released in one language. */
export function rssXml(posts: Post[], epoch: Epoch, lang: Language): string {
  const text = FEED_TEXT[lang];
  const lastBuild = (posts[0]?.published ?? new Date(epoch.now)).toUTCString();
  const items = posts
    .map((post) => {
      const link = escapeXml(canonical.post(post.slug, post.lang));
      const categories = post.tags
        .map((tag) => `      <category>${escapeXml(tag)}</category>`)
        .join("\n");
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${post.published.toUTCString()}</pubDate>
      <description>${escapeXml(post.excerpt)}</description>
${categories}
    </item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(text.title)}</title>
    <link>${canonical.blog(lang)}</link>
    <description>${escapeXml(text.description)}</description>
    <language>${text.language}</language>
    <lastBuildDate>${lastBuild}</lastBuildDate>
    <atom:link href="${canonical.feed()}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;
}
