/**
 * Characters of a font as SVG path data, each centred on its own ink (or on its cell, for
 * running text) and scaled to a font size of 1, y down.
 */
import harfbuzz from "harfbuzzjs";

export interface Outlines {
  /** Path of a character centred on its ink, to turn about its middle. */
  mark(char: string): string;
  /** Path of a character in its place on the line, centred between baseline and x-height. */
  letter(char: string): string;
}

/** Half the x-height of Commit Mono: what a letter leans on when its line bends. */
const MIDDLE = 0.27;

export async function outlines(font: Uint8Array): Promise<Outlines> {
  const hb = await harfbuzz;
  const face = hb.createFace(hb.createBlob(font), 0);
  const scaled = hb.createFont(face);
  const known = new Map<string, { path: string; advance: number }>();

  const draw = (char: string): { path: string; advance: number } => {
    let found = known.get(char);
    if (!found) {
      const buffer = hb.createBuffer();
      buffer.addText(char);
      buffer.guessSegmentProperties();
      hb.shape(scaled, buffer, "calt=0,liga=0");
      const [glyph] = buffer.json();
      buffer.destroy();
      if (!glyph?.g) throw new Error(`no glyph for ${JSON.stringify(char)}`);
      known.set(char, (found = { path: scaled.glyphToPath(glyph.g), advance: glyph.ax }));
    }
    return found;
  };

  const place = (path: string, dx: number, dy: number): string => {
    let across = true;
    return path.replace(/-?\d+(?:\.\d+)?/g, (number) => {
      const value = (across ? Number(number) + dx : dy - Number(number)) / face.upem;
      across = !across;
      return value.toFixed(4);
    });
  };

  return {
    mark(char) {
      const { path } = draw(char);
      const numbers = (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const xs = numbers.filter((_, i) => i % 2 === 0);
      const ys = numbers.filter((_, i) => i % 2 === 1);
      const middle = (values: number[]): number => (Math.min(...values) + Math.max(...values)) / 2;
      return place(path, -middle(xs), middle(ys));
    },
    letter(char) {
      const { path, advance } = draw(char);
      return place(path, -advance / 2, MIDDLE * face.upem);
    },
  };
}
