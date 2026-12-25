import type { Element, ElementContent } from "hast";

import { splitOptions } from "../../scripts/replay-model";
import { h, text } from "./hast";

/** Longest name kept on one line of a phone. */
const HOLD = 28;
/** Code of several words that reads as one. */
const SHORT = 20;

/** Text whose command-line options do not break at their hyphens. */
export function holdOptions(value: string): ElementContent[] {
  return splitOptions(value).flatMap((part, i): ElementContent[] => {
    if (i % 2) {
      const properties = { className: ["nb"] };
      return [{ type: "element", tagName: "span", properties, children: [text(part)] }];
    }
    return part ? [text(part)] : [];
  });
}

/** A short part at a hyphen, as in `12-byte` or `adler-32`: left alone on a line it says nothing. */
const COMPOUND =
  /(?<![\p{L}\d.-])(?:[\p{L}\d.]{1,3}-[\p{L}\d.]{1,10}|[\p{L}\d.]{4,10}-[\p{L}\d.]{1,3})(?![\p{L}\d-])/gu;

/** Running text whose short compounds do not break at their hyphen. */
export function holdCompounds(value: string): ElementContent[] {
  const parts: ElementContent[] = [];
  let at = 0;
  for (const { index, 0: word } of value.matchAll(COMPOUND)) {
    if (index > at) parts.push(text(value.slice(at, index)));
    parts.push(h("span", { className: ["nb"] }, [text(word)]));
    at = index + word.length;
  }
  if (at < value.length) parts.push(text(value.slice(at)));
  return parts;
}

/**
 * Inline code breaks between words, unless it is short. A name with a hyphen, a slash or a
 * bracket in it is held together, and one too long for a phone breaks where it has a joint:
 * after `::`, `/`, `_`, `.` or `-`.
 */
export function holdInlineCode(code: Element): void {
  const [child] = code.children;
  if (code.children.length !== 1 || child.type !== "text") return;
  const words = child.value.split(" ");
  if (words.every((word) => word.length <= HOLD)) {
    const short = words.length === 1 || child.value.length <= SHORT;
    if (short && /[^\w.:()]/.test(child.value)) code.properties.className = ["nb"];
    else code.children = holdOptions(child.value);
    return;
  }
  code.children = child.value.split(/(?<=::|\w[/_.-])(?=\w)/).flatMap((part, i) => {
    const joint: ElementContent = { type: "element", tagName: "wbr", properties: {}, children: [] };
    return i ? [joint, text(part)] : [text(part)];
  });
}
