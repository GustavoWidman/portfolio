/** Astro's image service for post images: its URLs and attributes, and the encoding of `image-files`. */
import sharpService from "astro/assets/services/sharp";
import type { LocalImageService } from "astro";

import { encodedAhead, encodeImage } from "./image-files";

const service: LocalImageService = {
  ...sharpService,
  async transform(source, { src, width, height, format }, _config, logger) {
    try {
      if (!width || !height || (format !== "avif" && format !== "webp")) {
        throw new Error(`needs a size, and AVIF or WebP, not ${width}x${height} ${format}`);
      }
      const file = { width, height, format } as const;
      return { data: encodedAhead(source, file) ?? (await encodeImage(source, file)), format };
    } catch (error) {
      // Astro reports only that the image could not be transformed.
      logger.error(`${src}: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  },
};

export default service;
