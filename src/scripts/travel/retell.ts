/**
 * Makes one tree say what another says, without replacing what is the same in both: a page in
 * another language, or the bar of another page. Elements keep their listeners, their state and
 * their pictures.
 */

/** What differs between two versions of an element. The rest belongs to the scripts. */
const SAID = [
  "href",
  "hreflang",
  "lang",
  "aria-label",
  "aria-current",
  "alt",
  "title",
  "content",
  "placeholder",
  "datetime",
  "download",
  "data-lang-switch",
  "data-copied",
  "data-stop",
  "data-flow",
  "data-section",
];

const same = (a: Node, b: Node): boolean => a.nodeType === b.nodeType && a.nodeName === b.nodeName;

/** `skip` is asked about every element, and is given the new one when it takes care of it. */
export function retell(
  old: Element,
  fresh: Element,
  skip: (old: Element, fresh: Element) => boolean = () => false,
): void {
  if (skip(old, fresh)) return;
  for (const name of SAID) {
    const value = fresh.getAttribute(name);
    if (value === old.getAttribute(name)) continue;
    if (value === null) old.removeAttribute(name);
    else old.setAttribute(name, value);
  }
  const from = [...old.childNodes];
  const to = [...fresh.childNodes];
  if (from.length !== to.length || from.some((node, i) => !same(node, to[i]!))) {
    old.replaceChildren(...to.map((node) => document.importNode(node, true)));
    return;
  }
  from.forEach((node, i) => {
    const other = to[i]!;
    if (node instanceof Element) retell(node, other as Element, skip);
    else if (node.nodeValue !== other.nodeValue) node.nodeValue = other.nodeValue;
  });
}
