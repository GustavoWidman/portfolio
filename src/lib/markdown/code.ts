import { toString } from "hast-util-to-string";
import { createHighlighter } from "shiki";

import { breaksOf } from "./breaks";
import { h, text } from "./hast";
import type { Element, ElementContent } from "hast";
import type { HighlighterGeneric, ThemeRegistration } from "shiki";

/**
 * Syntax colours of code listings. Every colour is a `--t-*` token of `global.css`, which
 * has a light and a dark value, so one theme serves both colour schemes; the page gets the name
 * of the token as a class. Operators and
 * punctuation step back; scopes not listed (plain identifiers) keep the text colour.
 */
const TOKEN_COLORS: readonly (readonly [scopes: string[], color: string])[] = [
  [["keyword", "storage", "variable.language", "constant.language.bool"], "var(--t-kw)"],
  [["keyword.operator", "punctuation"], "var(--fg-2)"],
  [["keyword.operator.word", "keyword.operator.new"], "var(--t-kw)"],
  [
    ["entity.name.type", "support.type", "support.class", "entity.other.inherited-class"],
    "var(--t-ty)",
  ],
  [["entity.name.function", "support.function", "entity.name.command"], "var(--fg)"],
  [["string", "punctuation.definition.string"], "var(--t-str)"],
  [
    ["constant.numeric", "constant.character", "constant.other.caps", "constant.language.register"],
    "var(--t-num)",
  ],
  [
    [
      "meta.attribute",
      "punctuation.definition.attribute",
      "punctuation.brackets.attribute",
      "entity.other.attribute-name",
      "entity.name.type.lifetime",
      "punctuation.definition.lifetime",
      "storage.modifier.lifetime",
      "constant.other.option",
    ],
    "var(--t-attr)",
  ],
  [["comment", "punctuation.definition.comment"], "var(--t-com)"],
];

const CODE_THEME: ThemeRegistration = {
  name: "river",
  type: "light",
  colors: { "editor.foreground": "var(--fg)", "editor.background": "var(--bg-code)" },
  tokenColors: TOKEN_COLORS.map(([scope, foreground]) => ({ scope, settings: { foreground } })),
};

/** Languages used by the posts. Anything else falls back to plain text with a warning. */
const LANGUAGES = ["rust", "bash", "asm", "nix", "gherkin", "toml"] as const;
const PLAIN = new Set(["text", "plaintext", "txt", ""]);

let highlighter: Promise<HighlighterGeneric<string, string>> | undefined;

function getHighlighter(): Promise<HighlighterGeneric<string, string>> {
  highlighter ??= createHighlighter({
    themes: [CODE_THEME],
    langs: [...LANGUAGES],
  }) as Promise<HighlighterGeneric<string, string>>;
  return highlighter;
}

/** Parses the fence meta string. Only `title="…"` (free text) is used by the posts. */
export function parseCodeMeta(meta: string | undefined): { title?: string } {
  if (!meta) return {};
  const match = /(?:^|\s)title=(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(meta);
  if (!match) return {};
  return { title: match[1] ?? match[2] ?? match[3] };
}

export interface CodeBlockOptions {
  code: string;
  lang: string | undefined;
  title: string | undefined;
  copyLabel: string;
  copiedLabel: string;
  /** Without both there is no control for wrapping. */
  wrapLabel?: string;
  unwrapLabel?: string;
  warn?: (message: string) => void;
}

/**
 * How a listing behaves when a line is wider than it: `prose` (output and notes) wraps, a
 * `drawing` (a tree, a table of characters) loses its shape and scrolls, and code wraps on a
 * phone and scrolls elsewhere.
 */
function flowOf(lang: string, lines: string[]): "prose" | "drawing" | undefined {
  if (lines.some((line) => /[│├└┌┐┘─]/.test(line))) return "drawing";
  if (lang !== "text") return undefined;
  const tabular = lines.filter((line) => (line.trim().match(/\S {2,}(?=\S)/g) ?? []).length > 1);
  return tabular.length > 2 ? "drawing" : "prose";
}

/** What the text of a line comes after: a prompt, the mark of a comment or of a list. */
const OPENING = /^(?:\$ |\/{2,3}!? |# |; |[-*] )/;
/** What wraps out of a line without an opening goes this much further in than the line. */
const STEP = 2;
/** Every listing holds this many columns, so shorter lines need no measure of their own. */
const NARROW = 30;

const indentOf = (line: string): number => line.length - line.trimStart().length;

/** The column where the second part of most lines starts, in notes like `budget:   when to stop`. */
function secondColumn(lines: string[]): number | undefined {
  const starts = lines.flatMap(
    (line) => /^\s*\S+(?: \S+)?\s{2,}(?=\S)/.exec(line)?.[0].length ?? [],
  );
  const column = starts.find((at) => starts.filter((other) => other === at).length > 2);
  return column !== undefined && column <= 16 ? column : undefined;
}

/** `--i`, the indentation of a line, and `--h`, how far under it the line goes on. */
function hangOf(line: string, column: number | undefined): string | undefined {
  if (line.length <= NARROW) return undefined;
  const indent = indentOf(line);
  // in the column, or after a name that is too long for it
  const inColumn =
    column &&
    ((line[column - 1] === " " && line[column] !== " ") || /^\s*\S[^:]{0,20}:\s/.test(line));
  const hang = inColumn ? column - indent : (OPENING.exec(line.trimStart())?.[0].length ?? STEP);
  const parts = [indent ? `--i:${indent}` : "", hang === STEP ? "" : `--h:${hang}`];
  return parts.filter(Boolean).join(";") || undefined;
}

/** A piece of a line in one colour. */
interface Token {
  name: string | undefined;
  value: string;
}

/** The tokens of a highlighted line. One in the colour of the text has no name. */
function tokensOf(line: Element): Token[] {
  const tokens: Token[] = [];
  for (const node of line.children) {
    const style = node.type === "element" ? String(node.properties.style ?? "") : "";
    const color = /var\(--([\w-]+)\)/.exec(style)?.[1];
    const name = color === "fg" ? undefined : color === "fg-2" ? "t-op" : color;
    const value = toString(node);
    const last = tokens.at(-1);
    if (last && last.name === name) last.value += value;
    else if (value) tokens.push({ name, value });
  }
  return tokens;
}

/** The part of the tokens between two offsets. */
function cut(tokens: Token[], from: number, to: number): Token[] {
  let offset = 0;
  return tokens.flatMap(({ name, value }) => {
    const part = value.slice(Math.max(0, from - offset), Math.max(0, to - offset));
    offset += value.length;
    return part ? [{ name, value: part }] : [];
  });
}

const paint = ({ name, value }: Token): ElementContent =>
  name ? h("span", { className: [name] }, [text(value)]) : text(value);

/** What stays on one line: a token of its own class, or several in a span around them. */
function held(tokens: Token[]): Element {
  const [only] = tokens;
  if (tokens.length === 1)
    return h("span", { className: [only.name, "nb"].filter(Boolean) as string[] }, [
      text(only.value),
    ]);
  return h("span", { className: ["nb"] }, tokens.map(paint));
}

/**
 * Lines become blocks that wrap under their own text, and only where a line of code may break
 * (`breaks.ts`). The indentation of code is a `.in`, which a phone draws at half its width. Each
 * line keeps its line break, so the text of the listing is exactly the post's.
 */
function shapeLines(code: Element, source: string[], isCode: boolean): void {
  const lines = code.children.filter((child): child is Element => child.type === "element");
  const column = isCode ? undefined : secondColumn(source);
  lines.forEach((line, i) => {
    const value = source[i] ?? "";
    const style = hangOf(value, column);
    if (style) line.properties.style = style;
    const tokens = tokensOf(line);
    const indent = isCode ? indentOf(value) : 0;
    const { holds, joints } = value.length > NARROW ? breaksOf(value) : { holds: [], joints: [] };
    const shaped: ElementContent[] = [];
    if (indent) shaped.push(h("span", { className: ["in"] }, [text(value.slice(0, indent))]));
    let at = indent;
    const upTo = (end: number): void => {
      if (end > at) shaped.push(...cut(tokens, at, end).map(paint));
      at = Math.max(at, end);
    };
    const places = [...holds, ...joints.map((joint) => [joint, joint] as const)];
    // a joint comes before what is held right after it
    places.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [from, to] of places) {
      upTo(from);
      shaped.push(from === to ? h("wbr", {}) : held(cut(tokens, from, to)));
      at = to;
    }
    upTo(value.length);
    if (i < lines.length - 1) shaped.push(text("\n"));
    line.children = shaped;
  });
  code.children = lines;
}

/**
 * Highlights one fenced block and wraps it as a listing:
 * `<figure class="code-block"><figcaption>title? wrap copy</figcaption><pre>…</pre></figure>`.
 * The buttons are inert markup; `src/scripts/features/code.ts` implements them and shows
 * `wrap` when a line is wider than the listing.
 */
export async function renderCodeBlock(options: CodeBlockOptions): Promise<Element> {
  const shiki = await getHighlighter();
  const requested = (options.lang ?? "").toLowerCase();
  let lang = PLAIN.has(requested) ? "text" : requested;
  if (lang !== "text" && !shiki.getLoadedLanguages().includes(lang)) {
    options.warn?.(`unknown code language "${requested}", rendering as plain text`);
    lang = "text";
  }
  const root = shiki.codeToHast(options.code, { lang, theme: CODE_THEME });
  const pre = root.children.find(
    (node): node is Element => node.type === "element" && node.tagName === "pre",
  );
  const code = pre?.children[0];
  if (!pre || code?.type !== "element") throw new Error("shiki returned no <pre><code>");
  const lines = options.code.split("\n");
  const flow = flowOf(lang, lines);
  shapeLines(code, lines, !flow);
  pre.properties = {};

  const caption: ElementContent[] = [];
  if (options.title) {
    caption.push({
      type: "element",
      tagName: "span",
      properties: { className: ["code-block-title"] },
      children: [{ type: "text", value: options.title }],
    });
  }
  if (options.wrapLabel && options.unwrapLabel) {
    caption.push({
      type: "element",
      tagName: "button",
      properties: {
        type: "button",
        hidden: true,
        dataWrapCode: options.wrapLabel,
        dataUnwrapCode: options.unwrapLabel,
      },
      children: [{ type: "text", value: options.wrapLabel }],
    });
  }
  caption.push({
    type: "element",
    tagName: "button",
    properties: {
      type: "button",
      dataCopyCode: "",
      dataCopiedLabel: options.copiedLabel,
    },
    children: [{ type: "text", value: options.copyLabel }],
  });

  return {
    type: "element",
    tagName: "figure",
    properties: {
      className: ["code-block"],
      ...(options.title ? { dataTitled: "" } : {}),
      ...(flow ? { dataFlow: flow } : {}),
    },
    children: [
      {
        type: "element",
        tagName: "figcaption",
        properties: { className: ["code-block-cap"] },
        children: caption,
      },
      pre,
    ],
  };
}
