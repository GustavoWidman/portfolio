import type { Element, ElementContent, Properties, Text } from "hast";

export function h(
  tagName: string,
  properties: Properties,
  children: ElementContent[] = [],
): Element {
  return { type: "element", tagName, properties, children };
}

export const text = (value: string): Text => ({ type: "text", value });
