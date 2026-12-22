import katex from "katex";
import "katex/dist/katex.min.css";
import { documentationFor, populationItems } from "../logic/documentation.ts";
import type { ModelDefinition } from "../logic/model.ts";
import { defaultModel, DRUGS, findModel, modelsForDrug, registry } from "../logic/registry.ts";
import { parseVariability } from "../logic/validate.ts";
import { caution, externalLink, h, type Child } from "./dom.ts";
import { cautionText, formatNumber, modelName } from "./format.ts";
import { lineIcon, type LineIcon } from "./line-icons.ts";
import { pager } from "./pager.ts";

export const modelPath = (definition: Pick<ModelDefinition, "drug" | "model">): string =>
  `#/models/${encodeURIComponent(definition.drug)}/${encodeURIComponent(definition.model)}`;

/** Text with $$...$$ blocks rendered as formulas. */
export function formula(source: string): HTMLElement {
  const container = h("div", { class: "formula" });
  source.split("$$").forEach((part, index) => {
    if (!part.trim()) return;
    if (index % 2 === 0) return container.append(part);
    const block = h("div");
    katex.render(part, block, { displayMode: true, throwOnError: false });
    container.append(block);
  });
  return container;
}

function facts(definition: ModelDefinition): HTMLElement {
  const variability = parseVariability(definition.eta_cl_expr);
  const rows: [LineIcon, string, string][] = [
    ["kidneys", "Renal function", definition.renal_formula],
    ["spread", "Clearance variability", !variability ? definition.eta_cl_expr
      : variability.unit === "cv" ? `${formatNumber(variability.value)}% (CV)` : `${formatNumber(variability.value)} (SD, log scale)`],
    ["percent", "Free fraction", definition.fu === null ? "Not set" : `${formatNumber(definition.fu * 100)}%`],
    ["warning", "Toxicity threshold", definition.toxicity_threshold === null ? "None" : `${formatNumber(definition.toxicity_threshold)} mg/L (total)`],
    ["pills", "Dose steps", `${formatNumber(definition.dose_increment)} g`],
    ["calendar", "Highest daily dose", `${formatNumber(definition.max_dose)} g`],
  ];
  return h("dl", { class: "facts" }, ...rows.map(([symbol, name, value]) =>
    h("div", {}, h("dt", {}, name), h("dd", {}, value), lineIcon(symbol))));
}

function article(definition: ModelDefinition, onUse: () => void, onEdit: (() => void) | null): Child[] {
  const doc = documentationFor(definition.drug, definition.model);
  const abstract = doc ? ([
    ["Introduction", doc.Abstract_Introduction], ["Methods", doc.Abstract_Methods],
    ["Results", doc.Abstract_Results], ["Conclusions", doc.Abstract_Conclusions],
  ] as const).filter(([, text]) => text.trim()) : [];
  const source = [doc?.Authors, [doc?.Journal, doc?.Year].filter(Boolean).join(", ")].filter(Boolean).join(" ");
  const link = doc && (/^https?:\/\//.test(doc.URL) ? externalLink(doc.URL, doc.DOI || "Open the article", lineIcon("external")) : doc.DOI);
  const population = populationItems(doc?.Population_Studied ?? "");
  const note = doc?.Model_Description.trim();

  return [
    h("a", { class: "back", href: "#/models" }, lineIcon("back"), "All models"),
    h("div", { class: "article-header" },
      h("div", {}, h("p", { class: "tag tag--drug" }, definition.drug), h("h2", {}, modelName(definition))),
      h("div", { class: "actions" },
        onEdit && h("button", { type: "button", class: "secondary", onClick: onEdit }, lineIcon("pen"), "Edit"),
        h("button", { type: "button", class: "primary", onClick: onUse }, "Use this model", lineIcon("arrow")))),
    pager(
    doc && h("p", { class: "citation" }, h("strong", {}, doc.Title), h("span", {}, source, link && " • ", link && doc.DOI && "DOI: ", link)),
    definition.is_not_available && caution("Use this model with caution", cautionText(definition)),
    h("section", {}, h("h3", { class: "with-icon" }, lineIcon("percent"), "Clearance (L/h)"),
      h("div", { class: "formulas" },
        h("div", {}, h("h4", {}, "Published formula"), doc?.Clearance_Formula ? formula(doc.Clearance_Formula) : "Not documented yet."),
        h("div", {}, h("h4", {}, "Used in calculations"), h("code", {}, definition.clearance_expr),
          h("p", { class: "note" }, `renal_value: ${definition.renal_formula}`))),
      note && h("div", { class: "model-note" }, lineIcon("info"), h("p", { class: "preline" }, note))),
    h("section", {}, h("h3", {}, "Model Settings"), facts(definition)),
    population.length > 0 && h("section", {}, h("h3", {}, "Population Studied"),
      h("ul", { class: "chips" }, ...population.map((item) => h("li", {}, item)))),
    abstract.length > 0 && h("div", { class: "abstract" }, h("h3", {}, "Study Abstract"),
      ...abstract.map(([title, content]) => h("section", {}, h("h4", {}, title), h("p", { class: "preline" }, content)))),
    ).element,
  ];
}

export interface Library {
  element: HTMLElement;
  show(drug?: string, model?: string): void;
}

export function createLibrary(onUse: (definition: ModelDefinition) => void): Library {
  const content = h("article", { class: "panel article" });
  const links = new Map(registry.map((definition) => [definition, h("a", { href: modelPath(definition) },
    modelName(definition),
    definition.is_default && h("span", { class: "tag" }, "Default"),
    definition.is_not_available && h("span", { class: "tag tag--caution" }, "Caution"))]));
  const set = (...children: Child[]) =>
    content.replaceChildren(...children.filter((child): child is Node | string => Boolean(child)));

  // The editor needs the local development server: it is left out of the published site.
  const edit = import.meta.env.DEV
    ? async (definition: ModelDefinition | null) => {
        const { modelEditor } = await import("./editor.ts");
        set(modelEditor(definition, () => show(definition?.drug, definition?.model)));
        element.dataset.view = "article";
      }
    : null;

  function show(drug?: string, model?: string): void {
    const definition = (drug && model && findModel(drug, model)) || (drug && DRUGS.includes(drug) ? defaultModel(drug) : registry[0]!);
    for (const [entry, link] of links) {
      if (entry === definition) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    set(...article(definition, () => onUse(definition), edit && (() => void edit(definition))));
    element.dataset.view = model ? "article" : "list"; // Narrow screens show one or the other.
    openDrug = definition.drug;
    fitList();
  }

  const groups = DRUGS.map((drug) => {
    const items = modelsForDrug(drug).map((definition) => ({
      element: h("li", {}, links.get(definition)!),
      text: `${drug} ${modelName(definition)} ${documentationFor(drug, definition.model)?.Title ?? ""}`.toLowerCase(),
    }));
    const heading = h("button", { type: "button", onClick: () => { openDrug = drug; fitList(); } }, drug, lineIcon("chevron"));
    return { drug, items, heading, element: h("section", {}, h("h3", {}, heading), h("ul", {}, ...items.map((item) => item.element))) };
  });
  const noMatch = h("p", { class: "note", role: "status" });
  const search = h("input", { type: "search", class: "control", placeholder: "Search models...", "aria-label": "Search models", onInput: () => fitList() });
  const listBox = h("div", { class: "model-groups" }, ...groups.map((group) => group.element));
  let openDrug = DRUGS[0]!;

  /** Show every matching model if there is room, otherwise only one drug, or the first matches. */
  function fitList(): void {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    for (const group of groups) {
      for (const item of group.items) item.element.hidden = !words.every((word) => item.text.includes(word));
      group.element.hidden = group.items.every((item) => item.element.hidden);
    }
    noMatch.textContent = groups.every((group) => group.element.hidden) ? "No model found." : "";
    const isTooHigh = () => listBox.scrollHeight > listBox.clientHeight + 1;
    listBox.classList.remove("is-collapsed");
    const isCollapsed = !words.length && isTooHigh();
    listBox.classList.toggle("is-collapsed", isCollapsed);
    for (const group of groups) {
      group.element.classList.toggle("is-open", group.drug === openDrug);
      group.heading.disabled = !isCollapsed;
      if (isCollapsed) group.heading.setAttribute("aria-expanded", String(group.drug === openDrug));
      else group.heading.removeAttribute("aria-expanded");
    }
    if (words.length && isTooHigh()) {
      const shown = groups.flatMap((group) => group.items.filter((item) => !item.element.hidden).map((item) => ({ item, group })));
      let left = 0;
      while (shown.length > 1 && isTooHigh()) {
        const { item, group } = shown.pop()!;
        item.element.hidden = true;
        group.element.hidden = group.items.every((other) => other.element.hidden);
        noMatch.textContent = `${++left} more: keep typing to narrow the list.`;
      }
    }
  }

  const list = h("nav", { class: "panel model-list", "aria-label": "Models" },
    h("div", { class: "model-tools" },
      h("div", { class: "search" }, lineIcon("search"), search),
      edit && h("button", { type: "button", class: "secondary", onClick: () => void edit(null) }, lineIcon("plus"), "Add a model"),
      noMatch),
    listBox);
  new ResizeObserver(fitList).observe(list);

  const element = h("div", { class: "library" }, list, content);
  return { element, show };
}
