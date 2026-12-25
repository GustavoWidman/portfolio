/**
 * The surface the search lies on: one line of still water across the window, with the ground
 * of the water under it. A touch sends a wave out from its place to both sides, which dies
 * away; between touches nothing is drawn and no frame is asked for.
 */
import { monoReady, token } from "../art/ink";
import { onFrame } from "../clock";
import { calm } from "../motion";
import { cell } from "../river/look";

/** Pixels a wave runs in a second, its length, and the seconds in which it loses most of its height. */
const RUN = 620;
const WAVE = 58;
const LIFE = 0.42;
/** Waves that are followed at once; a quick hand starts more than can be told apart. */
const WAVES = 6;
/** Room above and under the line for the waves. */
const SWELL = 16;

interface Wave {
  x: number;
  height: number;
  age: number;
}

export class Surface {
  readonly #canvas: HTMLCanvasElement;
  readonly #ground: string | undefined;
  #waves: Wave[] = [];
  #stop: (() => void) | undefined;
  #family = "";
  #width = 0;

  /** `ground` is the colour token of the water under the line; without one it is left open. */
  constructor(canvas: HTMLCanvasElement, ground?: string) {
    this.#canvas = canvas;
    this.#ground = ground;
    void monoReady().then((family) => {
      this.#family = family;
      this.resize();
    });
  }

  resize(): void {
    if (!this.#family) return;
    const width = this.#canvas.clientWidth;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.#width = width;
    this.#canvas.width = Math.round(width * dpr);
    this.#canvas.height = Math.round(SWELL * 2 * dpr);
    this.#draw();
    this.#canvas.dataset.live = "";
  }

  /** Something touches the water at `x`, `height` pixels strong. */
  touch(x: number, height: number): void {
    if (calm() || !this.#width) return;
    if (this.#waves.length >= WAVES) this.#waves.shift();
    this.#waves.push({ x, height, age: 0 });
    this.#stop ??= onFrame((_, step) => {
      for (const wave of this.#waves) wave.age += step;
      this.#waves = this.#waves.filter((wave) => wave.height * Math.exp(-wave.age / LIFE) > 0.25);
      this.#draw();
      if (!this.#waves.length) this.stop();
    }, 2);
  }

  stop(): void {
    this.#stop?.();
    this.#stop = undefined;
    this.#waves = [];
  }

  /** How far the water stands above the line at `x`. */
  #rise(x: number): number {
    let y = 0;
    for (const wave of this.#waves) {
      const off = Math.abs(x - wave.x);
      const front = wave.age * RUN;
      if (off > front + WAVE) continue;
      // highest at the front, with a few lower ones behind it
      const behind = front - off;
      const shape = behind < 0 ? 1 + behind / WAVE : Math.exp(-behind / (WAVE * 1.7));
      y +=
        wave.height *
        shape *
        Math.exp(-wave.age / LIFE) *
        Math.cos((behind / WAVE) * Math.PI * 1.3);
    }
    return Math.max(-SWELL + 6, Math.min(SWELL - 6, y));
  }

  #draw(): void {
    const canvas = this.#canvas;
    const to = canvas.getContext("2d")!;
    const { font, step } = cell(innerWidth);
    const width = this.#width;
    to.setTransform(canvas.width / width, 0, 0, canvas.height / (SWELL * 2), 0, 0);
    to.clearRect(0, 0, width, SWELL * 2);
    if (this.#ground) {
      to.fillStyle = token(this.#ground, canvas);
      to.beginPath();
      to.moveTo(0, SWELL * 2);
      for (let x = 0; x <= width + step; x += step) to.lineTo(x, SWELL - this.#rise(x));
      to.lineTo(width + step, SWELL * 2);
      to.fill();
    }
    to.fillStyle = token("--water");
    to.font = `400 ${font}px ${this.#family}`;
    to.textAlign = "center";
    to.textBaseline = "alphabetic";
    // the middle of a `~` lies about a third of the font above its base line
    for (let x = step / 2; x < width + step; x += step) {
      const y = this.#rise(x);
      const slope = this.#waves.length ? (this.#rise(x + 4) - this.#rise(x - 4)) / 8 : 0;
      const char = slope > 0.24 ? "/" : slope < -0.24 ? "\\" : "~";
      to.fillText(char, x, SWELL - y + font * 0.33);
    }
  }
}
