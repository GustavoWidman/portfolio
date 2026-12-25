import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { renderAsync } from "@resvg/resvg-js";
import satori from "satori";
import { decompress } from "wawoff2";

import { OG_FONTS, OG_HEIGHT, OG_WIDTH, ogTemplate } from "./template";
import type { OgCard } from "./template";

export type OgRenderer = (card: OgCard) => Promise<Buffer>;

/**
 * The font as TrueType without its `ltag` table (language names, no use here): satori's font
 * parser assigns an undeclared variable when it meets one, which throws in strict mode.
 */
async function readFont(file: string): Promise<Buffer> {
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

/** One after another: the WebAssembly decoder hands out views of one shared memory. */
async function readFonts(resolve: (file: string) => string): Promise<Font[]> {
  const fonts: Font[] = [];
  for (const { name, weight, file } of OG_FONTS)
    fonts.push({ name, weight, style: "normal", data: await readFont(resolve(file)) });
  return fonts;
}

/**
 * Returns a function that renders a card to PNG: satori lays the template out as SVG
 * (text becomes outlines), resvg rasterizes it without system fonts, so the output only
 * depends on the template, the card and the bundled font files.
 *
 * `root` is the project root; font files are resolved from its node_modules.
 */
export function createOgRenderer(root: string): OgRenderer {
  const require = createRequire(join(root, "package.json"));
  const loading = readFonts((file) => require.resolve(file));

  return async (card) => {
    const fonts = await loading;
    const svg = await satori(ogTemplate(card), { width: OG_WIDTH, height: OG_HEIGHT, fonts });
    const image = await renderAsync(svg, {
      fitTo: { mode: "original" },
      font: { loadSystemFonts: false },
    });
    return image.asPng();
  };
}
