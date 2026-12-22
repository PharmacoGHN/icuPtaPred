/** Model editor. Development server only: it saves through scripts/model-store.ts. */
import type { SaveRequest } from "../../scripts/model-store.ts";
import { documentationFor, type ModelDocumentation } from "../logic/documentation.ts";
import type { ModelDefinition } from "../logic/model.ts";
import { DRUGS, modelsForDrug } from "../logic/registry.ts";
import {
  exampleClearance, formatVariability, parseVariability, RENAL_FORMULAS, validateDefinition, type Variability,
} from "../logic/validate.ts";
import { checkbox, field, h, numberInput, readNumber, select, type Field } from "./dom.ts";
import { DEFAULT_CAUTION, formatShort, modelName } from "./format.ts";
import { formula, modelPath } from "./library.ts";
import { pager } from "./pager.ts";

const FLASH_KEY = "model-editor-message";

/** Message left by the editor before it reloaded the page. */
export function takeFlash(): string | null {
  const message = sessionStorage.getItem(FLASH_KEY);
  sessionStorage.removeItem(FLASH_KEY);
  return message;
}

async function send(method: "PUT" | "DELETE", body: object): Promise<void> {
  const response = await fetch("/__models", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(((await response.json()) as { error: string }).error);
}

function finish(message: string, path: string): void {
  sessionStorage.setItem(FLASH_KEY, message);
  location.hash = path;
  location.reload();
}

const text = (value = "") => h("input", { type: "text", value, autocomplete: "off" });
function area(value = "", rows = 3): HTMLTextAreaElement {
  const element = h("textarea", { rows });
  element.defaultValue = value;
  return element;
}

export function modelEditor(existing: ModelDefinition | null, onCancel: () => void): HTMLElement {
  const doc = existing && documentationFor(existing.drug, existing.model);
  const optional = (value: number | null | undefined) => (value === null || value === undefined ? {} : { value });
  const variability: Variability | null = existing ? parseVariability(existing.eta_cl_expr) : null;

  const drug = field("Drug", h("input", { type: "text", list: "known-drugs", value: existing?.drug, autocomplete: "off" }),
    { hint: "Use the EUCAST spelling" });
  const model = field("Model name", text(existing?.model), { hint: "Author_Year, for example Ehrmann_2019" });
  const isDefault = checkbox("Default model for this drug", existing?.is_default);
  const needsCaution = checkbox("Show a caution message", existing?.is_not_available);
  const cautionMessage = field("Caution message", area(existing?.availability_message ?? "", 2), { hint: `If empty: ${DEFAULT_CAUTION}` });

  const renalMetric = field("Renal function used", select(Object.entries(RENAL_FORMULAS), existing?.renal_metric ?? "cg_tbw"));
  const clearance = field("Clearance formula (L/h)", area(existing?.clearance_expr, 2), {
    hint: "Operators: + - * / ^ ( ). Use renal_value for the renal function (mL/min). Also available: weight (kg), height (cm), age, bsa, bmi, ibw, ajbw, lbw.",
  });
  const variabilityUnit = select([["cv", "% (CV)"], ["sd", "SD (log scale)"]], variability?.unit ?? "cv");
  variabilityUnit.setAttribute("aria-label", "Type of variability");
  const variabilityValue = field("Between-patient variability of clearance", numberInput({ min: 0, ...optional(variability?.value) }),
    { unit: variabilityUnit, hint: "Not the standard error of the estimate" });
  const fu = field("Free fraction", numberInput({ min: 0, max: 1, ...optional(existing?.fu) }), { hint: "0 to 1. Empty if unknown." });
  const toxicity = field("Toxicity threshold", numberInput({ min: 0, ...optional(existing?.toxicity_threshold) }),
    { unit: "mg/L", hint: "Total concentration. Empty if none." });
  const increment = field("Dose steps", numberInput({ min: 0, value: existing?.dose_increment ?? 1 }), { unit: "g" });
  const maxDose = field("Highest daily dose", numberInput({ min: 0, value: existing?.max_dose ?? 20 }), { unit: "g" });

  const publishedFormula = field("Published formula (LaTeX)", area(doc?.Clearance_Formula ?? "$$ CL =  $$", 2));
  const title = field("Article title", text(doc?.Title));
  const authors = field("Authors", text(doc?.Authors));
  const journal = field("Journal", text(doc?.Journal));
  const year = field("Year", text(doc?.Year));
  const doi = field("DOI", text(doc?.DOI));
  const url = field("Link", text(doc?.URL));
  const population = field("Population studied", area(doc?.Population_Studied, 2));
  const description = field("Description", area(doc?.Model_Description, 2));
  const introduction = field("Introduction", area(doc?.Abstract_Introduction));
  const methods = field("Methods", area(doc?.Abstract_Methods));
  const resultsText = field("Results", area(doc?.Abstract_Results));
  const conclusions = field("Conclusions", area(doc?.Abstract_Conclusions));

  const preview = h("div", { class: "preview", "aria-live": "polite" });
  const message = h("p", { class: "field-error", role: "alert" });
  const value = (f: Field) => f.input.value.trim();

  const readDefinition = (): ModelDefinition => {
    const spread = readNumber(variabilityValue.input);
    return {
      drug: value(drug),
      model: value(model),
      is_default: isDefault.input.checked,
      is_not_available: needsCaution.input.checked,
      availability_message: value(cautionMessage) || null,
      dose_increment: readNumber(increment.input) ?? 0,
      max_dose: readNumber(maxDose.input) ?? 0,
      toxicity_threshold: readNumber(toxicity.input),
      fu: readNumber(fu.input),
      renal_metric: value(renalMetric),
      renal_formula: RENAL_FORMULAS[value(renalMetric)]!,
      clearance_expr: value(clearance),
      eta_cl_expr: spread === null ? "" : formatVariability({ value: spread, unit: variabilityUnit.value as Variability["unit"] }),
    };
  };
  const readDocumentation = (): ModelDocumentation => ({
    drug: value(drug), model: value(model), Title: value(title), Authors: value(authors), Year: value(year),
    Journal: value(journal), DOI: value(doi), URL: value(url),
    Abstract_Introduction: value(introduction), Abstract_Methods: value(methods),
    Abstract_Results: value(resultsText), Abstract_Conclusions: value(conclusions),
    Clearance_Formula: value(publishedFormula), Model_Description: value(description), Population_Studied: value(population),
  });

  const fieldFor: Partial<Record<keyof ModelDefinition, Field>> = {
    drug, model, dose_increment: increment, max_dose: maxDose, toxicity_threshold: toxicity, fu,
    renal_metric: renalMetric, clearance_expr: clearance, eta_cl_expr: variabilityValue,
  };
  function showErrors(definition: ModelDefinition): boolean {
    const errors = validateDefinition(definition);
    for (const [name, target] of Object.entries(fieldFor)) target.setError(errors[name as keyof ModelDefinition] ?? null);
    return Object.keys(errors).length > 0;
  }

  function updatePreview(): void {
    cautionMessage.element.hidden = !needsCaution.input.checked;
    const definition = readDefinition();
    const values = definition.renal_metric === "none" ? [null] : [30, 60, 90, 120];
    const cell = (renal: number | null) => {
      try {
        const result = exampleClearance(definition, renal);
        return Number.isFinite(result) ? `${formatShort(result)} L/h` : "–";
      } catch {
        return "–";
      }
    };
    preview.replaceChildren(
      h("h4", {}, "Published formula"), formula(value(publishedFormula)),
      h("h4", {}, "Clearance given by your formula"),
      h("table", {},
        h("thead", {}, h("tr", {}, ...values.map((v) => h("th", { scope: "col" }, v === null ? "Example patient" : `${v} mL/min`)))),
        h("tbody", {}, h("tr", {}, ...values.map((v) => h("td", {}, cell(v)))))),
      h("p", { class: "note" }, "Example: man, 60 years, 75 kg, 175 cm. Check these values against the article."));
  }

  async function save(): Promise<void> {
    const definition = readDefinition();
    if (showErrors(definition)) {
      message.textContent = "Fix the highlighted fields before saving.";
      return;
    }
    const request: SaveRequest = {
      original: existing && { drug: existing.drug, model: existing.model }, definition, documentation: readDocumentation(),
    };
    await send("PUT", request);
    const isNewDrug = !DRUGS.includes(definition.drug);
    finish(`${modelName(definition)} was saved.${isNewDrug ? " New drug: run npm run update-eucast to get its MIC data." : ""}`, modelPath(definition));
  }
  async function remove(target: ModelDefinition): Promise<void> {
    if (!confirm(`Delete ${target.drug} ${modelName(target)} and its documentation?`)) return;
    await send("DELETE", { drug: target.drug, model: target.model });
    const next = modelsForDrug(target.drug).find((m) => m !== target);
    finish(`${modelName(target)} was deleted.`, next ? modelPath(next) : "#/models");
  }
  const run = (action: () => Promise<void>) => () => {
    message.textContent = "";
    action().catch((error: unknown) => { message.textContent = error instanceof Error ? error.message : String(error); });
  };

  updatePreview();
  const fields = pager(
    h("datalist", { id: "known-drugs" }, ...DRUGS.map((name) => h("option", { value: name }))),
    h("div", { class: "pair" }, drug.element, model.element),
    isDefault.element, needsCaution.element, cautionMessage.element,
    h("h3", {}, "Calculation"),
    renalMetric.element, clearance.element, publishedFormula.element, preview,
    variabilityValue.element,
    h("div", { class: "pair" }, fu.element, toxicity.element),
    h("div", { class: "pair" }, increment.element, maxDose.element),
    h("h3", {}, "Article"),
    title.element,
    h("div", { class: "pair" }, authors.element, journal.element),
    h("div", { class: "pair" }, year.element, doi.element),
    url.element, population.element, description.element,
    h("h3", {}, "Abstract"), introduction.element, methods.element, resultsText.element, conclusions.element);
  return h("form", {
    class: "editor", novalidate: true, onInput: () => { updatePreview(); fields.update(); },
    onChange: () => showErrors(readDefinition()),
    onSubmit: (event) => { event.preventDefault(); run(save)(); },
  },
    h("h2", {}, existing ? `Edit ${modelName(existing)}` : "Add a model"),
    fields.element,
    message,
    h("div", { class: "actions editor-actions" },
      h("button", { type: "submit", class: "primary" }, "Save"),
      h("button", { type: "button", class: "secondary", onClick: onCancel }, "Cancel"),
      existing && h("button", { type: "button", class: "danger", onClick: run(() => remove(existing)) }, "Delete")));
}
