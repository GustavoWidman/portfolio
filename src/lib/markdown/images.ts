import { getImage } from "astro:assets";
import postImages, { animatedWebp, darkImages } from "virtual:post-images";
import { h } from "./hast";
import type { Element, ElementContent, Root } from "hast";
import type { ImageMetadata } from "astro";

/**
 * Rendered width of a post image (`blog.css`): the 640px column and 24px past it on each side,
 * the frame while that does not fit, and the full viewport under 720px.
 */
export const POST_IMAGE_SIZES =
  "(min-width: 736px) 688px, (min-width: 721px) calc(100vw - 48px), 100vw";
const WIDTHS = [480, 800, 1200, 1600];
const MAX_WIDTH = 1600;
/**
 * An image wider than this has more in it than a phone shows, and opens at up to `LOOK_WIDTH`.
 * One that is not wider than `WIDE` has no more than a wide window shows.
 */
const LOOK_FROM = 560;
const WIDE = 800;
const LOOK_WIDTH = 2800;
/**
 * Formats served as-is: SVGs (always `<img>`, never inlined) and GIFs, which also get a
 * lossless animated WebP `<source>` (`virtual:post-images`).
 */
const PASSTHROUGH = new Set(["gif", "svg"]);

const resolved = new Map<string, Promise<Element>>();

function metadataFor(path: string): ImageMetadata {
  const meta = (postImages as Record<string, ImageMetadata | undefined>)[path];
  if (!meta) throw new Error(`Image not found: ${path}`);
  return meta;
}

async function buildImage(path: string, alt: string): Promise<Element> {
  const meta = metadataFor(path);
  const base = {
    alt,
    width: meta.width,
    height: meta.height,
    // WebKit drops the ratio of `width`/`height` for an image that fails to load; the box keeps it.
    style: `aspect-ratio: ${meta.width} / ${meta.height}`,
    decoding: "async",
    // a dark theme does not dim a dark picture
    ...(darkImages.has(path) && { dataDark: "" }),
  };
  if (PASSTHROUGH.has(meta.format)) {
    const img: Element = {
      type: "element",
      tagName: "img",
      properties: { src: meta.src, ...base },
      children: [],
    };
    const webp = animatedWebp[path];
    if (!webp) return img;
    // The GIF stays the <img>: it is what browsers without animated WebP show.
    return {
      type: "element",
      tagName: "picture",
      properties: {},
      children: [
        {
          type: "element",
          tagName: "source",
          properties: { type: "image/webp", srcSet: webp },
          children: [],
        },
        img,
      ],
    };
  }
  const width = Math.min(meta.width, MAX_WIDTH);
  const widths = [...WIDTHS.filter((w) => w < width), width];
  const [avif, webp] = await Promise.all(
    (["avif", "webp"] as const).map((format) =>
      getImage({ src: meta, width, widths, sizes: POST_IMAGE_SIZES, format }),
    ),
  );
  return {
    type: "element",
    tagName: "picture",
    properties: {},
    children: [
      {
        type: "element",
        tagName: "source",
        properties: { type: "image/avif", srcSet: avif.srcSet.attribute, sizes: POST_IMAGE_SIZES },
        children: [],
      },
      {
        type: "element",
        tagName: "img",
        properties: {
          src: webp.src,
          srcSet: webp.srcSet.attribute,
          sizes: POST_IMAGE_SIZES,
          ...base,
        },
        children: [],
      },
    ],
  };
}

/** Where the image is to be had as large as it reads well, if that is more than the post shows. */
async function largeImage(path: string): Promise<string | undefined> {
  const meta = metadataFor(path);
  if (meta.width <= LOOK_FROM) return undefined;
  if (PASSTHROUGH.has(meta.format)) return animatedWebp[path] ?? meta.src;
  const width = Math.min(meta.width, LOOK_WIDTH);
  return (await getImage({ src: meta, width, format: "webp" })).src;
}

function imageElement(path: string, alt: string): Promise<Element> {
  const key = `${path}\0${alt}`;
  let element = resolved.get(key);
  if (!element) {
    element = buildImage(path, alt);
    resolved.set(key, element);
  }
  return element;
}

function findImg(node: Element): Element | undefined {
  if (node.tagName === "img") return node;
  for (const child of node.children) {
    if (child.type === "element") {
      const img = findImg(child);
      if (img) return img;
    }
  }
  return undefined;
}

/**
 * Replaces every `<img data-local-image>` in a rendered body with an optimized image:
 * `<picture>` with AVIF and WebP `srcset`s for raster images, the original file for SVG, and
 * the GIF with its animated WebP. Every image is lazy: a post opens with its title, excerpt
 * and text, so no image is the largest paint, and an eager one would share the link with the
 * page's fonts. One with more in it than the column shows is a link to a larger one, which
 * `src/scripts/look.ts` opens over the page; `closeLabel` is what its button says.
 */
export async function resolveLocalImages(tree: Root, closeLabel: string): Promise<void> {
  const visit = async (parent: Root | Element): Promise<void> => {
    const children = parent.children as ElementContent[];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child.type !== "element") continue;
      const path = child.tagName === "img" ? child.properties.dataLocalImage : undefined;
      if (typeof path === "string") {
        const shared = await imageElement(path, String(child.properties.alt ?? ""));
        const element = structuredClone(shared);
        const img = findImg(element);
        if (img) img.properties.loading = "lazy";
        const large = await largeImage(path);
        children[i] = large
          ? h(
              "a",
              {
                href: large,
                dataLook: closeLabel,
                ...(metadataFor(path).width <= WIDE && { dataSmall: "" }),
              },
              [element],
            )
          : element;
        continue;
      }
      await visit(child);
    }
  };
  await visit(tree);
}
