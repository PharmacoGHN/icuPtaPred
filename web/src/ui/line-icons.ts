import { h } from "./dom.ts";

/** Outline icons, drawn on a 24 × 24 grid. */
const shapes = {
  search: `<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  pen: `<path d="M4 20l1-4.5L16.5 4a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L8.5 19 4 20zM14 6.5l3.5 3.5"/>`,
  arrow: `<path d="M4 12h16M14 6l6 6-6 6"/>`,
  back: `<path d="M20 12H4M10 6l-6 6 6 6"/>`,
  chevron: `<path d="M6 9l6 6 6-6"/>`,
  copy: `<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>`,
  sliders: `<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>`,
  check: `<circle cx="12" cy="12" r="9"/><path d="M8 12.500l2.700 2.700L16 9.500"/>`,
  external: `<path d="M13 4h7v7M20 4l-9 9M17 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h5"/>`,
  info: `<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.1"/>`,
  percent: `<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>`,
  kidneys: `<path d="M9.5 10.5C11 8 10 4 6.8 4 3.600 4 2 7.500 2 11.500S3.800 19 6.300 19c2.200 0 3-1.800 2.500-3.500-.4-1.500-1.300-2-1.300-3 0-.9 1.400-1 2-2zM14.500 10.500C13 8 14 4 17.200 4 20.400 4 22 7.500 22 11.500S20.200 19 17.700 19c-2.200 0-3-1.800-2.500-3.500.4-1.500 1.300-2 1.300-3 0-.9-1.400-1-2-2zM9.500 10.500c1.300.8 1.500 2 1.500 4V21M14.500 10.500c-1.300.8-1.500 2-1.500 4V21"/>`,
  spread: `<path d="M3 3v18h18M6 17.500c4 0 3.500-11 7-11s3 11 7 11M13 10v7.500"/>`,
  warning: `<path d="M12 4 2.800 20h18.400L12 4zM12 10v4.500M12 17v.1"/>`,
  pills: `<rect x="2.500" y="7" width="15" height="7" rx="3.500" transform="rotate(-45 10 10.500)"/><path d="M7.500 8 12.500 13"/><circle cx="17" cy="17" r="4"/><path d="M14.500 19.500l5-5"/>`,
  calendar: `<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4M9 15.500l2 2 4-4"/>`,
} as const;

export type LineIcon = keyof typeof shapes;

export function lineIcon(name: LineIcon): HTMLElement {
  const element = h("span", { class: "line-icon", "aria-hidden": "true" });
  element.innerHTML = `<svg viewBox="0 0 24 24">${shapes[name]}</svg>`;
  return element;
}
