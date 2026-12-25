/**
 * The files a post image is served as, and how each is encoded. It imports nothing but sharp,
 * so `scripts/encode-images.ts` can write them ahead of a build, without the rest of the site.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

/** One encoding of a raster image. */
export interface ImageFile {
  width: number;
  height: number;
  format: "avif" | "webp";
}

const WIDTHS = [480, 800, 1200, 1600];
const MAX_WIDTH = 1600;
/** An image wider than this has more in it than a phone shows, and opens at up to `LOOK_WIDTH`. */
const LOOK_FROM = 560;
const LOOK_WIDTH = 2800;

/** Widths of the `srcset` of an image, the widest last. */
export function postWidths(width: number): number[] {
  const widest = Math.min(width, MAX_WIDTH);
  return [...WIDTHS.filter((w) => w < widest), widest];
}

/** Whether an image has more in it than a phone shows, so a post links to a larger one. */
export function opensLarge(width: number): boolean {
  return width > LOOK_FROM;
}

/** Width of the WebP the viewer opens. */
export function lookWidth(width: number): number {
  return Math.min(width, LOOK_WIDTH);
}

/**
 * Every file a post makes of a raster image. The heights are those Astro asks for: it rounds
 * the size of the widest file, and takes the others of a `srcset` from that one's shape.
 */
export function imageFiles(image: { width: number; height: number }): ImageFile[] {
  const widths = postWidths(image.width);
  const at = (width: number, shape: { width: number; height: number }) => ({
    width,
    height: Math.round(width / (shape.width / shape.height)),
  });
  const widest = at(widths.at(-1)!, image);
  const large = lookWidth(image.width);
  return [
    ...widths.flatMap((width): ImageFile[] => [
      { ...at(width, widest), format: "avif" },
      { ...at(width, widest), format: "webp" },
    ]),
    ...(opensLarge(image.width) && !widths.includes(large)
      ? [{ ...at(large, image), format: "webp" as const }]
      : []),
  ];
}

/** Name of an encoded file in a directory of them: the content of its source, then the encoding. */
export function encodedName(source: Uint8Array, file: ImageFile | "animated"): string {
  const hash = createHash("sha256").update(source).digest("hex").slice(0, 32);
  const kind =
    file === "animated" ? "animated.webp" : `${file.width}x${file.height}.${file.format}`;
  return `${hash}-${kind}`;
}

export function encodeImage(
  source: Uint8Array,
  { width, height, format }: ImageFile,
): Promise<Buffer> {
  return sharp(source, { failOn: "none" })
    .rotate()
    .resize({ width, height, withoutEnlargement: true })
    .toFormat(format)
    .toBuffer();
}

/**
 * Lossless animated WebP of a GIF: the same frames, pixel for pixel, with the same delays and
 * loop count, about 30% smaller.
 */
export function encodeAnimated(gif: Uint8Array): Promise<Buffer> {
  return sharp(gif, { animated: true, limitInputPixels: false })
    .webp({ lossless: true, effort: 4 })
    .toBuffer();
}

/**
 * The file `PORTFOLIO_IMAGES` holds for a source, or undefined without that variable. A build
 * that names a directory expects every image in it: one that is missing is an error, not a
 * reason to spend minutes encoding.
 */
export function encodedAhead(source: Uint8Array, file: ImageFile | "animated"): Buffer | undefined {
  const dir = process.env.PORTFOLIO_IMAGES;
  if (!dir) return undefined;
  const path = join(dir, encodedName(source, file));
  if (!existsSync(path)) {
    throw new Error(`${path} is missing: write it with scripts/encode-images.ts`);
  }
  return readFileSync(path);
}
