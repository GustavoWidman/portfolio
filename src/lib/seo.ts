import { t } from "../i18n";
import { PROFILE } from "../data/profile";
import { pick } from "../data/types";
import { OG_HEIGHT, OG_WIDTH } from "../og/template";
import { AUTHOR, DEFAULT_LANGUAGE, LANGUAGES, SITE_URL, htmlLang } from "./config";
import { blogMarkdownHref, canonical, ogImageFile } from "./urls";
import type { Language } from "./config";
import type { Post } from "./posts";

/** A JSON-LD object, serialized as-is into `<script type="application/ld+json">`. */
export type JsonLd = Record<string, unknown>;

/**
 * Everything `src/components/Head.astro` emits besides the static tags. Pages build one
 * of these with the helpers below.
 */
export interface PageMeta {
  /** Full document title. */
  title: string;
  description: string;
  /** Absent on pages that must not be indexed (404). */
  canonical?: string;
  /** The page in each of its languages, itself included; absent when it has only one. */
  alternates?: { hreflang: string; href: string }[];
  ogType: "website" | "article";
  /** Open Graph image: absolute URL of `/og/<file>` and its alt text. */
  ogImage: { url: string; alt: string };
  /** `<link rel="alternate" type="text/markdown">` target, if the page has a markdown twin. */
  markdownHref?: string;
  article?: { publishedTime: string; tags: string[] };
  jsonLd: JsonLd[];
  noindex?: boolean;
}

/** Size of every Open Graph image (rendered by `src/og/template.ts`). */
export const OG_IMAGE_SIZE = { width: OG_WIDTH, height: OG_HEIGHT } as const;

const SCHEMA = "https://schema.org";
const PERSON_ID = `${SITE_URL}/#person`;
const WEBSITE_ID = `${SITE_URL}/#website`;
const BLOG_ID = `${canonical.blog()}#blog`;

/** `x-default` is the plain URL, which answers in the language of whoever asks. */
function alternates(
  url: (lang: Language) => string,
  languages: readonly Language[] = LANGUAGES,
): PageMeta["alternates"] {
  if (languages.length < 2) return undefined;
  return [
    ...languages.map((lang) => ({ hreflang: lang, href: url(lang) })),
    { hreflang: "x-default", href: url(DEFAULT_LANGUAGE) },
  ];
}

/** The author as referenced from other entities. */
const personRef = (): JsonLd => ({
  "@type": "Person",
  "@id": PERSON_ID,
  name: AUTHOR.name,
  url: SITE_URL,
});

function person(lang: Language): JsonLd {
  return {
    "@context": SCHEMA,
    ...personRef(),
    alternateName: [...AUTHOR.aliases],
    description: t(lang).site.description,
    jobTitle: pick(PROFILE.jobTitle, lang),
    worksFor: { "@type": "Organization", name: PROFILE.employer },
    alumniOf: { "@type": "CollegeOrUniversity", name: PROFILE.college },
    knowsAbout: [...PROFILE.topics],
    sameAs: [AUTHOR.github, AUTHOR.linkedin, AUTHOR.x],
  };
}

function ogImage(page: string, lang: Language, alt: string): PageMeta["ogImage"] {
  return { url: canonical.ogImage(ogImageFile(page, lang)), alt };
}

const breadcrumbs = (items: { name: string; url: string }[]): JsonLd => ({
  "@context": SCHEMA,
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: item.url,
  })),
});

export function homeMeta(lang: Language): PageMeta {
  const dict = t(lang);
  const title = `${PROFILE.shownName} · ${pick(PROFILE.shortRole, lang)}`;
  return {
    title,
    description: dict.site.description,
    canonical: canonical.home(lang),
    alternates: alternates(canonical.home),
    ogType: "website",
    ogImage: ogImage("portfolio", lang, title),
    jsonLd: [
      person(lang),
      {
        "@context": SCHEMA,
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        name: PROFILE.name,
        description: dict.site.description,
        url: SITE_URL,
        inLanguage: ["en", "pt-BR"],
        author: personRef(),
        publisher: personRef(),
      },
      {
        "@context": SCHEMA,
        "@type": "ProfilePage",
        name: title,
        url: canonical.home(lang),
        inLanguage: htmlLang(lang),
        mainEntity: { "@id": PERSON_ID },
      },
    ],
  };
}

/** Blog index; `posts` are the released posts listed on the page. */
export function blogMeta(lang: Language, posts: Post[]): PageMeta {
  const dict = t(lang);
  const title = `${dict.blog.title} · ${PROFILE.shownName}`;
  return {
    title,
    description: dict.blog.description,
    canonical: canonical.blog(lang),
    alternates: alternates(canonical.blog),
    ogType: "website",
    ogImage: ogImage("blog-index", lang, title),
    markdownHref: blogMarkdownHref(),
    jsonLd: [
      {
        "@context": SCHEMA,
        "@type": "Blog",
        "@id": BLOG_ID,
        name: title,
        description: dict.blog.description,
        url: canonical.blog(lang),
        inLanguage: htmlLang(lang),
        author: personRef(),
        publisher: personRef(),
        blogPost: posts.map((post) => ({
          "@type": "BlogPosting",
          headline: post.title,
          url: canonical.post(post.slug, post.lang),
          datePublished: post.published.toISOString(),
        })),
      },
      breadcrumbs([
        { name: dict.nav.home, url: canonical.home(lang) },
        { name: dict.blog.title, url: canonical.blog(lang) },
      ]),
    ],
  };
}

/** `languages` are those the post is released in. */
export function postMeta(
  post: Post,
  markdownHref: string,
  languages: readonly Language[],
): PageMeta {
  const dict = t(post.lang);
  const url = canonical.post(post.slug, post.lang);
  const image = ogImage(post.slug, post.lang, post.title);
  return {
    title: `${post.title} · ${PROFILE.shownName}`,
    description: post.excerpt,
    canonical: url,
    alternates: alternates((lang) => canonical.post(post.slug, lang), languages),
    ogType: "article",
    ogImage: image,
    markdownHref,
    article: { publishedTime: post.published.toISOString(), tags: post.tags },
    jsonLd: [
      {
        "@context": SCHEMA,
        "@type": "BlogPosting",
        headline: post.title,
        description: post.excerpt,
        datePublished: post.published.toISOString(),
        inLanguage: htmlLang(post.lang),
        keywords: post.tags,
        url,
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        image: { "@type": "ImageObject", url: image.url, ...OG_IMAGE_SIZE },
        author: personRef(),
        publisher: personRef(),
        isPartOf: { "@type": "Blog", "@id": BLOG_ID, url: canonical.blog(post.lang) },
      },
      breadcrumbs([
        { name: dict.nav.home, url: canonical.home(post.lang) },
        { name: dict.blog.title, url: canonical.blog(post.lang) },
        { name: post.title, url },
      ]),
    ],
  };
}

export function notFoundMeta(lang: Language): PageMeta {
  const dict = t(lang);
  const title = `${dict.notFound.title} · ${PROFILE.shownName}`;
  return {
    title,
    description: dict.notFound.message,
    ogType: "website",
    ogImage: ogImage("portfolio", lang, PROFILE.shownName),
    jsonLd: [],
    noindex: true,
  };
}

/**
 * JSON-LD serialized for an inline `<script>`: `<` is escaped so no string value can
 * close the element or open a comment.
 */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
