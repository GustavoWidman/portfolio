/**
 * What the river and the sea tell each other. Each draws its own water, and the salmon goes
 * from the one into the other.
 */
export interface Guest {
  /** Its body as the shaders take it, on the page: the ends of its parts, the room they take, a box around it. */
  segments: Float32Array;
  radii: Float32Array;
  box: Float32Array;
  /** How much of it is seen. */
  light: number;
  /** Its shadow on the water: how far from the body, and how dark. */
  shade: Float32Array;
  /** Out of the water. */
  aloft: boolean;
}

export interface Sea {
  /** Whether its water has come to the screen. */
  ready: () => boolean;
  /** The salmon leaves the water here, on the page, or comes back into it, on its way right (1) or left (-1). */
  splash: (which: "out" | "in", x: number, y: number, way: number) => void;
}

export const tide: { sea?: Sea | undefined; guest?: Guest | undefined } = {};
