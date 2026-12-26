import { toString } from "hast-util-to-string";

import { h, text } from "./hast";
import type { Language } from "../config";
import type { Element, ElementContent } from "hast";

/**
 * Tables, read column by column. A column where every cell is a number is aligned on the
 * decimal, with its units quiet; a column of ranges ("116 to 154") is aligned on the word
 * between its ends; a column of colours shows them. When one column is the measure of the
 * table, a last column draws it: a line of water as long as the number, or over the range the
 * number comes with. A column that is none of these stays as the post wrote it.
 */
type Column =
  | { kind: "number"; cells: (Amount | undefined)[]; unit: string }
  | { kind: "range"; cells: (Range | undefined)[] }
  | { kind: "colour"; cells: (string | undefined)[] }
  | { kind: "text" };

interface Amount {
  value: number;
  /** As written, without the unit: `~1,234.5`. */
  digits: string;
  /** Digits after the decimal mark. */
  decimals: number;
  mark: string;
  unit: string;
}

interface Range {
  low: Amount;
  high: Amount;
  word: string;
}

const NUMBER = /^([~≈<>+−-]?\s?[$€£]?\s?)(\d[\d.,]*)(\s?(?:[%×°]|[a-zµ][a-z/%µ]{0,6}))?$/i;
const RANGE = /^([\d.,]+)(\s*(?:to|a|até|–|\.\.)\s*)([\d.,]+)(\s?(?:%|[a-zµ][a-z/%µ]{0,6}))?$/i;
const COLOUR = /^\(?(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\)?$/;
const NOTHING = /^(?:-|–|—|n\/a)?$/i;
/** A picture of fewer rows says less than the numbers do. */
const MIN_ROWS = 3;
const MAX_COLUMNS = 4;

function parseAmount(text: string, lang: Language): Amount | undefined {
  const match = NUMBER.exec(text);
  if (!match) return undefined;
  const [, sign, digits, unit = ""] = match;
  const marks = digits.match(/[.,]/g) ?? [];
  const last = marks.at(-1) ?? "";
  const tail = last ? digits.length - digits.lastIndexOf(last) - 1 : 0;
  const grouped = /^[1-9]\d{0,2}(?:([.,])\d{3})(?:\1\d{3})*$/.test(digits);
  // "1.234" is a thousand in Portuguese. In English it may be either, so it stays as written.
  if (grouped && marks.length === 1 && last === "." && lang !== "pt") return undefined;
  if (!grouped && marks.filter((mark) => mark === last).length > 1) return undefined;
  const plain = grouped
    ? digits.replace(/[.,]/g, "")
    : digits.replace(/[.,]/g, (_mark, at: number) =>
        at === digits.length - tail - 1 && last ? "." : "",
      );
  const value = Number(plain);
  if (!Number.isFinite(value)) return undefined;
  return {
    value: /[−-]/.test(sign) ? -value : value,
    digits: sign + digits,
    decimals: grouped ? 0 : tail,
    mark: grouped ? "" : last,
    unit,
  };
}

function parseRange(text: string, lang: Language): Range | undefined {
  const match = RANGE.exec(text);
  const low = match && parseAmount(match[1], lang);
  const high = match && parseAmount(match[3], lang);
  if (!low || !high || low.value > high.value) return undefined;
  return { low, high: { ...high, unit: match[4] ?? "" }, word: match[2] };
}

function parseColour(text: string): string | undefined {
  const parts = COLOUR.exec(text)?.slice(1);
  if (!parts || parts.some((part) => Number(part) > 255)) return undefined;
  return `rgb(${parts.join(" ")})`;
}

/** Every cell parsed, or undefined when one that says something does not parse. */
function parseAll<T>(texts: string[], parse: (text: string) => T | undefined) {
  const cells = texts.map((text) => (NOTHING.test(text) ? undefined : parse(text)));
  const understood = texts.every((text, i) => NOTHING.test(text) || cells[i] !== undefined);
  return understood && cells.some((cell) => cell !== undefined) ? cells : undefined;
}

function readColumn(head: string, texts: string[], lang: Language): Column {
  const colours = /\brgb\b/i.test(head) ? parseAll(texts, parseColour) : undefined;
  if (colours) return { kind: "colour", cells: colours };
  const ranges = parseAll(texts, (cell) => parseRange(cell, lang));
  if (ranges) return { kind: "range", cells: ranges };
  const numbers = parseAll(texts, (cell) => parseAmount(cell, lang));
  if (!numbers) return { kind: "text" };
  const units = new Set(numbers.flatMap((cell) => (cell ? [cell.unit.trim()] : [])));
  return { kind: "number", cells: numbers, unit: units.size === 1 ? [...units][0] : "mixed" };
}

/** Digits that take their room and are neither seen, read nor copied. */
const pad = (digits: string): ElementContent[] => (digits ? [h("i", { dataPad: digits })] : []);

const quiet = (value: string): ElementContent[] => (value ? [h("small", {}, [text(value)])] : []);

/** Replaces the text of a cell that holds nothing but text, in bold or not. */
function rewrite(cell: Element, children: ElementContent[]): void {
  let holder = cell;
  while (holder.children.length === 1 && holder.children[0].type === "element") {
    if (holder.children[0].tagName !== "strong") return;
    holder = holder.children[0];
  }
  if (holder.children.length === 1 && holder.children[0].type === "text")
    holder.children = children;
}

const wholes = (amount: Amount): number => amount.digits.replace(/[.,]\d*$/, "").length;

function alignColumn(column: Column, cells: Element[]): void {
  if (column.kind === "number") {
    const decimals = Math.max(...column.cells.map((cell) => cell?.decimals ?? 0));
    const mark = column.cells.find((cell) => cell?.mark)?.mark ?? ".";
    column.cells.forEach((amount, i) => {
      if (!amount) return;
      const missing = decimals - amount.decimals;
      const filler = missing ? (amount.decimals ? "" : mark) + "0".repeat(missing) : "";
      rewrite(cells[i], [text(amount.digits), ...pad(filler), ...quiet(amount.unit)]);
    });
  }
  if (column.kind === "range") {
    const width = Math.max(...column.cells.map((cell) => (cell ? wholes(cell.high) : 0)));
    column.cells.forEach((range, i) => {
      if (!range) return;
      rewrite(cells[i], [
        text(range.low.digits),
        ...quiet(range.word),
        ...pad("0".repeat(width - wholes(range.high))),
        text(range.high.digits),
        ...quiet(range.high.unit),
      ]);
    });
  }
  if (column.kind === "colour") {
    column.cells.forEach((colour, i) => {
      if (!colour) return;
      cells[i].children.unshift(h("i", { className: ["rgb"], style: `color:${colour}` }));
    });
  }
}

/** Counted things are worth a picture; years and the numbers of a list are names. */
function measures(cells: (Amount | undefined)[]): boolean {
  const values = cells.flatMap((cell) => (cell ? [cell.value] : []));
  const years = values.every((x) => Number.isInteger(x) && x >= 1900 && x <= 2100);
  const steps = values.every((x, i) => i === 0 || x === values[i - 1] + 1);
  return values.length >= MIN_ROWS && !years && !steps && new Set(values).size > 1;
}

/** Where the water of each row starts and ends and where its number stands, from 0 to 1. */
function picture(columns: Column[], bold: boolean[]): string[] | undefined {
  if (columns.length > MAX_COLUMNS) return undefined;
  const numbers = columns.flatMap((column, i) =>
    column.kind === "number" && i > 0 ? [{ column, bold: bold[i] }] : [],
  );
  const chosen = numbers.length === 1 ? numbers[0] : numbers.find((entry) => entry.bold);
  const values = chosen?.column.cells;
  if (!chosen || !values || chosen.column.unit === "mixed" || !measures(values)) return undefined;

  const ranges = columns.find((column) => column.kind === "range")?.cells;
  const holds = ranges?.every((range, i) => {
    const value = values[i]?.value;
    return range && value !== undefined && range.low.value <= value && value <= range.high.value;
  });
  const share = (x: number): string => String(Math.round(x * 1000) / 1000);
  if (ranges && holds) {
    const low = Math.min(...ranges.map((range) => range!.low.value));
    const span = Math.max(...ranges.map((range) => range!.high.value)) - low;
    const at = (x: number): string => share((x - low) / span);
    return ranges.map(
      (range, i) =>
        `--a:${at(range!.low.value)};--b:${at(range!.high.value)};--v:${at(values[i]!.value)}`,
    );
  }
  if (values.some((cell) => cell && cell.value < 0)) return undefined;
  const top = Math.max(...values.map((cell) => cell?.value ?? 0));
  return values.map((cell) => (cell?.value ? `--b:${share(cell.value / top)}` : ""));
}

const elements = (parent: Element, ...names: string[]): Element[] =>
  parent.children.filter(
    (child): child is Element => child.type === "element" && names.includes(child.tagName),
  );

/** Aligns and draws a table in place and returns it in the box it scrolls in. */
export function renderTable(table: Element, lang: Language, labelId?: string): Element {
  if (labelId) table.properties.ariaLabelledBy = [labelId];
  const wrap = h("div", { className: ["table-wrap"] }, [table]);
  const headRow = elements(table, "thead").flatMap((head) => elements(head, "tr"))[0];
  const rows = elements(table, "tbody").flatMap((body) => elements(body, "tr"));
  if (!headRow || !rows.length) return wrap;
  const heads = elements(headRow, "th");
  const grid = rows.map((row) => elements(row, "td"));
  if (grid.some((cells) => cells.length !== heads.length)) return wrap;

  const columns = heads.map((head, i) =>
    readColumn(
      toString(head),
      grid.map((cells) => toString(cells[i]).trim()),
      lang,
    ),
  );
  columns.forEach((column, i) => {
    const cells = grid.map((row) => row[i]);
    alignColumn(column, cells);
    if (column.kind === "number" || column.kind === "range") {
      for (const cell of [heads[i], ...cells]) cell.properties.align = "right";
    }
  });
  if (columns[0].kind === "text") {
    for (const cells of grid) {
      cells[0].tagName = "th";
      cells[0].properties.scope = "row";
    }
  }

  const drawn = picture(
    columns,
    heads.map((head) => elements(head, "strong").length > 0),
  );
  if (drawn) {
    headRow.children.push(h("td", { ariaHidden: "true" }));
    rows.forEach((row, i) => {
      const properties = drawn[i] ? { className: ["water"], style: drawn[i] } : {};
      row.children.push(h("td", { ...properties, ariaHidden: "true" }));
    });
  }
  return wrap;
}
