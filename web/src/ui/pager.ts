import { h, type Child } from "./dom.ts";
import { lineIcon } from "./line-icons.ts";

export interface Pager {
  element: HTMLElement;
  /** Count the pages again after the content has changed. */
  update(): void;
}

/**
 * Shows content that may be taller than the window one page at a time, instead of scrolling.
 * The browser lays it out in columns as wide and as high as the view; one column is one page.
 */
export function pager(...content: Child[]): Pager {
  const view = h("div", { class: "pager-view" }, ...content);
  const position = h("span", { "aria-live": "polite" });
  const previous = h("button", { type: "button", class: "secondary", onClick: () => go(page - 1) }, lineIcon("back"), "Previous");
  const next = h("button", { type: "button", class: "secondary", onClick: () => go(page + 1) }, "Next", lineIcon("arrow"));
  const controls = h("div", { class: "pager-controls" }, previous, position, next);
  let page = 0;
  let count = 1;

  const gap = () => parseFloat(getComputedStyle(view).columnGap) || 0;
  const step = () => view.clientWidth - 2 * parseFloat(getComputedStyle(view).paddingLeft) + gap();
  const measure = () => Math.max(1, Math.round((view.scrollWidth + gap()) / step()));

  function render(): void {
    position.textContent = `Page ${page + 1} of ${count}`;
    previous.disabled = page === 0;
    next.disabled = page === count - 1;
  }
  function go(target: number): void {
    page = Math.min(Math.max(target, 0), count - 1);
    view.scrollLeft = page * step();
    render();
  }
  function update(): void {
    if (!view.clientWidth) return;
    controls.hidden = true;
    count = measure();
    if (count > 1) {
      controls.hidden = false; // The controls take some height, so there may be one more page.
      count = measure();
    }
    go(page);
  }
  // Moving the focus with the keyboard can bring another page into view.
  view.addEventListener("scroll", () => {
    const shown = Math.round(view.scrollLeft / step());
    if (shown !== page || Math.abs(view.scrollLeft - page * step()) > 1) go(shown);
  });
  new ResizeObserver(update).observe(view);
  void document.fonts.ready.then(update);
  return { element: h("div", { class: "pager" }, view, controls), update };
}
