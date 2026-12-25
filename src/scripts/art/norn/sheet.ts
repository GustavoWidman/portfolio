import { owe } from "../../spare";
import { MARKS } from "./engrave";

/** Every character of the pictures drawn once per tone, to be copied from. */
export interface Sheet {
  canvas: HTMLCanvasElement;
  /** Size of a cell in device pixels. */
  cw: number;
  ch: number;
}

/** `cw` device pixels wide; the heavier tones are set in bold. */
export function drawSheet(
  cw: number,
  ch: number,
  font: string,
  tones: { color: string; bold?: boolean }[],
): Sheet {
  const canvas = document.createElement("canvas");
  canvas.width = cw * 95;
  canvas.height = ch * tones.length;
  const pen = canvas.getContext("2d")!;
  pen.textBaseline = "alphabetic";
  pen.textAlign = "center";
  tones.forEach(({ color, bold }, tone) => {
    pen.fillStyle = color;
    pen.font = `${bold ? 700 : 400} ${cw / 0.6}px ${font}`;
    for (const mark of MARKS) {
      const k = mark.charCodeAt(0) - 32;
      pen.save();
      pen.beginPath();
      pen.rect(k * cw, tone * ch, cw, ch);
      pen.clip();
      pen.fillText(mark, (k + 0.5) * cw, tone * ch + ch * 0.76);
      pen.restore();
    }
  });
  owe(tones.length * MARKS.length * 4);
  return { canvas, cw, ch };
}

/** One character at a cell's corner, in device pixels. */
export function stamp(
  pen: CanvasRenderingContext2D,
  { canvas, cw, ch }: Sheet,
  code: number,
  tone: number,
  x: number,
  y: number,
): void {
  if (code <= 32) return;
  pen.drawImage(canvas, (code - 32) * cw, tone * ch, cw, ch, x, y, cw, ch);
  owe(1);
}
