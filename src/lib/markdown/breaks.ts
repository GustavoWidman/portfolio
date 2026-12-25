/**
 * Where a line of a listing may break when it wraps. A browser breaks after any hyphen and at
 * other places that mean nothing in code (`-` | `>`, `vec!` | `[`), so short pieces are held
 * together, and long ones get places of their own.
 */

/** Offsets into a line. */
export interface Breaks {
  /** Ranges that stay on one line, in order. */
  holds: [from: number, to: number][];
  /** Places where a long run of code may break. */
  joints: number[];
}

/** A run longer than this gets places to break; a shorter one is held together. */
const SHORT = 22;
/** Longest part of a long run that is held together. */
const HELD = 28;
/** A place to break leaves at least this much on both sides. */
const LEAST = 4;

/** What belongs to the word after it: the mark of a comment or of a prompt, an arrow. */
const OPENS = /^(?:\/{2,3}!?|\/\*|->|<--|[;#$*-])$/;
/** Before a method, after a path or a bracket, between arguments without a space. */
const JOINT =
  /(?<=::|[([<|])(?=[\w&'"*])|(?<=,)(?=\S)|(?<=\w\/)(?=\w)|(?<=[\w)?\]])(?=\.[a-z_]|&&|\|\|)/g;
/** Characters a browser breaks after. */
const LOOSE = /[-!?}/|](?=\S)|[^\w\s](?=[[({])|\s/;

export function breaksOf(line: string): Breaks {
  const holds: Breaks["holds"] = [];
  const joints: number[] = [];

  const words: [from: number, to: number][] = [];
  for (const { index, 0: run } of line.matchAll(/\S+/g)) {
    const to = index + run.length;
    const last = words.at(-1);
    if (last && index === last[1] + 1 && to - last[0] <= SHORT) {
      const before = line.slice(...last);
      // the mark of a comment, its end, and a space between quotes
      if (OPENS.test(before) || run === "*/" || (/^(['"])/.test(run) && before === run[0])) {
        last[1] = to;
        continue;
      }
    }
    words.push([index, to]);
  }

  for (const [from, to] of words) {
    const cuts = [from];
    if (to - from > SHORT) {
      for (const { index } of line.slice(from, to).matchAll(JOINT)) {
        const at = from + index;
        if (at - cuts.at(-1)! >= LEAST && to - at >= LEAST) cuts.push(at);
      }
      // a name that is too long all the same, between its words
      cuts.push(
        ...cuts.flatMap((start, i) => {
          const name = line.slice(start, cuts[i + 1] ?? to);
          const words = name.length > HELD ? [...name.matchAll(/(?<=\w{3}_)(?=[a-z]{3})/g)] : [];
          return words.map(({ index }) => start + index);
        }),
      );
      cuts.sort((a, b) => a - b);
    }
    joints.push(...cuts.slice(1));
    cuts.forEach((start, i) => {
      const end = cuts[i + 1] ?? to;
      if (end - start <= HELD && LOOSE.test(line.slice(start, end))) holds.push([start, end]);
    });
  }
  return { holds, joints };
}
