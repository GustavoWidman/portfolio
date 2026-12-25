import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { renderAsync } from "@resvg/resvg-js";
import satori from "satori";
import { decompress } from "wawoff2";

import { outlines } from "./outlines";
import { riverSvg } from "./river";
import {
  GROUND,
  OG_FONTS,
  OG_HEIGHT,
  OG_WIDTH,
  PAINT,
  RIVER_FONTS,
  ogCourse,
  ogTemplate,
  seedOf,
} from "./template";
import type { Stone } from "../scripts/river/solve";
import type { Outlines } from "./outlines";
import type { OgCard } from "./template";

export type OgRenderer = (card: OgCard) => Promise<Buffer>;

/**
 * The font as TrueType without its `ltag` table (language names, no use here): satori's font
 * parser assigns an undeclared variable when it meets one, which throws in strict mode.
 */
export async function readFont(file: string): Promise<Buffer> {
  const font = Buffer.from(await decompress(readFileSync(file)));
  const tables = font.readUInt16BE(4);
  for (let entry = 12; entry < 12 + tables * 16; entry += 16) {
    if (font.toString("latin1", entry, entry + 4) === "ltag") font.write("none", entry, "latin1");
  }
  return font;
}

interface Font {
  name: string;
  weight: 400 | 600;
  style: "normal";
  data: Buffer;
}

interface Fonts {
  text: Font[];
  river: { regular: Outlines; bold: Outlines };
}

/** One after another: the WebAssembly decoder hands out views of one shared memory. */
async function readFonts(resolve: (file: string) => string): Promise<Fonts> {
  const text: Font[] = [];
  for (const { name, weight, file } of OG_FONTS)
    text.push({ name, weight, style: "normal", data: await readFont(resolve(file)) });
  const regular = await outlines(await readFont(resolve(RIVER_FONTS.regular)));
  const bold = await outlines(await readFont(resolve(RIVER_FONTS.bold)));
  return { text, river: { regular, bold } };
}

/**
 * The lines of text of an SVG, as boxes: what the river parts round. The shapes of a path are
 * its letters; those of one line overlap up and down, or lie within `near` of each other.
 */
export function textLines(svg: string, near: number): Stone[] {
  const lines: Stone[] = [];
  for (const [, d] of svg.matchAll(/<path[^>]* d="([^"]+)"/g)) {
    const own: Stone[] = [];
    for (const shape of d!.split("M").slice(1)) {
      const numbers = (shape.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const xs = numbers.filter((_, i) => i % 2 === 0);
      const ys = numbers.filter((_, i) => i % 2 === 1);
      const box = {
        left: Math.min(...xs),
        right: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
      };
      const middle = (box.top + box.bottom) / 2;
      const line = own.find(({ top, bottom }) => middle > top - near && middle < bottom + near);
      if (!line) own.push(box);
      else {
        line.left = Math.min(line.left, box.left);
        line.right = Math.max(line.right, box.right);
        line.top = Math.min(line.top, box.top);
        line.bottom = Math.max(line.bottom, box.bottom);
      }
    }
    lines.push(...own);
  }
  return lines;
}

/**
 * Returns a function that renders a card to PNG: satori lays the text out as outlines, the
 * river is solved round them, and resvg rasterizes both without system fonts, so the output
 * only depends on the template, the card and the bundled font files.
 *
 * `root` is the project root; font files are resolved from its node_modules.
 */
export function createOgRenderer(root: string): OgRenderer {
  const require = createRequire(join(root, "package.json"));
  const loading = readFonts((file) => require.resolve(file));

  return async (card) => {
    const fonts = await loading;
    const size = { width: OG_WIDTH, height: OG_HEIGHT };
    const text = await satori(ogTemplate(card), { ...size, fonts: fonts.text });
    const stones = textLines(text, 6);
    const floor = Math.max(...stones.map(({ bottom }) => bottom));
    const river = riverSvg(
      { ...size, ...ogCourse(card, floor), words: card.words, seed: seedOf(card.name) * 1000 },
      stones,
      fonts.river,
      PAINT,
    );
    const svg = text.replace(
      /^<svg[^>]*>/,
      (head) => `${head}<rect width="100%" height="100%" fill="${GROUND}"/>${river}`,
    );
    const image = await renderAsync(svg, {
      fitTo: { mode: "original" },
      font: { loadSystemFonts: false },
    });
    return image.asPng();
  };
}
