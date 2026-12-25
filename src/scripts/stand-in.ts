/**
 * The letters of a title fly to its place in the post from wherever it stands in the page
 * (`travel/`). A title that is pressed somewhere else, over the page or in the river, gets a
 * stand-in in the page for as long as it takes them to set out.
 */
const STAYS_MS = 240;

export function standIn(slug: string, text: string, style: Partial<CSSStyleDeclaration>): void {
  const title = document.createElement("span");
  title.dataset.title = slug;
  title.textContent = text;
  title.ariaHidden = "true";
  Object.assign(title.style, { position: "fixed", zIndex: "3" }, style);
  document.querySelector("#content")!.prepend(title);
  setTimeout(() => title.remove(), STAYS_MS);
}
