/** Shader programs for the pictures, compiled while the page goes on. */
export interface Program {
  use(): void;
  /** The place of a uniform; an array goes by its bare name. */
  at(name: string): WebGLUniformLocation | null;
}

/** Vertex and fragment shader. */
export type Source = readonly [vertex: string, fragment: string];

/**
 * WebGL on a canvas of the markup, null where there is none. Safari refuses it to a canvas it
 * has painted before, even an empty one, so the markup marks such a canvas `data-blank`, which
 * hides it until here.
 */
export function webgl(
  canvas: HTMLCanvasElement,
  options: WebGLContextAttributes,
): WebGL2RenderingContext | null {
  const gl = canvas.getContext("webgl2", options);
  canvas.removeAttribute("data-blank");
  return gl;
}

/**
 * Calls `then` once the browser has taken the graphics of `canvas` away, with a blank canvas
 * that stands in its place. It does so to a phone's tab in the background. And a page may only
 * have so many contexts, 16 in Safari, where those of pictures long gone count too: one more
 * costs the page the context that was drawn longest ago. That one never comes back, so nothing
 * waits for its return.
 */
export function onLoss(
  canvas: HTMLCanvasElement,
  then: (blank: HTMLCanvasElement) => void,
  signal?: AbortSignal,
): void {
  const lost = (): void => {
    const blank = canvas.cloneNode() as HTMLCanvasElement;
    blank.dataset.blank = "";
    canvas.replaceWith(blank);
    then(blank);
  };
  canvas.addEventListener("webglcontextlost", lost, { once: true, ...(signal && { signal }) });
}

const later = (): Promise<unknown> =>
  new Promise((resolve) =>
    document.hidden ? setTimeout(resolve, 16) : requestAnimationFrame(resolve),
  );

let last: Promise<unknown> = Promise.resolve();

/**
 * Starts all of `sources` at once and resolves when they are linked. Asking a program for
 * anything stops the page until the graphics process is free, so nothing is asked before the
 * compiler is done, and pictures that arrive together take turns.
 */
export function link(gl: WebGL2RenderingContext, sources: readonly Source[]): Promise<Program[]> {
  const mine = last.then(() => compile(gl, sources));
  last = mine.catch(() => {});
  return mine;
}

async function compile(gl: WebGL2RenderingContext, sources: readonly Source[]): Promise<Program[]> {
  const programs = sources.map((source) => {
    const program = gl.createProgram();
    source.forEach((text, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    return program;
  });
  const status = gl.getExtension("KHR_parallel_shader_compile")?.COMPLETION_STATUS_KHR;
  const linked = (program: WebGLProgram): boolean =>
    status !== undefined && Boolean(gl.getProgramParameter(program, status));
  // Without the extension there is nothing to ask: give it a few frames.
  for (let i = 0; i < (status ? 600 : 6) && !gl.isContextLost(); i++) {
    if (programs.every(linked)) break;
    await later();
  }
  return programs.map((program) => {
    // On a page that was left the context is gone, and there is nothing to report.
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      const logs = gl.getAttachedShaders(program)?.map((shader) => gl.getShaderInfoLog(shader));
      throw new Error(`${gl.getProgramInfoLog(program)} ${logs?.join(" ")}`);
    }
    const places = new Map<string, WebGLUniformLocation | null>();
    return {
      use: () => gl.useProgram(program),
      at(name) {
        let place = places.get(name);
        if (place === undefined) places.set(name, (place = gl.getUniformLocation(program, name)));
        return place;
      },
    };
  });
}
