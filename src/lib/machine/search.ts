import GithubSlugger from "github-slugger";
import { toString } from "hast-util-to-string";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import type { ElementContent, Root, RootContent } from "hast";

import { shortDay, yearOf } from "../../components/blog/format";
import { anchorOf } from "../../scripts/search/format";
import type { IndexedPost } from "../../scripts/search/format";

import type { Post } from "../posts";

/**
 * The texts the search looks through, cut at their headings so that a result can lead to the
 * right place. Listings are left out: they are a third of the words, and what a post says about
 * its code is said around it. Addresses of links and pictures are left out too.
 */
const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype);

const BLOCKS = /^(p|li|ul|ol|tr|td|th|table|thead|tbody|blockquote|br|hr|div)$/;

/** Text of a part of a post, with a space where a block ends. */
function read(node: RootContent | ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element" || node.tagName === "pre") return " ";
  const inner = node.children.map(read).join("");
  return BLOCKS.test(node.tagName) ? ` ${inner} ` : inner;
}

const tidy = (text: string): string => text.replace(/\s+/g, " ").trim();

const known = new Map<string, IndexedPost["parts"]>();

function parts(post: Post): IndexedPost["parts"] {
  const found = known.get(post.id);
  if (found) return found;
  const tree = processor.runSync(processor.parse(post.body)) as Root;
  const slugger = new GithubSlugger();
  const cut: { id: string; heading: string; text: string }[] = [{ id: "", heading: "", text: "" }];
  for (const node of tree.children) {
    if (node.type === "element" && /^h[1-6]$/.test(node.tagName)) {
      const heading = toString(node);
      // The same names as the page gives its headings (`markdown/render.ts`).
      cut.push({ id: slugger.slug(heading), heading: tidy(heading), text: "" });
    } else cut.at(-1)!.text += read(node);
  }
  const list = cut
    .map(({ id, heading, text }): IndexedPost["parts"][number] =>
      id === anchorOf(heading) ? [heading, tidy(text)] : [heading, tidy(text), id],
    )
    .filter(([heading, text]) => heading || text);
  known.set(post.id, list);
  return list;
}

export function searchIndex(posts: Post[]): string {
  return JSON.stringify(
    posts.map((post): IndexedPost => ({
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt,
      tags: post.tags.join(" "),
      date: `${shortDay(post.published, post.lang)} ${yearOf(post.published)}`,
      parts: parts(post),
    })),
  );
}
