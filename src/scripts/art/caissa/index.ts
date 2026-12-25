/**
 * A corner of a chess board with three puzzles. Press a piece and then a square, or drag it.
 * The right move is played, a wrong one goes back where it came from, and after the mate the
 * next puzzle sets itself up. The squares are buttons for the keyboard and screen readers.
 */
import { CAISSA_WORDS, FILES, FIRST_RANK, PIECE_NAMES, PUZZLES } from "../../../data/caissa";
import { damp, mix, smoothstep } from "../../clock";
import { monoReady } from "../ink";
import { Screen } from "./screen";
import { MAX_PIECES } from "./shaders";
import { ground, look, project } from "./view";
import type { Step } from "../../../data/caissa";
import type { MountArt } from "../art";
import type { Scene } from "./screen";
import type { View } from "./view";

interface Piece {
  /** 1 to 6: pawn, rook, knight, bishop, queen, king. */
  kind: number;
  black: boolean;
  square: number;
  x: number;
  z: number;
  lift: number;
  /** Presence, 0 to 1, and where it is going. */
  ink: number;
  gone: boolean;
  /** Seconds until it comes down on the board. */
  wait: number;
  salmon: number;
  mating: boolean;
  tilt: number;
  spin: number;
  fall?: { x: number; z: number; to: number };
  /** A move under way: from where, how far, and what happens on arrival. */
  going?: { x: number; z: number; t: number; time: number; hop: number; done?: () => void };
}

const KINDS = "prnbqk";
const HEIGHTS = [0.8, 0.92, 1.2, 1.18, 1.4, 1.7];
const square = (name: string): number =>
  FILES.indexOf(name[0]!) + (Number(name[1]) - FIRST_RANK) * 5;
const nameOf = (id: number): string => FILES[id % 5]! + (Math.floor(id / 5) + FIRST_RANK);
/** The least change of a piece in one frame that shows. */
const STIR = 0.0004;
const DRAG = 6; // pixels before a press becomes a drag

export const mount: MountArt = async (root, env) => {
  const canvas = root.querySelector("canvas")!;
  const line = root.querySelector<HTMLElement>("[data-line]")!;
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-square]")];
  const slot = canvas.parentElement!;
  const screen = await Screen.open(canvas, await monoReady());
  screen.colours(root, env.dark);

  const scene: Scene = {
    pos: new Float32Array(MAX_PIECES * 4),
    turn: new Float32Array(MAX_PIECES * 4),
    ink: new Float32Array(MAX_PIECES * 2),
    count: 0,
    marks: 0,
    rings: 0,
    mark: 0,
    from: -1,
    focus: -1,
    shown: 0,
    time: 0,
  };
  let view: View = look(100, 100, 0, 1);
  let pieces: Piece[] = [];
  let puzzle = 0;
  let step = 0;
  let chosen: Piece | undefined;
  let hovered: Piece | undefined;
  let held:
    | { piece: Piece; x: number; y: number; id: number; moved: boolean; fresh: boolean }
    | undefined;
  let busy = false;
  let focus = -1;
  let drawn = 0;
  let rested = 0; // seconds since anything but the water moved

  const now = (): Step | undefined => PUZZLES[puzzle]!.steps[step];
  const at = (id: number): Piece | undefined => pieces.find((p) => p.square === id && !p.gone);
  const legal = (piece: Piece, to: number): boolean =>
    now()?.legal.includes(nameOf(piece.square) + nameOf(to)) ?? false;
  const waiting = new Set<number>();
  const later = (seconds: number, run: () => void): void => {
    const timer = window.setTimeout(() => {
      waiting.delete(timer);
      run();
      env.redraw();
    }, seconds * 1000);
    waiting.add(timer);
  };
  env.signal.addEventListener("abort", () => waiting.forEach((timer) => clearTimeout(timer)), {
    once: true,
  });
  const say = (words: keyof typeof CAISSA_WORDS): void => {
    line.textContent = CAISSA_WORDS[words][env.lang];
  };

  /** What each square says to a screen reader. */
  const label = (): void => {
    buttons.forEach((button) => {
      const id = square(button.dataset.square!);
      const piece = at(id);
      const words = [nameOf(id)];
      if (piece)
        words.push(
          `${CAISSA_WORDS[piece.black ? "black" : "white"][env.lang]}, ${PIECE_NAMES[KINDS[piece.kind - 1]!]![env.lang]}`,
        );
      if (chosen && legal(chosen, id)) words.push(CAISSA_WORDS.target[env.lang]);
      button.setAttribute("aria-label", words.join(", "));
      button.setAttribute("aria-pressed", String(!!piece && piece === chosen));
    });
  };

  const choose = (piece?: Piece): void => {
    chosen = piece;
    if (piece) {
      if (step === 0) say(PUZZLES[puzzle]!.steps.length > 1 ? "two" : "one");
      else say("next");
      scene.marks = scene.rings = 0;
      scene.from = piece.square;
      for (let id = 0; id < 25; id++) {
        if (!legal(piece, id)) continue;
        if (at(id)) scene.rings |= 1 << id;
        else scene.marks |= 1 << id;
      }
    }
    label();
    env.redraw();
  };

  const travel = (piece: Piece, id: number, hop: number, done?: () => void): void => {
    const far = Math.hypot((id % 5) + 0.5 - piece.x, Math.floor(id / 5) + 0.5 - piece.z);
    piece.square = id;
    piece.going = { x: piece.x, z: piece.z, t: 0, time: 0.2 + 0.07 * far, hop, done };
    if (env.calm) {
      piece.going = undefined;
      place(piece);
      done?.();
    }
  };
  const place = (piece: Piece): void => {
    piece.x = (piece.square % 5) + 0.5;
    piece.z = Math.floor(piece.square / 5) + 0.5;
  };
  const hop = (kind: number): number => (kind === 3 ? 0.95 : 0.16);

  const set = (index: number): void => {
    puzzle = index;
    step = 0;
    pieces = PUZZLES[index]!.pieces.map((placed, i) => {
      const piece: Piece = {
        kind: KINDS.indexOf(placed[0]!.toLowerCase()) + 1,
        black: placed[0] === placed[0]!.toLowerCase(),
        square: square(placed.slice(1)),
        x: 0,
        z: 0,
        lift: 0,
        ink: 0,
        gone: false,
        wait: i * 0.09,
        salmon: 0,
        mating: false,
        tilt: 0,
        spin: 0,
      };
      place(piece);
      return piece;
    });
    busy = false;
    say(PUZZLES[index]!.steps.length > 1 ? "two" : "one");
    choose();
  };

  const finish = (): void => {
    say("mate");
    const king = pieces.find((p) => p.black && p.kind === 6 && !p.gone)!;
    const [x, z, degrees] = PUZZLES[puzzle]!.fall;
    later(0.35, () => {
      king.fall = { x, z, to: (degrees * Math.PI) / 180 };
      king.spin = 0.5;
    });
    later(3.4, () => {
      for (const piece of pieces) piece.gone = true;
      later(0.75, () => set((puzzle + 1) % PUZZLES.length));
    });
  };

  const play = (piece: Piece, to: number): void => {
    const { key, reply } = now()!;
    const from = piece.square;
    const target = at(to);
    const right = key === nameOf(from) + nameOf(to);
    choose();
    busy = true;
    if (!right) {
      // Over a piece it cannot keep, the visitor's own hovers and thinks better of it.
      travel(piece, to, target ? HEIGHTS[target.kind - 1]! + 0.25 : hop(piece.kind), () => {
        say("wrong");
        later(env.calm ? 0.9 : 0.22, () =>
          travel(piece, from, hop(piece.kind), () => {
            busy = false;
            label();
          }),
        );
      });
      return;
    }
    const mate = !reply;
    piece.mating = mate;
    travel(piece, to, hop(piece.kind), () => {
      if (target) target.gone = true;
      if (mate) return finish();
      later(0.5, () => {
        const answer = at(square(reply))!;
        travel(answer, square(reply.slice(2)), 0.16, () => {
          piece.gone = true;
          step++;
          busy = false;
          say("next");
          label();
        });
      });
    });
    label();
  };

  /** A press on a square, however it was made. */
  const press = (id: number): void => {
    if (busy) return;
    const piece = at(id);
    if (chosen && legal(chosen, id)) play(chosen, id);
    else choose(piece && !piece.black && piece !== chosen ? piece : undefined);
  };

  /** The piece drawn under a point, nearest first, else the square there. */
  const pieceAt = (x: number, y: number): Piece | undefined => {
    let found: Piece | undefined;
    for (const piece of pieces) {
      if (piece.gone) continue;
      const [ax, ay] = project(view, [piece.x, 0.1, piece.z]);
      const [bx, by] = project(view, [piece.x, HEIGHTS[piece.kind - 1]! - 0.12, piece.z]);
      const t = Math.min(
        1,
        Math.max(
          0,
          ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2),
        ),
      );
      const near = Math.hypot(x - mix(ax, bx, t), y - mix(ay, by, t));
      if (near < (view.focal / 15) * mix(0.34, 0.2, t) && (!found || piece.z < found.z))
        found = piece;
    }
    return found;
  };
  const squareAt = (x: number, y: number): number => {
    const [file, rank] = ground(view, x, y);
    return file < 0 || file >= 5 || rank < 0 || rank >= 5
      ? -1
      : Math.floor(file) + Math.floor(rank) * 5;
  };
  const point = (event: PointerEvent): [number, number] => {
    const box = slot.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  /** The square meant by a press: a legal one under the pointer first, then the piece drawn there. */
  const meant = (x: number, y: number): number => {
    const id = squareAt(x, y);
    if (chosen && id >= 0 && legal(chosen, id)) return id;
    return pieceAt(x, y)?.square ?? id;
  };

  slot.addEventListener("pointermove", (event) => {
    const [x, y] = point(event);
    if (held && event.pointerId === held.id) {
      if (!held.moved && Math.hypot(x - held.x, y - held.y) > DRAG) {
        held.moved = true;
        if (chosen !== held.piece) choose(held.piece);
      }
      if (held.moved) {
        // The hand holds the piece low, so its foot stays near the pointer.
        const middle = 0.55;
        const [file, rank] = ground(view, x, y, middle);
        held.piece.x = Math.min(5, Math.max(-0.2, file));
        held.piece.z = Math.min(5, Math.max(-0.2, rank));
        env.redraw();
      }
      return;
    }
    if (event.pointerType !== "mouse") return;
    const piece = busy ? undefined : pieceAt(x, y);
    const id = meant(x, y);
    hovered = piece && !piece.black ? piece : undefined;
    const target = !busy && chosen && id >= 0 && legal(chosen, id);
    slot.style.cursor = target ? "pointer" : hovered ? "grab" : "";
  });
  slot.addEventListener("pointerleave", () => (hovered = undefined));
  slot.addEventListener("pointerdown", (event) => {
    if (busy || held || event.button) return;
    const [x, y] = point(event);
    const piece = at(meant(x, y));
    if (!piece || piece.black) return;
    held = { piece, x, y, id: event.pointerId, moved: false, fresh: chosen !== piece };
    if (event.pointerType === "mouse") {
      slot.setPointerCapture(event.pointerId);
      if (held.fresh) choose(piece);
    }
  });
  const release = (event: PointerEvent, done: boolean): void => {
    const hold = held?.id === event.pointerId ? held : undefined;
    if (hold) held = undefined;
    if (busy) return;
    const [x, y] = point(event);
    if (hold?.moved) {
      // The square under the pointer, or the one the piece itself hangs over.
      const [file, rank] = [Math.floor(hold.piece.x), Math.floor(hold.piece.z)];
      const over = file < 0 || file > 4 || rank < 0 || rank > 4 ? -1 : file + rank * 5;
      const under = squareAt(x, y);
      const id = under >= 0 && legal(hold.piece, under) ? under : over;
      if (done && id >= 0 && legal(hold.piece, id)) play(hold.piece, id);
      else {
        travel(hold.piece, hold.piece.square, 0.1);
        choose(done ? hold.piece : undefined);
      }
    } else if (done && !(hold?.fresh && event.pointerType === "mouse")) press(meant(x, y));
  };
  slot.addEventListener("pointerup", (event) => release(event, true));
  slot.addEventListener("pointercancel", (event) => release(event, false));

  // One stop for the tab key; the arrows walk the board.
  const rove = (id: number, focus: boolean): void => {
    for (const button of buttons) button.tabIndex = square(button.dataset.square!) === id ? 0 : -1;
    if (focus) buttons.find((button) => button.tabIndex === 0)?.focus();
  };
  rove(square("d7"), false);
  for (const button of buttons) {
    const id = square(button.dataset.square!);
    button.addEventListener("click", (event) => {
      // A pointer has already been answered where it was; this is the keyboard or a reader.
      if (!event.detail) press(id);
    });
    button.addEventListener("focus", () => {
      rove(id, false);
      scene.focus = button.matches(":focus-visible") ? id : -1;
      env.redraw();
    });
    button.addEventListener("blur", () => {
      scene.focus = -1;
      env.redraw();
    });
    button.addEventListener("keydown", (event) => {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 5, ArrowDown: -5 }[event.key];
      if (event.key === "Escape") choose();
      if (!by) return;
      event.preventDefault();
      const next = id + by;
      if (
        next >= 0 &&
        next < 25 &&
        !(Math.abs(by) === 1 && Math.floor(next / 5) !== Math.floor(id / 5))
      )
        rove(next, true);
    });
  }

  /** Moves a piece by one step and says whether it is still on its way somewhere. */
  const move = (piece: Piece, dt: number, shown: number): boolean => {
    const { going, x, z, lift: height, ink, tilt, salmon } = piece;
    let lift = piece === chosen ? 0.2 : piece === hovered ? 0.07 : 0;
    if (held?.moved && held.piece === piece) lift = 0.42;
    if (going) {
      going.t = Math.min(1, going.t + dt / going.time);
      const t = smoothstep(0, 1, going.t);
      const to = piece.square;
      piece.x = mix(going.x, (to % 5) + 0.5, t);
      piece.z = mix(going.z, Math.floor(to / 5) + 0.5, t);
      piece.lift = Math.max(piece.lift * (1 - t), Math.sin(Math.PI * Math.min(1, t)) * going.hop);
      if (going.t === 1) {
        piece.going = undefined;
        going.done?.();
      }
    } else if (piece.gone) lift = 0.7;
    piece.lift = damp(piece.lift, lift, piece.gone ? 4 : 16, dt);
    if (piece.wait > 0 && shown > 0.5) piece.wait -= dt;
    piece.ink = damp(piece.ink, piece.gone || piece.wait > 0 ? 0 : 1, 7, dt);
    piece.salmon = damp(piece.salmon, piece.mating ? 1 : 0, 7, dt);
    if (piece.fall && piece.tilt < piece.fall.to) {
      piece.spin += (1.2 + 13 * Math.sin(piece.tilt)) * dt;
      piece.tilt += piece.spin * dt;
      if (piece.tilt >= piece.fall.to) {
        piece.tilt = piece.fall.to;
        // One small bounce, then it lies still.
        if (piece.spin > 1.5) {
          piece.spin *= -0.18;
          piece.tilt -= 0.001;
        }
      }
    }
    return (
      piece.wait > 0 ||
      Math.abs(piece.x - x) > STIR ||
      Math.abs(piece.z - z) > STIR ||
      Math.abs(piece.lift - height) > STIR ||
      Math.abs(piece.ink - ink) > STIR ||
      Math.abs(piece.tilt - tilt) > STIR ||
      Math.abs(piece.salmon - salmon) > STIR
    );
  };

  set(0);

  return {
    resize(width, _height, dpr) {
      const wide = width > 520;
      const height = slot.clientHeight;
      const ratio = Math.min(dpr, wide ? 2 : 3);
      screen.resize(width, height, ratio, wide ? 8.4 : 6.4);
      view = look(width, height, wide ? -0.24 : -0.12, wide ? 0.66 : 0.7);
      screen.look(view, ratio);
      // A new size empties the canvas. The very first draw makes the browser finish the shaders,
      // which is better done out of sight than on arrival.
      screen.draw(scene);
      if (!drawn) screen.clear();
      for (const button of buttons) {
        const id = square(button.dataset.square!);
        const [x0] = project(view, [id % 5, 0, Math.floor(id / 5) + 0.5]);
        const [x1] = project(view, [(id % 5) + 1, 0, Math.floor(id / 5) + 0.5]);
        const [, top] = project(view, [(id % 5) + 0.5, 0, Math.floor(id / 5) + 1]);
        const [, bottom] = project(view, [(id % 5) + 0.5, 0, Math.floor(id / 5)]);
        button.style.cssText = `left:${x0}px;top:${top}px;width:${x1 - x0}px;height:${bottom - top}px`;
      }
    },
    theme(dark) {
      screen.colours(root, dark);
      rested = 0;
    },
    frame(time, dt, shown) {
      scene.time = env.calm ? 0 : time;
      let moving = scene.shown !== shown;
      scene.shown = shown;
      scene.mark = env.calm ? (chosen ? 1 : 0) : damp(scene.mark, chosen ? 1 : 0, 14, dt);
      scene.count = pieces.length;
      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i]!;
        if (env.calm) {
          piece.wait = 0;
          piece.ink = piece.gone ? 0 : 1;
          piece.salmon = piece.mating ? 1 : 0;
          piece.tilt = piece.fall?.to ?? 0;
          piece.lift = held?.moved && held.piece === piece ? 0.42 : piece === chosen ? 0.2 : 0;
        } else if (move(piece, dt, shown)) moving = true;
        // Arriving, each piece comes down onto its square; leaving, it goes back up.
        const here = smoothstep(0.3 + i * 0.05, 0.62 + i * 0.05, shown);
        const drop =
          piece.going || piece.gone ? 0 : 1.1 * (1 - piece.ink) ** 2 + 0.9 * (1 - here) ** 2;
        scene.pos[i * 4] = piece.x;
        scene.pos[i * 4 + 1] = piece.lift + drop;
        scene.pos[i * 4 + 2] = piece.z;
        scene.pos[i * 4 + 3] = piece.kind;
        scene.turn[i * 4] = piece.tilt;
        scene.turn[i * 4 + 1] = piece.fall?.x ?? 0;
        scene.turn[i * 4 + 2] = piece.fall?.z ?? 0;
        scene.turn[i * 4 + 3] = piece.black ? 1 : 0;
        scene.ink[i * 2] = piece.ink * here;
        scene.ink[i * 2 + 1] = piece.salmon;
      }
      // At rest only the water breathes, and it does not need every frame.
      if (Math.abs(scene.mark - (chosen ? 1 : 0)) > 0.004 || scene.focus !== focus) moving = true;
      focus = scene.focus;
      rested = moving ? 0 : rested + dt;
      if (dt && rested > 0.1 && time - drawn < 1 / 15) return;
      drawn = time;
      screen.draw(scene);
    },
  };
};
