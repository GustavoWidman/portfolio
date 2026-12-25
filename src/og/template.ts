/**
 * Visual template of the Open Graph images (1200x630 PNG). Everything that decides how a
 * card looks lives in this module: size, fonts, colors and the element tree handed to
 * satori. `src/og/images.ts` decides which cards exist and fills `OgCard`.
 *
 * The card is the opening of the site: a large lowercase title on paper, and the river
 * running along the bottom in characters.
 */

/** Element tree in the React-element shape satori renders (no React involved). */
export interface OgElement {
  type: string;
  props: { style?: OgStyle; children?: OgChild | OgChild[] };
}
export type OgChild = OgElement | string;
export type OgStyle = Record<string, string | number>;

/** Content of one card. Every string is already localized. */
export interface OgCard {
  /** Small text above the title, on the left. */
  eyebrow: string;
  title: string;
  /** Muted text under the title, clamped to two lines. */
  subtitle: string;
  /** Small text above the title, on the right (address or date). */
  meta: string;
}

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const ONEST = "@fontsource-variable/onest/files/onest-latin-wght-normal.woff2";
const COMMIT_MONO = "@fontsource/commit-mono/files/commit-mono-latin-400-normal.woff2";

/**
 * Font files: the site's own Onest (variable) and Commit Mono, latin subsets, resolved from
 * node_modules. Satori reads the `wght` axis of a variable font, and needs an entry for
 * every weight a style uses; text is converted to outlines in the SVG.
 */
export const OG_FONTS = [
  { name: "Onest", weight: 400, file: ONEST },
  { name: "Onest", weight: 600, file: ONEST },
  { name: "Commit Mono", weight: 400, file: COMMIT_MONO },
] as const;

/** Color tokens of the light palette in `src/styles/global.css`. */
const COLORS = {
  ground: "#f3f6f5",
  ink: "#14211f",
  soft: "#4b5b59",
  water: "#78a3a6",
  deep: "#12454f",
};

const PADDING = 72;

function el(type: string, style: OgStyle, children?: OgChild | OgChild[]): OgElement {
  return { type, props: { style, children } };
}

/** Title size steps by length, so long titles wrap to at most three lines. */
function titleSize(title: string): number {
  if (title.length <= 16) return 148;
  if (title.length <= 28) return 96;
  if (title.length <= 52) return 76;
  return 60;
}

const COLUMNS = 125;
const ROWS = 10;
const CELL = { width: 9.6, height: 19 };

/** One layer of the river: the characters whose depth falls in this layer, blanks elsewhere. */
function river(layer: 0 | 1): string[] {
  return Array.from({ length: ROWS }, (_, row) => {
    let line = "";
    for (let column = 0; column < COLUMNS; column++) {
      const x = column / COLUMNS;
      const bank = 1.9 + 1.2 * Math.sin(x * 5.2 + 0.6) + 0.5 * Math.sin(x * 13 + 2);
      const depth = row - bank;
      const current = Math.sin(x * 26 + row * 2.1 + 1.6 * Math.sin(x * 7 + row * 0.7));
      const slope = Math.cos(x * 5.2 + 0.6);
      const wet = depth > 0 && current > -0.2 - Math.min(depth, 3) * 0.2;
      const deep = current > 0.45;
      const glyph = Math.abs(slope) < 0.35 ? "-" : depth < 1 ? "~" : current > 0.85 ? "=" : "~";
      line += wet && deep === (layer === 1) ? glyph : "\u00a0";
    }
    return line;
  });
}

const LAYERS = [river(0), river(1)] as const;

function water(lines: readonly string[], color: string): OgElement {
  return el(
    "div",
    { position: "absolute", left: 0, bottom: -6, display: "flex", flexDirection: "column", color },
    lines.map((line) =>
      el(
        "div",
        {
          height: CELL.height,
          fontFamily: "Commit Mono",
          fontSize: CELL.width / 0.6,
          lineHeight: 1,
          whiteSpace: "pre",
        },
        line,
      ),
    ),
  );
}

export function ogTemplate(card: OgCard): OgElement {
  const size = titleSize(card.title);
  return el(
    "div",
    {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      width: OG_WIDTH,
      height: OG_HEIGHT,
      padding: `${PADDING - 12}px ${PADDING}px 0`,
      backgroundColor: COLORS.ground,
      fontFamily: "Onest",
      color: COLORS.ink,
      overflow: "hidden",
    },
    [
      water(LAYERS[0], COLORS.water),
      water(LAYERS[1], COLORS.deep),
      el(
        "div",
        {
          display: "flex",
          justifyContent: "space-between",
          width: OG_WIDTH - 2 * PADDING,
          fontSize: 27,
          letterSpacing: -0.3,
          color: COLORS.soft,
        },
        [el("div", {}, card.eyebrow), el("div", {}, card.meta)],
      ),
      el(
        "div",
        {
          marginTop: size > 100 ? 62 : 48,
          marginLeft: -size * 0.04,
          maxWidth: OG_WIDTH - 2 * PADDING,
          fontSize: size,
          fontWeight: 600,
          lineHeight: 1.03,
          letterSpacing: -size * 0.045,
          lineClamp: 3,
        },
        card.title,
      ),
      el(
        "div",
        {
          marginTop: 26,
          maxWidth: 960,
          fontSize: 30,
          lineHeight: 1.38,
          letterSpacing: -0.3,
          color: COLORS.soft,
          lineClamp: 2,
        },
        card.subtitle,
      ),
    ],
  );
}
