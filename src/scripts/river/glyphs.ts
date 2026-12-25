/**
 * The characters of the water. Each lies along the current: flat ones where it runs sideways,
 * strokes where it falls. `angle` is the slope the character has by itself, in radians with y
 * down; what is left between it and the current is turned. `size` evens out how long the
 * strokes look next to each other.
 */
export const GLYPHS = [
  { char: "-", angle: 0, size: 1 },
  { char: "~", angle: 0, size: 0.94 },
  { char: "=", angle: 0, size: 0.94 },
  { char: "/", angle: -1.107, size: 0.66 },
  { char: "\\", angle: 1.107, size: 0.66 },
  { char: "|", angle: Math.PI / 2, size: 0.52 },
  { char: "'", angle: Math.PI / 2, size: 1 },
  { char: ".", angle: 0, size: 1 },
] as const;
