/** Characters for WebGL: a sheet with the regular and the bold cut, and the shader that inks them. */

/** `size` evens out how large the characters look next to each other. */
export interface Letter {
  char: string;
  size: number;
}

/** Paints a character out of the sheet; `vBold` is how much of the bold cut there is in it. */
export const INK = `#version 300 es
precision mediump float;uniform sampler2D uAtlas;in vec2 vUv;flat in float vBold;flat in vec4 vInk;out vec4 o;
void main(){vec2 t=texture(uAtlas,vUv).rg;float a=mix(t.r,t.g,vBold)*vInk.a;o=vec4(vInk.rgb*a,a);}`;

/**
 * Draws the characters into a texture, side by side, each centred on its own ink so that it can
 * turn about its middle. Gives back the size of one of them, with its room, in CSS pixels.
 */
export function letters(
  gl: WebGL2RenderingContext,
  texture: WebGLTexture,
  chars: readonly Letter[],
  font: number,
  family: string,
  dpr: number,
): number {
  const side = Math.ceil(font * 1.7 * dpr);
  const sheet = document.createElement("canvas");
  sheet.width = side * chars.length;
  sheet.height = side;
  const ink = sheet.getContext("2d", { willReadFrequently: true })!;
  ink.textBaseline = "alphabetic";
  ink.globalCompositeOperation = "lighter";
  for (const [weight, colour] of [
    [400, "#f00"],
    [700, "#0f0"],
  ] as const) {
    ink.fillStyle = colour;
    chars.forEach(({ char, size }, i) => {
      ink.font = `${weight} ${font * size * dpr}px ${family}`;
      const box = ink.measureText(char);
      ink.fillText(
        char,
        (i + 0.5) * side + (box.actualBoundingBoxLeft - box.actualBoundingBoxRight) / 2,
        side / 2 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2,
      );
    });
  }
  // The text is anti-aliased into the alpha channel; the colours tell the weights apart.
  const { data } = ink.getImageData(0, 0, sheet.width, side);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = (data[i]! * data[i + 3]!) / 255;
    data[i + 1] = (data[i + 1]! * data[i + 3]!) / 255;
    data[i + 3] = 255;
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, sheet.width, side, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) {
    gl.texParameteri(gl.TEXTURE_2D, name, value);
  }
  return side / dpr;
}
