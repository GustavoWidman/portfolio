/** From the trough to the crest: glyphs whose ink sits higher and higher in the line. */
const GLYPHS = "_.-~'";

/** One line of water: each column shows the glyph at the height of the swell there. */
export function swell(columns: number, time: number): string {
  let line = "";
  for (let x = 0; x < columns; x++) {
    // Stretches of open water between livelier ones.
    const set = 0.78 + 0.22 * Math.sin(x * 0.043 + time * 0.09);
    const height =
      set *
      (0.72 * Math.sin(x * 0.45 - time * 0.7) + 0.28 * Math.sin(x * 0.17 + time * 0.35 + 1.3));
    line += GLYPHS[Math.round((0.5 + 0.5 * height) * (GLYPHS.length - 1))];
  }
  return line;
}
