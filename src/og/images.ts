import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { toString } from "hast-util-to-string";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import type { Root } from "hast";

import { postSchema } from "../content/schema";
import { readPostSources } from "../content/source";
import { PROFILE } from "../data/profile";
import { formatDate, t } from "../i18n";
import { LANGUAGES } from "../lib/config";
import { getPublicationDate, isScheduled } from "../lib/publication-date";
import { epochFiles, ogImageFile } from "../lib/urls";
import { createOgRenderer } from "./render";
import type { OgCard } from "./template";

/** One Open Graph image of the site. */
export interface OgImage {
  /** File name under `og/` (see `ogImageFile`). */
  file: string;
  card: OgCard;
  /** Frontmatter date of the post; absent for pages that exist in every epoch. */
  date?: string;
}

/** A release epoch as listed in `dist/site/manifest.json`. */
export interface OgEpoch {
  name: string;
  /** Unix seconds. */
  start: number;
}

const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype);

/**
 * The headings of a post's sections, lowercase like everything drawn outside its text. The long
 * ones come first: they say more than an "architecture", which still fits where they do not.
 */
function sections(body: string): string[] {
  const { children } = processor.runSync(processor.parse(body)) as Root;
  return children
    .filter((node) => node.type === "element" && node.tagName === "h2")
    .map((heading) => toString(heading).toLowerCase())
    .filter((heading) => heading !== "links")
    .toSorted((a, b) => b.length - a.length);
}

/**
 * Every card: portfolio and blog index per language, then one per post file. The titles on the
 * card of the blog are those of the posts released by `now` (milliseconds).
 */
export function ogImageList(root: string, now: number): OgImage[] {
  const images: OgImage[] = [];
  const sources = readPostSources(root).map((source) => ({
    ...source,
    data: postSchema.parse(source.data),
  }));
  const published = ({ data }: (typeof sources)[number]): number =>
    getPublicationDate(data.date).getTime();
  for (const lang of LANGUAGES) {
    const { home, blog } = t(lang);
    images.push({
      file: ogImageFile("portfolio", lang),
      card: {
        kind: "home",
        name: "portfolio",
        title: PROFILE.shownName,
        lead: home.hero.lead,
        note: home.hero.role,
        words: [],
      },
    });
    images.push({
      file: ogImageFile("blog-index", lang),
      card: {
        kind: "blog",
        name: "blog",
        title: blog.heading,
        lead: blog.lede,
        words: sources
          .filter((post) => post.lang === lang && !isScheduled(post.data.date, now))
          .toSorted((a, b) => published(b) - published(a))
          .map(({ data }) => data.title),
      },
    });
  }

  for (const { slug, lang, data, body } of sources) {
    images.push({
      file: ogImageFile(slug, lang),
      date: data.date,
      card: {
        kind: "post",
        name: slug,
        title: data.title,
        note: `${PROFILE.shownName} · ${formatDate(getPublicationDate(data.date), lang)}`,
        words: sections(body),
      },
    });
  }
  return images;
}

/**
 * Renders every card once and writes it into `site/<epoch>/og/` of each epoch in which
 * its page is released. A post's image therefore appears in the same epoch as the post
 * itself; earlier epochs never contain it. Returns the file names written per epoch.
 */
export async function writeOgImages(
  root: string,
  dist: string,
  epochs: OgEpoch[],
): Promise<Record<string, string[]>> {
  const render = createOgRenderer(root);
  const images = ogImageList(root, epochs[0]!.start * 1000);
  const rendered = await Promise.all(
    images.map(async (image) => ({ image, png: await render(image.card) })),
  );

  const written: Record<string, string[]> = {};
  for (const epoch of epochs) {
    const dir = join(dist, "site", epoch.name, epochFiles.ogDir);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    written[epoch.name] = [];
    for (const { image, png } of rendered) {
      if (image.date !== undefined && isScheduled(image.date, epoch.start * 1000)) continue;
      writeFileSync(join(dir, image.file), png);
      written[epoch.name].push(image.file);
    }
    written[epoch.name].sort();
  }
  return written;
}
