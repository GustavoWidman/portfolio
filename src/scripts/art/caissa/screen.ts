/** The WebGL side of the board: three passes from a list of pieces to printed characters. */
import { rgb, token } from "../ink";
import { link, webgl } from "../link";
import { CELLS, FULL, GLYPHS, INK, MAX_PIECES, SCENE } from "./shaders";
import type { Program } from "../link";
import type { View } from "./view";

/** What the scene needs to know of a moment. Arrays are written in place, never replaced. */
export interface Scene {
  pos: Float32Array;
  turn: Float32Array;
  ink: Float32Array;
  count: number;
  /** Squares to mark with a dot and with a ring, one bit each. */
  marks: number;
  rings: number;
  mark: number;
  from: number;
  focus: number;
  shown: number;
  time: number;
}

export class Screen {
  private readonly textures: WebGLTexture[];
  private readonly targets: WebGLFramebuffer[];
  private cell: [number, number] = [6, 10];
  private grid: [number, number] = [1, 1];
  private dark = 0;

  private constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly passes: readonly [scene: Program, cells: Program, ink: Program],
    private readonly canvas: HTMLCanvasElement,
    private readonly font: string,
  ) {
    this.textures = [0, 1, 2].map(() => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      return texture;
    });
    this.targets = [0, 1].map(() => gl.createFramebuffer());
  }

  static async open(canvas: HTMLCanvasElement, font: string): Promise<Screen> {
    const gl = webgl(canvas, {
      alpha: true,
      antialias: false,
      powerPreference: "low-power",
    });
    if (!gl) throw new Error("no webgl2");
    const passes = await link(gl, [
      [FULL, SCENE],
      [FULL, CELLS],
      [FULL, INK],
    ]);
    return new Screen(gl, passes as [Program, Program, Program], canvas, font);
  }

  /** Lays out the cells and draws the glyph sheet for `size`, the font size in CSS pixels. */
  resize(width: number, height: number, dpr: number, size: number): void {
    const { gl, canvas } = this;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const w = Math.max(3, Math.round(size * 0.6 * dpr));
    const h = Math.max(5, Math.round(size * dpr));
    this.cell = [w, h];
    this.grid = [Math.ceil(canvas.width / w), Math.ceil(canvas.height / h)];

    const sheet = document.createElement("canvas");
    sheet.width = w * GLYPHS.length;
    sheet.height = h * 2;
    const pen = sheet.getContext("2d", { willReadFrequently: true })!;
    pen.textBaseline = "alphabetic";
    [400, 700].forEach((weight, row) => {
      pen.font = `${weight} ${w / 0.6}px ${this.font}`;
      [...GLYPHS].forEach((glyph, i) => pen.fillText(glyph, i * w, row * h + h * 0.78));
    });
    const image = pen.getImageData(0, 0, sheet.width, h);
    const shape = new Float32Array(GLYPHS.length * 6);
    let most = 0;
    for (let i = 0; i < GLYPHS.length; i++)
      for (let zone = 0; zone < 6; zone++) {
        const row = zone % 3;
        const left = i * w + (zone > 2 ? w / 2 : 0);
        let sum = 0;
        for (let y = Math.floor((row * h) / 3); y < Math.floor(((row + 1) * h) / 3); y++)
          for (let x = Math.floor(left); x < Math.floor(left + w / 2); x++)
            sum += image.data[(y * sheet.width + x) * 4 + 3]!;
        shape[i * 6 + zone] = sum;
        most = Math.max(most, sum);
      }
    for (let i = 0; i < shape.length; i++) shape[i] = Math.min(1, (shape[i]! / most) * 1.12);

    gl.bindTexture(gl.TEXTURE_2D, this.textures[2]!);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    const sizes = [
      [this.grid[0] * 2, this.grid[1] * 3],
      [this.grid[0], this.grid[1]],
    ];
    sizes.forEach(([across = 1, down = 1], i) => {
      gl.bindTexture(gl.TEXTURE_2D, this.textures[i]!);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, across, down, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets[i]!);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        this.textures[i]!,
        0,
      );
    });

    const [, cells, ink] = this.passes;
    cells.use();
    gl.uniform3fv(cells.at("uShape"), shape);
    ink.use();
    gl.uniform2f(ink.at("uCell"), w, h);
    gl.uniform1f(ink.at("uTall"), canvas.height);
    gl.uniform1i(ink.at("uSheet"), 1);
  }

  look(view: View, dpr: number): void {
    const { gl } = this;
    const [pass] = this.passes;
    const [w, h] = this.cell;
    const tall = this.grid[1] * h;
    pass.use();
    gl.uniform3f(pass.at("uView"), view.focal * dpr, view.x * dpr, tall - view.y * dpr);
    gl.uniform2f(pass.at("uSample"), w / 2, h / 3);
    gl.uniform1f(pass.at("uLine"), ((w / 2 / dpr) * 15 * 0.55) / view.focal); // half a sample, on the board
    gl.uniform3fv(pass.at("uEye"), view.eye);
    gl.uniform3fv(pass.at("uRight"), view.right);
    gl.uniform3fv(pass.at("uUp"), view.up);
    gl.uniform3fv(pass.at("uAhead"), view.ahead);
  }

  colours(root: Element, dark: boolean): void {
    const { gl } = this;
    this.dark = dark ? 1 : 0;
    const [, , pass] = this.passes;
    pass.use();
    const names = dark
      ? {
          uBoard: "--water-2",
          uDeep: "--water-2",
          uWhite: "--fg",
          uBlack: "--water",
          uSalmon: "--salmon",
        }
      : {
          uBoard: "--water-2",
          uDeep: "--water",
          uWhite: "--water",
          uBlack: "--fg",
          uSalmon: "--salmon",
        };
    for (const [name, colour] of Object.entries(names))
      gl.uniform3fv(pass.at(name), rgb(token(colour, root)));
  }

  clear(): void {
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  draw(scene: Scene): void {
    const { gl, passes, textures, targets, grid } = this;
    const [pass, cells, ink] = passes;
    gl.disable(gl.BLEND);
    pass.use();
    gl.uniform4fv(pass.at("uPos"), scene.pos);
    gl.uniform4fv(pass.at("uTurn"), scene.turn);
    gl.uniform2fv(pass.at("uInk"), scene.ink);
    gl.uniform1i(pass.at("uCount"), Math.min(scene.count, MAX_PIECES));
    gl.uniform1i(pass.at("uMarks"), scene.marks);
    gl.uniform1i(pass.at("uRings"), scene.rings);
    gl.uniform1f(pass.at("uMark"), scene.mark);
    gl.uniform1f(pass.at("uFrom"), scene.from);
    gl.uniform1f(pass.at("uFocus"), scene.focus);
    gl.uniform1f(pass.at("uShow"), scene.shown);
    gl.uniform1f(pass.at("uTime"), scene.time);
    gl.uniform1f(pass.at("uDark"), this.dark);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0]!);
    gl.viewport(0, 0, grid[0] * 2, grid[1] * 3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    cells.use();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures[2]!);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[0]!);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets[1]!);
    gl.viewport(0, 0, grid[0], grid[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    ink.use();
    gl.bindTexture(gl.TEXTURE_2D, textures[1]!);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
