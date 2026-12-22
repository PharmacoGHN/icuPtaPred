import katex from "katex";
import "katex/dist/katex.min.css";
import { documentationFor, type ModelDocumentation } from "../logic/documentation.ts";
import { defaultModel, modelsForDrug, type ModelDefinition } from "../logic/registry.ts";
import { card, externalLink, h, icon, selectField, setOptions } from "./dom.ts";
import { DRUGS } from "./pta.ts";

const DEFAULT_WARNING =
  "This model is included in the library but has not been thoroughly validated yet. " +
  "Review the source and interpret results with caution.";

/** Text with $$...$$ blocks rendered as formulas. */
function formula(source: string): HTMLElement {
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

const block = (title: string, ...children: (Node | string)[]) =>
  h("div", { class: "icu-detail-block" }, h("h4", {}, title), ...children);

function article(definition: ModelDefinition, doc: ModelDocumentation | undefined): HTMLElement[] {
  const warning = definition.is_not_available &&
    h("div", { class: "icu-model-warning" },
      h("div", { class: "icu-model-warning__icon" }, icon("triangle-exclamation")),
      h("div", {},
        h("span", { class: "icu-model-warning__eyebrow" }, "Validation warning"),
        h("p", { class: "icu-model-warning__copy" }, definition.availability_message?.trim() || DEFAULT_WARNING)));
  const title = h("h3", { class: "article-title" }, doc?.Title || definition.model);
  if (!doc) return [title, ...(warning ? [warning] : []), h("p", {}, "No documentation is available for this model.")];

  const abstract = ([
    ["Introduction", doc.Abstract_Introduction],
    ["Methods", doc.Abstract_Methods],
    ["Results", doc.Abstract_Results],
    ["Conclusions", doc.Abstract_Conclusions],
  ] as const).filter(([, text]) => text.trim());
  const doi = doc.DOI && (/^https?:\/\//.test(doc.URL) ? externalLink(doc.URL, doc.DOI) : doc.DOI);

  return [
    title,
    ...(warning ? [warning] : []),
    block("Citation", h("div", {}, `${doc.Authors} ${doc.Journal}, ${doc.Year}. `, doi && "DOI: ", doi)),
    block("Abstract", abstract.length
      ? h("div", { class: "icu-abstract-sections" }, ...abstract.map(([heading, text]) =>
          h("div", { class: "icu-abstract-section" }, h("h5", {}, heading), h("div", { class: "icu-prose icu-prose--plaintext" }, text))))
      : "No abstract documented yet."),
    h("div", { class: "icu-detail-grid" },
      block("Clearance formula", formula(doc.Clearance_Formula)),
      block("Model description", doc.Model_Description || "Not documented yet."),
      block("Population studied", doc.Population_Studied || "Not documented yet.")),
  ];
}

export function libraryPage(): HTMLElement {
  const drug = selectField("Drug", DRUGS);
  const model = selectField("Model", []);
  const content = h("div", { class: "article" });

  const showModel = () => {
    const definition = modelsForDrug(drug.input.value).find((m) => m.model === model.input.value);
    if (definition) content.replaceChildren(...article(definition, documentationFor(definition.drug, definition.model)));
  };
  const showDrug = () => {
    setOptions(model.input, modelsForDrug(drug.input.value).map((m) => [m.model, m.model]), defaultModel(drug.input.value).model);
    showModel();
  };
  drug.input.addEventListener("change", showDrug);
  model.input.addEventListener("change", showModel);
  showDrug();

  return h("div", { class: "library-grid" },
    card("filter", "Filters", "icu-card--controls", drug.element, model.element),
    card("book-medical", "Model overview", "icu-card--article", content));
}
