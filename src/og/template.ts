/**
 * Visual template of the Open Graph images (1200x630 PNG). What a card looks like is decided
 * here: size, fonts, colors, the text as an element tree for satori, and the course its river
 * takes. `river.ts` draws the water, `images.ts` decides which cards exist and what they say.
 *
 * A card is an opening of the site: a large lowercase title on paper, and the river running
 * past it with the salmon.
 */
import type { Course } from "../scripts/river/solve";
import type { Paint } from "./river";

/** Element tree in the React-element shape satori renders (no React involved). */
export interface OgElement {
  type: string;
  props: { style?: OgStyle; children?: OgChild | OgChild[] };
}
export type OgChild = OgElement | string;
export type OgStyle = Record<string, string | number>;

/** Content of one card. Every string is already localized. */
export interface OgCard {
  /** Which opening the card is: that of the home page, of the blog, or of a post. */
  kind: "home" | "blog" | "post";
  title: string;
  /** Text under the title. */
  lead?: string;
  /** Muted line under it. */
  note?: string;
  /** Lines that drift in the river: titles of posts, or the sections of one. */
  words: string[];
  /** Names the river: another name gives another course and another moment of the current. */
  name: string;
}

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/**
 * Font files: the site's own Onest (variable), latin subset, resolved from node_modules.
 * Satori needs an entry for every weight a style uses. It draws text as outlines, and the
 * heavier weight as the lighter one with a stroke.
 */
const ONEST = "@fontsource-variable/onest/files/onest-latin-wght-normal.woff2";
export const OG_FONTS = [
  { name: "Onest", weight: 400, file: ONEST },
  { name: "Onest", weight: 600, file: ONEST },
] as const;

/** The two cuts of Commit Mono the river is drawn with. */
export const RIVER_FONTS = {
  regular: "@fontsource/commit-mono/files/commit-mono-latin-400-normal.woff2",
  bold: "@fontsource/commit-mono/files/commit-mono-latin-700-normal.woff2",
} as const;

/** Color tokens of the light palette in `src/styles/global.css`. */
export const GROUND = "#f3f6f5";
export const PAINT: Paint = { deep: "#12454f", pale: "#78a3a6", salmon: "#c23a26" };
const INK = "#14211f";
const SOFT = "#4b5b59";

const LEFT = 64;
const TOP = 54;
/** Height of a line of the title, in font sizes. */
const LEADING = 1.05;

function el(type: string, style: OgStyle, children?: OgChild | OgChild[]): OgElement {
  return { type, props: { style, children } };
}

/** Title size steps by length, so long titles wrap to at most three lines. */
function titleSize({ kind, title }: OgCard): number {
  if (kind === "home") return 142;
  if (kind === "blog") return 156;
  if (title.length <= 22) return 104;
  if (title.length <= 40) return 88;
  return 74;
}

export function ogTemplate(card: OgCard): OgElement {
  const size = titleSize(card);
  const lines = [
    el(
      "div",
      {
        marginLeft: -size * 0.04,
        maxWidth: OG_WIDTH - 2 * LEFT,
        fontSize: size,
        fontWeight: 600,
        lineHeight: LEADING,
        letterSpacing: -size * 0.045,
        textWrap: "balance",
      },
      card.title,
    ),
  ];
  if (card.lead)
    lines.push(
      el(
        "div",
        {
          marginTop: 22,
          maxWidth: card.kind === "home" ? 700 : 940,
          fontSize: 36,
          lineHeight: 1.3,
          letterSpacing: -0.7,
        },
        card.lead,
      ),
    );
  if (card.note)
    lines.push(
      el(
        "div",
        { marginTop: 20, fontSize: 28, lineHeight: 1.3, letterSpacing: -0.3, color: SOFT },
        card.note,
      ),
    );
  return el(
    "div",
    {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      width: OG_WIDTH,
      height: OG_HEIGHT,
      padding: `${TOP}px ${LEFT}px 0`,
      fontFamily: "Onest",
      color: INK,
    },
    lines,
  );
}

/** A number of its own for every name, 0 to 1. */
export function seedOf(name: string): number {
  let hash = 2166136261;
  for (const char of name) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  return (hash >>> 0) / 2 ** 32;
}

/** Turns a course that runs to the right into one that runs to the left. */
const mirrored = (course: Course): Course => course.map(([x, y, half]) => [OG_WIDTH - x, y, half]);

/** Where the river runs on a card whose text ends at `floor`, and where the salmon is in it. */
export function ogCourse(card: OgCard, floor: number): { course: Course; fish: number } {
  const [w, h] = [OG_WIDTH, OG_HEIGHT];
  if (card.kind === "home") {
    const half = 188;
    return {
      fish: 0.56,
      course: [
        [w + 260, -300, half],
        [w + 200, 30, half],
        [w * 0.98, h * 0.42, half],
        [w * 0.72, h * 0.74, half],
        [w * 0.42, h * 0.96, half],
        [w * 0.16, h * 1.2, half],
        [w * 0.1, h * 1.5, half],
      ],
    };
  }
  // Across the card under the text, higher on one side than on the other.
  const seed = seedOf(card.name);
  const room = h - floor;
  const half = Math.max(84, room * 0.44);
  const middle = floor + room * 0.56;
  const fall = room * (0.05 + 0.14 * seed);
  const bend = room * 0.1 * Math.sin(seed * 40);
  const course: Course = [
    [-380, -300, 100],
    [-380, middle - fall * 3, 100],
    [-190, middle - fall * 1.7, half * 0.9],
    [w * 0.14, middle - fall * 0.8, half],
    [w * 0.46, middle + bend, half],
    [w * 0.8, middle + fall * 0.5 - bend, half],
    [w + 60, middle + fall, half],
    [w + 250, middle + fall * 1.8, half * 0.9],
    [w + 380, h + 200, 100],
    [w + 380, h + 300, 100],
  ];
  const left = card.kind === "post" && seed > 0.5;
  const fish = 0.3 + 0.5 * ((seed * 7) % 1);
  return left ? { course: mirrored(course), fish: 1 - fish } : { course, fish };
}
