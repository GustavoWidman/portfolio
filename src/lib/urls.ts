import { DEFAULT_LANGUAGE, SITE_URL } from "./config";
import type { HostKind, Language } from "./config";

/**
 * URL helpers for the two host trees. Links inside a tree are root-relative and correct
 * for that host; links that leave the blog host for the portfolio are absolute canonical
 * URLs. Canonical URLs always use the main host layout (`https://guswid.com/blog/<slug>`).
 *
 * Every page answers in both languages at one URL. A search engine and a shared link need one
 * per language, so the canonical URL of a Portuguese page carries `?lang=pt`; the plain one is
 * the canonical URL of the English page.
 */

export function blogIndexHref(host: HostKind): string {
  return host === "main" ? "/blog" : "/";
}

export function postHref(host: HostKind, slug: string): string {
  return host === "main" ? `/blog/${slug}` : `/${slug}`;
}

/** The portfolio home: relative on the main host, absolute canonical from the blog host. */
export function homeHref(host: HostKind): string {
  return host === "main" ? "/" : `${SITE_URL}/`;
}

/** A portfolio file (résumé PDFs): relative on the main host, absolute from the blog host. */
export function portfolioFileHref(host: HostKind, path: string): string {
  return host === "main" ? path : `${SITE_URL}${path}`;
}

/** Attributes of a link to `href`: one that leaves the site opens in a new tab. */
export function newTab(href: string): { target?: "_blank"; rel?: string } {
  const leaves = /^(https?:)?\/\//.test(href) && new URL(href, SITE_URL).origin !== SITE_URL;
  return leaves ? { target: "_blank", rel: "noreferrer noopener" } : {};
}

export function feedHref(host: HostKind): string {
  return host === "main" ? "/blog/rss.xml" : "/rss.xml";
}

export function postMarkdownHref(host: HostKind, slug: string): string {
  return `${postHref(host, slug)}.mdx`;
}

export function blogMarkdownHref(): string {
  return "/llms.mdx/blog";
}

const inLanguage = (url: string, lang: Language): string =>
  lang === DEFAULT_LANGUAGE ? url : `${url}?lang=${lang}`;

/**
 * Raise it when the look of the Open Graph images changes. Chats and social networks keep a
 * picture for as long as its address stays the same.
 */
const OG_VERSION = 2;

export const canonical = {
  home: (lang: Language = DEFAULT_LANGUAGE): string => inLanguage(`${SITE_URL}/`, lang),
  blog: (lang: Language = DEFAULT_LANGUAGE): string => inLanguage(`${SITE_URL}/blog`, lang),
  post: (slug: string, lang: Language = DEFAULT_LANGUAGE): string =>
    inLanguage(`${SITE_URL}/blog/${slug}`, lang),
  postMarkdown: (slug: string): string => `${SITE_URL}/blog/${slug}.mdx`,
  feed: (): string => `${SITE_URL}/blog/rss.xml`,
  ogImage: (file: string): string => `${SITE_URL}/og/${file}?v=${OG_VERSION}`,
};

/**
 * Open Graph image of a page: `portfolio`, `blog-index` or a post slug, per language.
 * Served at `/og/<file>` from `site/<epoch>/og/<file>`, so an image exists only in the
 * epochs where its page is released.
 */
export function ogImageFile(page: string, lang: Language): string {
  return `${page}-${lang}.png`;
}

/** Output paths shared by every host and language tree of one `site/<epoch>/` directory. */
export const epochFiles = {
  ogDir: "og",
  ogImage: (file: string): string => `og/${file}`,
};

/**
 * Output file paths inside one `site/<epoch>/<host>/<lang>/` tree. HTML pages follow the
 * public URL layout of the host; machine files have fixed names the web server maps to.
 */
export const treeFiles = {
  sitemap: "sitemap.xml",
  llms: "llms.txt",
  llmsFull: "llms-full.txt",
  curl: "_curl.txt",
  search: "search.json",
  blogMarkdown: "_md/blog.md",
  postMarkdown: (slug: string): string => `_md/blog/${slug}.md`,
  feed: (host: HostKind): string => (host === "main" ? "blog/rss.xml" : "rss.xml"),
  notFound: "404.html",
};
