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

/**
 * For a tree whose script writes in it and moves its elements: call it while the tree is still as
 * its markup has it. What is returned tells the tree the markup of another language, except where
 * the script has put something else since, and is false when that markup has another shape.
 */
export function retellable(root: Element): (fresh: Element) => boolean {
  const nodes = [...every(root)];
  let markup = nodes.map(says);
  return (fresh) => {
    const others = [...every(fresh)];
    if (others.length !== nodes.length || others.some((node, i) => !same(node, nodes[i]!)))
      return false;
    const next = others.map(says);
    nodes.forEach((node, i) => {
      for (const [name, value] of next[i]!) {
        const was = markup[i]!.get(name);
        if (value === was) continue;
        if (!(node instanceof Element)) {
          if (node.nodeValue === was) node.nodeValue = value;
        } else if (node.getAttribute(name) === was) node.setAttribute(name, value);
      }
    });
    markup = next;
    return true;
  };
}

function* every(root: Node): Generator<Node> {
  yield root;
  for (const node of root.childNodes) yield* every(node);
}

/** The attributes of an element, or the text of a text, by name. */
const says = (node: Node): Map<string, string> =>
  new Map(
    node instanceof Element
      ? [...node.attributes].map(({ name, value }) => [name, value])
      : [["", node.nodeValue ?? ""]],
  );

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
