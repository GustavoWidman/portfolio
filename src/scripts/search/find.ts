/**
 * Finds posts by what a person types: words in any order, begun or misspelt, with or without
 * accents, in the title, the tags, the headings, the excerpt and the text.
 *
 * Every word of a post is known with the places it stands in. A word that is typed is first
 * compared with the list of different words, which is short, and what it may stand for is
 * looked up from there; so a search takes less than a frame whatever is typed.
 */
import { anchorOf } from "./format";
import type { IndexedPost } from "./format";

/** What a word of the text is worth by where it stands. */
const WORTH = { opens: 13, title: 10, slug: 8, tags: 7, heading: 5, excerpt: 3.5, text: 1 };
type Place = keyof typeof WORTH;

/** A word in a part of a post. Part -1 is what stands above the text: title, tags and excerpt. `opens` is the first word of a title. */
interface Hit {
  post: number;
  part: number;
  place: Place;
}

export interface Piece {
  text: string;
  /** Whether it is what was looked for. */
  mark: boolean;
}

export interface Result {
  slug: string;
  /** Where in the post to go; empty for its beginning. */
  id: string;
  title: Piece[];
  /** The heading it was found under, if any. */
  heading: Piece[];
  /** The words around it. */
  around: Piece[];
  date: string;
}

export interface Found {
  results: Result[];
  /** No post has all the words; these are the ones that come closest. */
  loose: boolean;
}

const WORD = /[\p{L}\p{N}]+/gu;

/** Lower case without accents, letter for letter, so that a place in it is a place in the text. */
function plain(text: string): string {
  const low = text.toLowerCase();
  if (!/[^\0-\x7f]/.test(low)) return low;
  return Array.from(low.normalize("NFC"), (char) =>
    char.length > 1 ? "  " : (char.normalize("NFD")[0] ?? " "),
  ).join("");
}

/** The word without the endings of its plural and of its forms, in both languages. */
function stem(word: string): string {
  if (word.length < 5) return word;
  return word
    .replace(/(?:oes|aes|aos|ao)$/, "a")
    .replace(/(?:ies|y)$/, "i")
    .replace(/(?:ings?|ed|es|s|ndo|dos?|das?|e|o|a)$/, "");
}

/** Whether one slip of a finger lies between the words: a letter more, less, other, or swapped. */
function slip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return true;
  const rest = (x: number, y: number): boolean => a.slice(i + x) === b.slice(i + y);
  if (a.length === b.length)
    return rest(1, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2));
  return a.length > b.length ? rest(1, 0) : rest(0, 1);
}

interface Roots {
  typed: string;
  word: string;
}

/** How well a word of the text answers one that was typed, from 0 to 1. */
function likeness(typed: string, word: string, last: boolean, roots: Roots): number {
  if (typed === word) return 1;
  if (word.startsWith(typed)) {
    // The word being typed is not finished; the ones before it are.
    if (typed.length === 1) return last ? 0.2 : 0;
    return (last ? 0.72 : 0.5) + 0.25 * (typed.length / word.length);
  }
  if (typed.length < 4) return 0;
  if (roots.typed.length > 2 && roots.typed === roots.word) return 0.7;
  if (word.length > typed.length && word.includes(typed)) return 0.4;
  if (/\d/.test(typed)) return 0; // another number is another thing
  if (slip(typed, word)) return typed[0] === word[0] ? 0.5 : 0.32;
  if (last && typed.length > 4 && word.length > typed.length)
    for (const by of [0, 1, -1])
      if (typed[0] === word[0] && slip(typed, word.slice(0, typed.length + by))) return 0.38;
  return 0;
}

/** Words so common that a search does not depend on them. */
const COMMON = new Set(
  (
    "a an and are as at be by do does for from how i in is it my of on or that the this to was what when where why with you your " +
    "ao aos com como da das de do dos e em eu foi isso isto meu minha na nas no nos o os ou para por pra pro que se sem ser um uma"
  ).split(" "),
);

interface Typed {
  word: string;
  last: boolean;
}

/** What a typed word may stand for, by post and part. */
type Marks = Map<number, { score: number; words: Set<string> }>;

const PARTS = 1000;

export class Finder {
  readonly #posts: readonly IndexedPost[];
  readonly #words = new Map<string, { root: string; hits: Hit[] }>();
  readonly #plain = new Map<number, string>();

  private constructor(posts: readonly IndexedPost[]) {
    this.#posts = posts;
  }

  /** Reads the posts one by one and lets a frame through between them. */
  static async read(posts: readonly IndexedPost[]): Promise<Finder> {
    const finder = new Finder(posts);
    let from = performance.now();
    for (let post = 0; post < posts.length; post++) {
      finder.#add(posts[post]!, post);
      if (performance.now() - from < 6) continue;
      await new Promise((done) => setTimeout(done));
      from = performance.now();
    }
    return finder;
  }

  #add({ slug, title, tags, excerpt, parts }: IndexedPost, post: number): void {
    this.#read(slug, post, -1, "slug");
    this.#read(title, post, -1, "title");
    this.#read(tags, post, -1, "tags");
    this.#read(excerpt, post, -1, "excerpt");
    parts.forEach(([heading, text], part) => {
      this.#read(heading, post, part, "heading");
      this.#read(text, post, part, "text");
    });
  }

  #read(text: string, post: number, part: number, place: Place): void {
    for (const { 0: word, index: at } of plain(text).matchAll(WORD)) {
      const known = this.#words.get(word);
      const hit: Hit = { post, part, place: place === "title" && !at ? "opens" : place };
      if (known) known.hits.push(hit);
      else this.#words.set(word, { root: stem(word), hits: [hit] });
    }
  }

  /** The newest posts, for when nothing is typed. */
  newest(count: number): Result[] {
    return this.#posts.slice(0, count).map((post) => ({
      slug: post.slug,
      id: "",
      title: [{ text: post.title, mark: false }],
      heading: [],
      around: [{ text: post.excerpt, mark: false }],
      date: post.date,
    }));
  }

  #look({ word, last }: Typed): Marks {
    const found: Marks = new Map();
    const typed = stem(word);
    for (const [known, { root, hits }] of this.#words) {
      if (COMMON.has(known) && known !== word) continue;
      const like = likeness(word, known, last, { typed, word: root });
      if (!like) continue;
      for (const { post, part, place } of hits) {
        if (word.length === 1 && place === "text") continue; // one letter begins half of a text
        const key = post * PARTS + part + 1;
        const score = like * WORTH[place];
        const mark = found.get(key);
        if (!mark) found.set(key, { score, words: new Set([known]) });
        else {
          // The best place counts; more of the same adds a little.
          mark.score = Math.max(mark.score, score) + Math.min(mark.score, score) * 0.06;
          mark.words.add(known);
        }
      }
    }
    return found;
  }

  find(query: string, most: number): Found {
    const all = [...plain(query).matchAll(WORD)].map(([word]) => word);
    const open = /[\p{L}\p{N}]$/u.test(query);
    let typed = all.map((word, i) => ({ word, last: open && i === all.length - 1 }));
    const telling = typed.filter(({ word, last }) => last || !COMMON.has(word));
    if (telling.length) typed = telling;
    if (!typed.length) return { results: [], loose: false };

    const looks = typed.map((one) => this.#look(one));
    // A word that few posts have says more than one that all of them have.
    const rare = looks.map((marks, i) => {
      const spread = new Set([...marks.keys()].map((key) => Math.floor(key / PARTS))).size;
      const common = COMMON.has(typed[i]!.word) ? 0.3 : 1;
      return common * Math.log(1 + this.#posts.length / Math.max(1, spread));
    });
    const seen = this.#posts.map((_, post) => this.#judge(post, typed, looks, rare));
    const whole = seen.filter(({ missing }) => !missing);
    const loose = !whole.length;
    const list = loose ? seen.filter(({ score }) => score > 0) : whole;
    list.sort((a, b) => a.missing - b.missing || b.score - a.score || a.post - b.post);
    // What only brushes the subject is left out when something is about it.
    const least = loose ? 0 : (list[0]?.score ?? 0) * 0.04;
    const best = list.filter(({ score }) => score >= least).slice(0, loose ? 3 : most);
    return { results: best.map((one) => this.#show(one)), loose };
  }

  /** How well a post answers, and which of its parts does it best. */
  #judge(post: number, typed: Typed[], looks: Marks[], rare: number[]): Judged {
    const count = this.#posts[post]!.parts.length;
    let score = 0;
    let missing = 0;
    looks.forEach((marks, i) => {
      let best = 0;
      for (let part = -1; part < count; part++)
        best = Math.max(best, marks.get(post * PARTS + part + 1)?.score ?? 0);
      if (!best) missing++;
      score += best * rare[i]!;
    });
    let part = -1;
    let top = 0;
    let inside = -1;
    let insideTop = 0;
    let together = 0;
    for (let k = -1; k < count; k++) {
      const marks = looks.map((look) => look.get(post * PARTS + k + 1));
      const has = marks.filter(Boolean).length;
      if (!has) continue;
      const sum = marks.reduce((s, mark) => s + (mark ? Math.min(mark.score, 7) : 0), 0);
      const value =
        sum *
        (has / looks.length) ** 2 *
        (has === looks.length && this.#phrase(post, k, typed) ? 1.6 : 1);
      if (value > top) [part, top] = [k, value];
      if (k >= 0 && value > insideTop) [inside, insideTop] = [k, value];
      together = Math.max(together, has / looks.length);
    }
    const words = new Set(
      looks.flatMap((look) => {
        const mine: string[] = [];
        for (let k = -1; k < count; k++)
          mine.push(...(look.get(post * PARTS + k + 1)?.words ?? []));
        return mine;
      }),
    );
    // Words that stand together mean more than the same words far apart.
    if (typed.length > 1)
      score *= 0.6 + 0.4 * together + (this.#phrase(post, part, typed) ? 0.5 : 0);
    // A tag is not shown, so a post that is found by one leads to where its text speaks of it.
    if (part < 0) {
      const { title, excerpt } = this.#posts[post]!;
      if (!marked(`${title} ${excerpt}`, words).some(({ mark }) => mark)) part = inside;
    }
    return { post, part, score, missing, words };
  }

  /** Whether the words stand one after the other, as they were typed. */
  #phrase(post: number, part: number, typed: Typed[]): boolean {
    if (typed.length < 2) return false;
    const key = post * PARTS + part + 1;
    let text = this.#plain.get(key);
    if (text === undefined) {
      const { title, excerpt, parts } = this.#posts[post]!;
      text = plain(part < 0 ? `${title} ${excerpt}` : `${parts[part]![0]} ${parts[part]![1]}`);
      this.#plain.set(key, text);
    }
    const words = typed.map(({ word }) => word).join("[^\\p{L}\\p{N}]+");
    return new RegExp(`(?<![\\p{L}\\p{N}])${words}`, "u").test(text);
  }

  #show({ post, part, words }: Judged): Result {
    const { slug, title, excerpt, date, parts } = this.#posts[post]!;
    const [heading, text, id = anchorOf(heading)] = part < 0 ? ["", excerpt] : parts[part]!;
    return {
      slug,
      id,
      title: marked(title, words),
      heading: marked(heading, words),
      around: marked(around(text, words) || text.slice(0, WIDE) || excerpt, words),
      date,
    };
  }
}

interface Judged {
  post: number;
  part: number;
  score: number;
  missing: number;
  words: ReadonlySet<string>;
}

/** Characters of text shown with a result, and how many of them before what was found. */
const WIDE = 150;
const BEFORE = 34;

/** The stretch of `text` with the most of `words` in it, from the start of a word. */
function around(text: string, words: ReadonlySet<string>): string {
  const places = [...plain(text).matchAll(WORD)].filter(([word]) => words.has(word));
  if (!places.length) return "";
  let from = 0;
  let most = 0;
  places.forEach(({ index }, i) => {
    const seen = new Set<string>();
    for (let k = i; k < places.length && places[k]!.index < index + WIDE - BEFORE * 1.5; k++)
      seen.add(places[k]![0]);
    if (seen.size > most) [from, most] = [index, seen.size];
  });
  if (from <= BEFORE) return text.slice(0, WIDE);
  const start = text.lastIndexOf(" ", from - BEFORE) + 1;
  return `… ${text.slice(start, start + WIDE)}`;
}

/** `text` cut into what was looked for and what was not. */
function marked(text: string, words: ReadonlySet<string>): Piece[] {
  const pieces: Piece[] = [];
  let end = 0;
  for (const { 0: word, index } of plain(text).matchAll(WORD)) {
    if (!words.has(word)) continue;
    if (index > end) pieces.push({ text: text.slice(end, index), mark: false });
    pieces.push({ text: text.slice(index, index + word.length), mark: true });
    end = index + word.length;
  }
  if (end < text.length) pieces.push({ text: text.slice(end), mark: false });
  return pieces;
}
