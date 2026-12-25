import { CAREER } from "../../data/experience";
import { POST_NOTES } from "../../data/post-notes";
import { PROFILE } from "../../data/profile";
import { PROJECTS } from "../../data/projects";
import { PAPERS } from "../../data/research";
import { pick, text } from "../../data/types";
import { t } from "../../i18n";
import { AUTHOR, SITE_URL } from "../config";
import { canonical } from "../urls";
import type { Epoch } from "../epochs";
import type { Post } from "../posts";

/**
 * Markdown outputs for agents and LLMs:
 * - `blogIndexMarkdown`: `/llms.mdx/blog` and `/blog.mdx` (also served for negotiated `/blog`)
 * - `postMarkdown`: `/blog/<slug>.mdx` and `/llms.mdx/blog/<slug>` (header, excerpt, raw file)
 * - `llmsTxt`: `/llms.txt` (llmstxt.org), the home page and the list of posts
 * - `llmsFull`: `/llms-full.txt`, the home page and every released post in one file
 *
 * The home page is written from the data its sections are made of (`src/data/`), in English.
 * `Generated:` is the epoch's reference time, so a file only changes with its content.
 */

/** These files are in English in every tree. */
const EN = "en";

function generated(epoch: Epoch): string {
  return new Date(epoch.now).toISOString();
}

/** `# title`, a metadata quote block, the excerpt, `---`, then the source file verbatim. */
export function postMarkdown(post: Post, raw: string): string {
  const note = POST_NOTES[post.slug];
  const before = note
    ? `\n${pick(note.text, post.lang).replace("(project)", `(${SITE_URL}/#${note.project})`)}\n`
    : "";
  return `# ${post.title}

> Date: ${post.date}
> Language: ${post.lang.toUpperCase()}
> Tags: ${post.tags.join(", ")}
> URL: ${canonical.post(post.slug, post.lang)}

${post.excerpt}
${before}
---

${raw}`;
}

/** Index of released posts (English preferred per slug), newest first. */
export function blogIndexMarkdown(posts: Post[], epoch: Epoch): string {
  const entries = posts
    .map((post) => {
      const url = canonical.postMarkdown(post.slug);
      return `\n### [${post.title}](${url})

> Date: ${post.date}
> Tags: ${post.tags.join(", ")}

${post.excerpt}

[read full article](${url})

---`;
    })
    .join("\n");

  return `# Gustavo Widman's Blog

> ${t(EN).blog.description}
> URL: ${canonical.blog()}
> Generated: ${generated(epoch)}

---

## Available Posts

Currently, there are ${posts.length} posts available. Each post includes the title, publication date, tags, an excerpt, and a link to the full markdown content.

---
${entries}

## How to Access

- **Individual posts**: Append \`.mdx\` to any blog URL (e.g., \`/blog/rnn-rust.mdx\`)
- **All posts combined**: \`/llms-full.txt\`
- **URL parameters**: Add \`?format=markdown\` or \`?raw=true\` to any blog URL
`;
}

/**
 * Rich text (`components/home/Rich.astro`) as markdown: links lead to the released post they
 * name or to a place on the home page, and highlighted words lose their marks.
 */
function rich(words: string, posts: readonly Post[]): string {
  return words
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label: string, to: string) => {
      if (to.startsWith("#")) return `[${label}](${canonical.home()}${to})`;
      return posts.some(({ slug }) => slug === to)
        ? `[${label}](${canonical.postMarkdown(to)})`
        : label;
    })
    .replaceAll("*", "");
}

/** What the home page says: who this is, the projects, the papers, the career and the contact. */
function home(posts: readonly Post[]): string {
  const { about } = t(EN).home;
  const post = (slug: string | undefined): string[] =>
    slug && posts.some((one) => one.slug === slug)
      ? [`[blog post](${canonical.postMarkdown(slug)})`]
      : [];
  const also = (links: string[]): string => (links.length ? ` (${links.join(", ")})` : "");

  const work = PROJECTS.map(({ id, line, more, links, post: slug }) => {
    const [first, ...rest] = [...links].sort(
      (a, b) => Number(text(b.label, EN) === "source") - Number(text(a.label, EN) === "source"),
    );
    const others = rest.map(({ label, href }) => {
      const url = href.startsWith("#") ? `${canonical.home()}${href}` : href;
      return `[${text(label, EN)}](${url})`;
    });
    const words = rich(`${pick(line, EN)} ${pick(more, EN)}`, posts);
    return `- [${id}](${first!.href}): ${words}${also([...others, ...post(slug)])}`;
  });

  const research = PAPERS.map(({ id, title, body, note, doi, pdf, code, crate, post: slug }) => {
    const url = doi ? `https://doi.org/${doi}` : (pdf ?? `${canonical.home()}#paper-${id}`);
    const others = [
      ...(code ? [`[code](${code})`] : []),
      ...(crate ? [`[crate](${crate})`] : []),
      ...post(slug),
    ];
    const [said, when] = [pick(body, EN), pick(note, EN)];
    const words = rich(said.includes(when) ? said : `${said} ${when}.`, posts);
    return `- [${text(title, EN)}](${url}): ${words}${also(others)}`;
  });

  const career = [...CAREER].reverse().map(({ place, role, when, body }) => {
    const words = body.map((paragraph) => rich(pick(paragraph, EN), posts)).join(" ");
    return `- **${text(place, EN)}**, ${pick(role, EN)}, ${pick(when, EN)}: ${words}`;
  });

  return `## About

${about.lead}

${about.body.map((paragraph) => rich(paragraph, posts)).join("\n\n")}

## Work

${work.join("\n")}

## Research

${research.join("\n")}

## Career

${career.join("\n")}

## Contact

- [Email](mailto:${PROFILE.contact.email}): ${PROFILE.contact.email}
- [GitHub](${PROFILE.contact.github})
- [LinkedIn](${PROFILE.contact.linkedin})
- [X](${PROFILE.contact.x})
- [Résumé in English](${SITE_URL}${PROFILE.contact.resume.en})
- [Résumé in Portuguese](${SITE_URL}${PROFILE.contact.resume.pt})`;
}

const summary = (): string => t(EN).site.description;

/** The home page, then every released post (English preferred per slug) as on its own URL. */
export function llmsFull(posts: { post: Post; raw: string }[], epoch: Epoch): string {
  return `# ${AUTHOR.name}

> ${summary()} this file is the whole site: the home page, then every blog post.
> URL: ${canonical.home()}
> Generated: ${generated(epoch)}

${home(posts.map(({ post }) => post))}

---

${posts.map(({ post, raw }) => postMarkdown(post, raw)).join("\n\n---\n\n")}`;
}

/** `/llms.txt` per https://llmstxt.org: title, summary, then link lists. */
export function llmsTxt(posts: Post[]): string {
  const blog = posts
    .map((post) => `- [${post.title}](${canonical.postMarkdown(post.slug)}): ${post.excerpt}`)
    .join("\n");
  return `# ${AUTHOR.name}

> ${summary()}

portfolio and blog. every page is in english and in portuguese at the same url (\`?lang=en\` or \`?lang=pt\`). add \`.mdx\` to the url of a blog post for its markdown.

${home(posts)}

## Blog

${blog}

## Optional

- [Everything in one file](${SITE_URL}/llms-full.txt): this page and every post in full
- [Blog index](${SITE_URL}/llms.mdx/blog): titles, dates, tags and excerpts
- [RSS feed](${canonical.feed()})
- [Source code of this site](${AUTHOR.source})
`;
}
