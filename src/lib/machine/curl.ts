import { PROFILE } from "../../data/profile";
import { PROJECTS } from "../../data/projects";
import { both, pick } from "../../data/types";
import { t } from "../../i18n";
import { SITE_URL } from "../config";
import { canonical } from "../urls";
import { sheet } from "./curl-water";
import type { Words } from "./curl-water";
import type { Language } from "../config";
import type { Post } from "../posts";

/** The newest posts that are named, and how wide a line of running text gets. */
const POSTS = 5;
const MEASURE = 63;

const WORDS = {
  agent: both("for your agent", "pro seu agente"),
  other: both("em português", "in english"),
  source: both("this page", "esta página"),
};

const bare = (url: string): string => url.replace(/^https?:\/\/(www\.)?/, "");

/** Text in lines of `measure` characters at most. What is between asterisks is lit. */
function wrap(text: string, measure: number): Words[][] {
  const lines: Words[][] = [[]];
  let [width, lit] = [0, false];
  for (const word of text.replaceAll("\u00a0", " ").split(" ")) {
    const opens = word.startsWith("*");
    const closes = /\*[.,]?$/.test(word.slice(1));
    const plain = word.replaceAll("*", "");
    if (width && width + 1 + plain.length > measure) {
      lines.push([]);
      width = 0;
    }
    const line = lines.at(-1)!;
    if (width) line.push({ text: " " });
    lit ||= opens;
    line.push({ text: plain, ink: lit ? "salmon" : "text" });
    if (closes) lit = false;
    width += plain.length + (width ? 1 : 0);
  }
  return lines;
}

/**
 * What `curl` gets on `/`: the site in a terminal, in as many columns as every terminal has.
 * The words are on the left, and the river runs beside them.
 */
export function curlCard(posts: Post[], lang: Language): string {
  const { home, contacts } = t(lang);
  const other = lang === "en" ? "pt" : "en";
  const lines: Words[][] = [];
  const say = (...words: Words[]): void => void lines.push([{ text: "  " }, ...words]);
  const gap = (): void => void lines.push([]);

  gap();
  say({ text: PROFILE.shownName, ink: "strong", link: canonical.home(lang) });
  for (const line of wrap(home.hero.lead, 54)) say(...line);
  say({ text: home.hero.role, ink: "dim" });
  gap();

  say({ text: home.work.title, ink: "strong" });
  const names = Math.max(...PROJECTS.map(({ id }) => id.length)) + 2;
  const salmonAt = lines.length - 1;
  for (const { id, line, links } of PROJECTS)
    wrap(pick(line, lang), MEASURE - names).forEach((text, i) => {
      const name: Words[] = i
        ? [{ text: " ".repeat(names) }]
        : [
            { text: id, link: links.find(({ href }) => href.includes("github.com"))?.href },
            { text: " ".repeat(names - id.length) },
          ];
      say(...name, ...text);
    });
  gap();

  say({ text: home.writing.title, ink: "strong" });
  for (const post of posts.slice(0, POSTS))
    say({ text: post.title, link: canonical.post(post.slug, lang) });
  say({ text: `${home.writing.all(posts.length)}: ${bare(canonical.blog())}`, ink: "dim" });
  gap();

  say({ text: home.contact.title, ink: "strong" });
  const { email, github, linkedin, x } = PROFILE.contact;
  const rows: [string, string, string][] = [
    [contacts.email, email, `mailto:${email}`],
    ["github", bare(github), github],
    ["linkedin", bare(linkedin), linkedin],
    ["x", bare(x), x],
    [pick(WORDS.agent, lang), bare(`${SITE_URL}/llms.txt`), `${SITE_URL}/llms.txt`],
    [pick(WORDS.source, lang), bare(PROFILE.source), PROFILE.source],
  ];
  const labels = Math.max(...rows.map(([label]) => label.length)) + 2;
  for (const [label, text, link] of rows)
    say({ text: label.padEnd(labels), ink: "dim" }, { text, link });
  // -L: plain http is answered with a redirect to https.
  const command = `curl -L "${bare(SITE_URL)}/?lang=${other}"`;
  say({ text: pick(WORDS.other, lang).padEnd(labels), ink: "dim" }, { text: command });

  return `${sheet(lines, salmonAt)}\n`;
}
