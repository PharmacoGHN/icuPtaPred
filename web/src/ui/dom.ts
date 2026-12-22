type Child = Node | string | null | undefined | false;
type Props = Record<string, string | number | boolean | EventListener | null | undefined>;

/** Create an element. `on*` props are listeners; text children are always escaped. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Props = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (typeof value === "function") element.addEventListener(name.slice(2).toLowerCase(), value);
    else element.setAttribute(name, value === true ? "" : String(value));
  }
  element.append(...children.filter((child): child is Node | string => child instanceof Node || typeof child === "string"));
  return element;
}

const icons = import.meta.glob<string>(
  [
    "/node_modules/@fortawesome/fontawesome-free/svgs/solid/{vial,chart-area,user-injured,filter,chart-line,book-medical,circle-info,envelope,triangle-exclamation}.svg",
    "/node_modules/@fortawesome/fontawesome-free/svgs/brands/{github,orcid}.svg",
  ],
  { eager: true, query: "?raw", import: "default" },
);
const iconByName = new Map(Object.entries(icons).map(([path, svg]) => [path.split("/").pop()!.replace(".svg", ""), svg]));

export function icon(name: string): HTMLElement {
  const element = h("span", { class: "icon", "aria-hidden": "true" });
  element.innerHTML = iconByName.get(name) ?? "";
  return element;
}

export function card(iconName: string, title: string, className: string, ...children: Child[]): HTMLElement {
  return h("section", { class: `icu-card ${className}` },
    h("h2", { class: "card-header" }, icon(iconName), title),
    h("div", { class: "card-body" }, ...children));
}

export interface Tab {
  label: string;
  content: HTMLElement;
  onShow?: () => void;
}

let tabGroups = 0;

/** Accessible tab list (arrow keys move between tabs). */
export function tabs(label: string, items: Tab[], className = ""): HTMLElement {
  const group = `tabs-${++tabGroups}`;
  const buttons = items.map((item, index) =>
    h("button", {
      type: "button", role: "tab", id: `${group}-${index}`, "aria-controls": `${group}-panel-${index}`, class: "nav-link",
      onClick: () => select(index),
      onKeydown: ((event: KeyboardEvent) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const next = (index + step + items.length) % items.length;
        select(next);
        buttons[next]!.focus();
      }) as EventListener,
    }, item.label));
  const panels = items.map((item, index) =>
    h("div", { role: "tabpanel", id: `${group}-panel-${index}`, "aria-labelledby": `${group}-${index}` }, item.content));

  function select(selected: number): void {
    buttons.forEach((button, index) => {
      button.classList.toggle("active", index === selected);
      button.setAttribute("aria-selected", String(index === selected));
      button.tabIndex = index === selected ? 0 : -1;
      panels[index]!.hidden = index !== selected;
    });
    items[selected]!.onShow?.();
  }
  select(0);
  return h("div", { class: `tab-group ${className}` },
    h("div", { role: "tablist", "aria-label": label, class: "nav-tabs" }, ...buttons),
    h("div", { class: "tab-content" }, ...panels));
}

export interface Field<T extends HTMLElement> {
  element: HTMLElement;
  input: T;
  label: HTMLLabelElement;
  setError(message: string | null): void;
}

let fieldCount = 0;

function field<T extends HTMLElement>(labelText: string, input: T): Field<T> {
  const id = `field-${++fieldCount}`;
  input.id = id;
  input.setAttribute("aria-describedby", `${id}-error`);
  const label = h("label", { for: id }, labelText);
  const error = h("div", { class: "field-error", id: `${id}-error` });
  return {
    element: h("div", { class: "field" }, label, input, error),
    input,
    label,
    setError(message) {
      error.textContent = message ?? "";
      input.setAttribute("aria-invalid", String(message !== null));
    },
  };
}

export const numberField = (
  label: string, value: number | null, limits: { min: number; max?: number; step?: number | "any" },
): Field<HTMLInputElement> =>
  field(label, h("input", { type: "number", class: "form-control", value, ...limits }));

export type Option = readonly [value: string, label: string];

export function setOptions(select: HTMLSelectElement, options: readonly Option[], selected?: string): void {
  select.replaceChildren(...options.map(([value, label]) => h("option", { value }, label)));
  if (selected !== undefined && options.some(([value]) => value === selected)) select.value = selected;
}

export function selectField(label: string, options: readonly Option[], selected?: string): Field<HTMLSelectElement> {
  const select = h("select", { class: "form-control" });
  setOptions(select, options, selected);
  return field(label, select);
}

export function checkbox(label: string, checked: boolean): { element: HTMLElement; input: HTMLInputElement } {
  const input = h("input", { type: "checkbox", checked });
  return { element: h("label", { class: "checkbox" }, input, label), input };
}

export const externalLink = (href: string, ...children: Child[]): HTMLElement =>
  h("a", { href, target: "_blank", rel: "noopener noreferrer" }, ...children);
