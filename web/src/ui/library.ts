import katex from "katex";
import "katex/dist/katex.min.css";
import { documentationFor } from "../logic/documentation.ts";
import type { ModelDefinition } from "../logic/model.ts";
import { defaultModel, DRUGS, findModel, modelsForDrug, registry } from "../logic/registry.ts";
import { parseVariability } from "../logic/validate.ts";
import { caution, externalLink, h, icon, type Child } from "./dom.ts";
import { cautionText, formatNumber, modelName } from "./format.ts";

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
  const rows: [string, string][] = [
    ["Renal function", definition.renal_formula],
    ["Variability of clearance", !variability ? definition.eta_cl_expr
      : variability.unit === "cv" ? `${formatNumber(variability.value)}% (CV)` : `${formatNumber(variability.value)} (SD, log scale)`],
    ["Free fraction", definition.fu === null ? "Not set" : `${formatNumber(definition.fu * 100)}%`],
    ["Toxicity threshold", definition.toxicity_threshold === null ? "None" : `${formatNumber(definition.toxicity_threshold)} mg/L (total)`],
    ["Dose steps", `${formatNumber(definition.dose_increment)} g`],
    ["Highest daily dose", `${formatNumber(definition.max_dose)} g`],
  ];
  return h("dl", { class: "facts" }, ...rows.map(([name, value]) => h("div", {}, h("dt", {}, name), h("dd", {}, value))));
}

function article(definition: ModelDefinition, onUse: () => void, onEdit: (() => void) | null): Child[] {
  const doc = documentationFor(definition.drug, definition.model);
  const abstract = doc ? ([
    ["Introduction", doc.Abstract_Introduction], ["Methods", doc.Abstract_Methods],
    ["Results", doc.Abstract_Results], ["Conclusions", doc.Abstract_Conclusions],
  ] as const).filter(([, text]) => text.trim()) : [];
  const source = [doc?.Authors, [doc?.Journal, doc?.Year].filter(Boolean).join(", ")].filter(Boolean).join(" ");
  const link = doc && (/^https?:\/\//.test(doc.URL) ? externalLink(doc.URL, doc.DOI || "Open the article") : doc.DOI);
  const text = (title: string, content: string | undefined) =>
    content?.trim() && h("section", {}, h("h3", {}, title), h("p", { class: "preline" }, content));

  return [
    h("div", { class: "article-header" },
      h("div", {}, h("p", { class: "eyebrow" }, definition.drug), h("h2", {}, modelName(definition))),
      h("div", { class: "actions" },
        onEdit && h("button", { type: "button", class: "secondary", onClick: onEdit }, icon("pen"), "Edit"),
        h("button", { type: "button", class: "primary", onClick: onUse }, "Use this model", icon("arrow-right")))),
    doc && h("p", { class: "citation" }, h("strong", {}, doc.Title), h("br"), source, link && " · ", link),
    definition.is_not_available && caution("Use this model with caution", cautionText(definition)),
    h("section", {}, h("h3", {}, "Clearance (L/h)"),
      h("div", { class: "formulas" },
        h("div", {}, h("h4", {}, "Published formula"), doc?.Clearance_Formula ? formula(doc.Clearance_Formula) : "Not documented yet."),
        h("div", {}, h("h4", {}, "Used in the calculations"), h("code", {}, definition.clearance_expr),
          h("p", { class: "note" }, `renal_value: ${definition.renal_formula}`)))),
    h("section", {}, h("h3", {}, "Settings"), facts(definition)),
    text("Population studied", doc?.Population_Studied),
    text("Description", doc?.Model_Description),
    abstract.length > 0 && h("details", {}, h("summary", {}, "Abstract"),
      ...abstract.flatMap(([title, content]) => [h("h4", {}, title), h("p", { class: "preline" }, content)])),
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
        content.scrollIntoView({ block: "start" });
      }
    : null;

  function show(drug?: string, model?: string): void {
    const definition = (drug && model && findModel(drug, model)) || (drug && DRUGS.includes(drug) ? defaultModel(drug) : registry[0]!);
    for (const [entry, link] of links) {
      if (entry === definition) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    set(...article(definition, () => onUse(definition), edit && (() => void edit(definition))));
    // On a narrow screen the article is below the list.
    if (model && window.matchMedia("(max-width: 900px)").matches) content.scrollIntoView();
  }

  const list = h("nav", { class: "panel model-list", "aria-label": "Models" },
    edit && h("button", { type: "button", class: "secondary", onClick: () => void edit(null) }, icon("plus"), "Add a model"),
    ...DRUGS.flatMap((drug) => [h("h3", {}, drug), h("ul", {}, ...modelsForDrug(drug).map((definition) => h("li", {}, links.get(definition)!)))]));

  return { element: h("div", { class: "library" }, list, content), show };
}
