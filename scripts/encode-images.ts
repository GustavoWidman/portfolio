/**
 * Encodes post images ahead of a build: every file `src/lib/markdown/image-files.ts` makes of
 * the images in the given directories, named after the content of its source. A build with
 * `PORTFOLIO_IMAGES=<dir>` takes them from there and encodes nothing. It needs sharp and that
 * module, not the rest of the site, so the Nix package encodes the images of each post in a
 * derivation that only changes with them.
 *
 * Usage: bun scripts/encode-images.ts --out <dir> <directory of images>...
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import sharp from "sharp";

import {
  encodeAnimated,
  encodedName,
  encodeImage,
  imageFiles,
} from "../src/lib/markdown/image-files";

const { values, positionals } = parseArgs({
  options: { out: { type: "string" } },
  allowPositionals: true,
});
const out = values.out;
if (!out || positionals.length === 0) {
  console.error("usage: bun scripts/encode-images.ts --out <dir> <directory of images>...");
  process.exit(2);
}
mkdirSync(out, { recursive: true });

/** Writes every file made of one image and says how many there are. */
async function encode(path: string): Promise<number> {
  const source = readFileSync(path);
  if (path.endsWith(".gif")) {
    writeFileSync(join(out!, encodedName(source, "animated")), await encodeAnimated(source));
    return 1;
  }
  const { autoOrient } = await sharp(source).metadata();
  const files = imageFiles(autoOrient);
  await Promise.all(
    files.map(async (file) => {
      writeFileSync(join(out!, encodedName(source, file)), await encodeImage(source, file));
    }),
  );
  return files.length;
}

const images = positionals.flatMap((dir) =>
  readdirSync(dir)
    .filter((name) => /\.(gif|jpe?g|png|webp|avif)$/.test(name))
    .map((name) => join(dir, name)),
);
const counts = await Promise.all(images.map(encode));
console.log(`${counts.reduce((a, b) => a + b, 0)} files of ${images.length} images in ${out}`);
