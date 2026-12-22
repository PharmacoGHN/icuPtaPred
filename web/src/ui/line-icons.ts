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
  shieldAlert: `<path d="M12 3l8 3v6c0 4.500-3.300 7.700-8 9-4.700-1.300-8-4.500-8-9V6l8-3zM12 8.500v4M12 15.500v.1"/>`,
  shieldCheck: `<path d="M12 3l8 3v6c0 4.500-3.300 7.700-8 9-4.700-1.300-8-4.500-8-9V6l8-3zM8.500 12l2.500 2.500 4.500-5"/>`,
  users: `<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M15.500 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2.200.8 3.500 2.700 3.500 5.500"/>`,
  route: `<circle cx="6" cy="6" r="2.500"/><circle cx="18" cy="18" r="2.500"/><path d="M8.500 6H16a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h7.500"/>`,
  target: `<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="3.500"/><path d="M11 13l9-9M17 4v3h3"/>`,
  microbe: `<circle cx="12" cy="12" r="5.500"/><path d="M12 6.500V3M12 21v-3.500M6.500 12H3M21 12h-3.500M8.100 8.100 5.600 5.600M18.400 18.400l-2.500-2.500M8.100 15.900l-2.500 2.500M18.400 5.600l-2.500 2.500M10.500 11v.1M13.500 13v.1"/>`,
  trend: `<path d="M3 3v18h18M6.500 15.500l4-4.500 3 2.500L20 7"/>`,
  table: `<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.500h18M3 14.800h18M9.500 4v16"/>`,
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
