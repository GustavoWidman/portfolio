/** Draws characters along lines on a 2D canvas, from a sheet of glyphs in the page's inks. */
import { token } from "../ink";

export class Pen {
  readonly context: CanvasRenderingContext2D;
  width = 1;
  height = 1;
  private sheet = document.createElement("canvas");
  private scale = 1;
  private box = 1;

  /** `inks` are colour tokens; the index of one is how it is asked for. */
  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly font: string,
    private readonly glyphs: string,
    private readonly inks: string[],
    private size = 12,
  ) {
    this.context = canvas.getContext("2d")!;
  }

  resize(width: number, height: number, dpr: number, size: number): void {
    this.width = width;
    this.height = height;
    this.size = size;
    this.scale = Math.min(dpr, 2);
    this.canvas.width = Math.round(width * this.scale);
    this.canvas.height = Math.round(height * this.scale);
    this.colours();
  }

  /** Draws the sheet again: a row per ink, a column per glyph. */
  colours(): void {
    this.box = Math.ceil(this.size * this.scale * 1.5);
    this.sheet.width = this.box * this.glyphs.length;
    this.sheet.height = this.box * this.inks.length;
    const pen = this.sheet.getContext("2d")!;
    pen.textAlign = "center";
    pen.textBaseline = "alphabetic";
    pen.font = `700 ${this.size * this.scale}px ${this.font}`;
    this.inks.forEach((ink, row) => {
      pen.fillStyle = token(ink, this.canvas);
      [...this.glyphs].forEach((glyph, i) => {
        // Every glyph is centred on its own ink, so a dash and a wave ride the same line.
        const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } =
          pen.measureText(glyph);
        pen.fillText(glyph, (i + 0.5) * this.box, (row + 0.5) * this.box + (up - down) / 2);
      });
    });
  }

  /** Gives the glyphs that are drawn already the colours of the page as they are now. */
  tint(): void {
    const pen = this.sheet.getContext("2d")!;
    this.inks.forEach((ink, row) => {
      pen.save();
      pen.beginPath();
      pen.rect(0, row * this.box, this.sheet.width, this.box);
      pen.clip();
      pen.globalCompositeOperation = "source-in";
      pen.fillStyle = token(ink, this.canvas);
      pen.fillRect(0, row * this.box, this.sheet.width, this.box);
      pen.restore();
    });
  }

  clear(): void {
    this.context.setTransform(1, 0, 0, 1, 0, 0);
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** One glyph (its index) at a point, turned by `angle`. */
  put(glyph: number, x: number, y: number, angle: number, ink: number, alpha: number): void {
    if (alpha < 0.02) return;
    const { context, box, scale } = this;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    context.globalAlpha = Math.min(1, alpha);
    context.setTransform(cos, sin, -sin, cos, x * scale, y * scale);
    context.drawImage(this.sheet, glyph * box, ink * box, box, box, -box / 2, -box / 2, box, box);
  }
}
