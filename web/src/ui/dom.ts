export type Child = Node | string | null | undefined | false;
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
    "/node_modules/@fortawesome/fontawesome-free/svgs/solid/{triangle-exclamation,flask,bars}.svg",
    "/node_modules/@fortawesome/fontawesome-free/svgs/brands/orcid.svg",
  ],
  { eager: true, query: "?raw", import: "default" },
);
const iconByName = new Map(Object.entries(icons).map(([path, svg]) => [path.split("/").pop()!.replace(".svg", ""), svg]));

export function icon(name: string): HTMLElement {
  const element = h("span", { class: "icon", "aria-hidden": "true" });
  element.innerHTML = iconByName.get(name) ?? "";
  return element;
}

export interface Tabs {
  element: HTMLElement;
  select(index: number): void;
  setAvailable(index: number, isAvailable: boolean): void;
}

export interface Tab {
  label: string;
  content: HTMLElement;
}

let tabGroups = 0;

/** Accessible tab list (arrow keys move between tabs). `onShow` receives the index of the new tab. */
export function tabs(label: string, items: Tab[], onShow?: (index: number) => void): Tabs {
  const group = `tabs-${++tabGroups}`;
  const buttons = items.map((item, index) =>
    h("button", {
      type: "button", role: "tab", id: `${group}-${index}`, "aria-controls": `${group}-panel-${index}`,
      onClick: () => select(index),
      onKeydown: ((event: KeyboardEvent) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        let next = index;
        do next = (next + step + items.length) % items.length; while (buttons[next]!.hidden);
        select(next);
        buttons[next]!.focus();
      }) as EventListener,
    }, item.label));
  const panels = items.map((item, index) =>
    h("div", { role: "tabpanel", id: `${group}-panel-${index}`, "aria-labelledby": `${group}-${index}` }, item.content));

  function mark(selected: number): void {
    buttons.forEach((button, index) => {
      button.setAttribute("aria-selected", String(index === selected));
      button.tabIndex = index === selected ? 0 : -1;
      panels[index]!.hidden = index !== selected;
    });
  }
  function select(selected: number): void {
    mark(selected);
    onShow?.(selected);
  }
  mark(0);
  return {
    element: h("div", { class: "tabs" }, h("div", { role: "tablist", "aria-label": label, class: "tablist" }, ...buttons), ...panels),
    select,
    setAvailable(index, isAvailable) {
      buttons[index]!.hidden = !isAvailable;
      if (!isAvailable && buttons[index]!.getAttribute("aria-selected") === "true") select(0);
    },
  };
}

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export interface Field<T extends Control = Control> {
  element: HTMLElement;
  input: T;
  label: HTMLLabelElement;
  setError(message: string | null): void;
}

let fieldCount = 0;

/** A labelled control, with an optional unit (text or select) after it and a hint below. */
export function field<T extends Control>(
  labelText: string, input: T, { unit, hint }: { unit?: Child; hint?: Child } = {},
): Field<T> {
  const id = `field-${++fieldCount}`;
  input.id = id;
  input.classList.add("control");
  input.setAttribute("aria-describedby", `${id}-note`);
  const label = h("label", { for: id }, labelText);
  const error = h("span", { class: "field-error" });
  return {
    element: h("div", { class: "field" }, label,
      unit ? h("div", { class: "with-unit" }, input, unit instanceof Node ? unit : h("span", { class: "unit" }, unit)) : input,
      h("div", { class: "field-note", id: `${id}-note` }, error, hint)),
    input,
    label,
    setError(message) {
      error.textContent = message ?? "";
      input.setAttribute("aria-invalid", String(message !== null));
    },
  };
}

export const numberInput = (limits: { min?: number; max?: number; step?: number | "any"; value?: number } = {}) =>
  h("input", { type: "number", inputmode: "decimal", step: "any", autocomplete: "off", ...limits });

/** Number in a field, or null when it is empty or not a number. */
export const readNumber = (input: HTMLInputElement): number | null =>
  Number.isNaN(input.valueAsNumber) ? null : input.valueAsNumber;

export type Option = readonly [value: string, label: string];

const optionElements = (options: readonly Option[]) => options.map(([value, label]) => h("option", { value }, label));

export function select(options: readonly Option[], selected?: string): HTMLSelectElement {
  const element = h("select", {}, ...optionElements(options));
  if (selected !== undefined) element.value = selected;
  return element;
}

/** Replace the options, keeping the current choice when it still exists. */
export function setOptions(element: HTMLSelectElement, options: readonly Option[], groups: [string, readonly Option[]][] = []): void {
  const current = element.value;
  element.replaceChildren(
    ...optionElements(options), ...groups.map(([label, items]) => h("optgroup", { label }, ...optionElements(items))));
  element.value = current;
  if (element.selectedIndex < 0) element.selectedIndex = 0;
}

export function checkbox(label: string, checked = false): { element: HTMLElement; input: HTMLInputElement } {
  const input = h("input", { type: "checkbox", checked });
  return { element: h("label", { class: "checkbox" }, input, label), input };
}

export const externalLink = (href: string, ...children: Child[]): HTMLElement =>
  h("a", { href, target: "_blank", rel: "noopener noreferrer" }, ...children);

export const caution = (title: string, text: string): HTMLElement =>
  h("div", { class: "caution" }, icon("triangle-exclamation"), h("div", {}, h("strong", {}, title), h("p", {}, text)));
