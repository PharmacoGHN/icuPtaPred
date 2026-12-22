import { deriveBiological, type Biological, type CreatinineUnit, type Sex, type WeightUnit } from "../logic/biological.ts";
import { ecoffValue, type EucastData, type MicEntry } from "../logic/eucast.ts";
import {
  defaultModel, modelsForDrug, resolveParameters, type ModelDefinition, type ModelParameters,
} from "../logic/registry.ts";
import { round } from "../logic/math.ts";
import { buildMicGrid, cfrByDose } from "../logic/simulation.ts";
import { cfrFigure, clear, DOSE_COLORS, doseSteps, draw, fit, ptaFigure, type PtaInput } from "./charts.ts";
import { card, checkbox, h, icon, numberField, selectField, setOptions, tabs, type Field } from "./dom.ts";
import { formatNumber } from "./format.ts";

export const DRUGS = [
  ["Cefepime", "Cefepime"],
  ["Ceftazidime", "Ceftazidime"],
  ["Ceftolozane", "Ceftolozane"],
  ["Meropenem", "Meropenem"],
  ["Cefiderocol", "Cefiderocol"],
  ["Piperacillin-tazobactam", "Piperacilline Tazobactam"],
] as const;

const PROBABILISTIC = "probabilist";
const DEFAULT_PERCENTILE = 0.05;

const footerNote = (text: string) => h("div", { class: "icu-footer-note" }, text);
const badge = (text: string, className = "icu-target-badge") =>
  h("div", { class: "icu-target-badges" }, h("span", { class: className }, text));

function percentileBadge(percentile: number): HTMLElement {
  const value = round(percentile * 100, 1);
  const isTeen = value % 100 >= 11 && value % 100 <= 13;
  const suffix = isTeen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[value % 10] ?? "th");
  return badge(
    `The Css/MIC values correspond to the ${value}${suffix} percentile ` +
      `(${round(100 - value, 1)}% of patients are expected to have higher concentration).`,
    "icu-target-info-badge",
  );
}

const metric = (label: string, value: number, unit: string, emphasis = false) =>
  h("div", { class: `icu-summary-metric${emphasis ? " icu-summary-metric--emphasis" : ""}` },
    h("span", { class: "icu-summary-metric__label" }, label),
    h("span", { class: "icu-summary-metric__value" }, `${round(value, 1)} ${unit}`));

function patientSummary(definition: ModelDefinition, biological: Biological, parameters: ModelParameters): HTMLElement {
  const { estimatedRenalValue, renalValue, usedManualRenal } = parameters;
  return h("div", { class: "icu-patient-summary" },
    h("span", { class: "icu-patient-summary__title" }, "Patient information"),
    h("p", { class: "icu-patient-summary__copy" }, `Model: ${definition.model}. Renal formula: ${definition.renal_formula}.`),
    usedManualRenal &&
      h("p", { class: "icu-patient-summary__copy" }, "Manual override is active for the selected model."),
    h("div", { class: "icu-patient-summary__grid" },
      metric("TBW", biological.tbw, "kg", true),
      metric("IBW", biological.ibw, "kg"),
      metric("AJBW", biological.ajbw, "kg"),
      metric("LBW", biological.lbw, "kg"),
      estimatedRenalValue !== null && metric(`${definition.renal_formula} value`, estimatedRenalValue, "mL/min", true),
      usedManualRenal && renalValue !== null && metric("Manual override", renalValue, "mL/min")));
}

export function ptaPage(loadEucast: () => Promise<EucastData>): HTMLElement {
  // ---- Inputs -------------------------------------------------------------
  const bacteria = selectField("Bacteria", [[PROBABILISTIC, "Probabilistic"]]);
  const drug = selectField("Antibiotique", [["", "Select a drug"], ...DRUGS]);
  const dose = numberField("Dose Antibiotique (g)", 0, { min: 0, max: 40, step: 0.125 });
  const additional = numberField("Additional concentration to plot (mg/L)", 0, { min: 0, step: 0.5 });
  const advanced = checkbox("Advanced user mode", false);
  const freeFraction = checkbox("Use free fraction", true);
  const percentile = numberField("Concentration percentile", DEFAULT_PERCENTILE, { min: 0, max: 1, step: 0.01 });
  const model = selectField("Population PK model", []);

  const age = numberField("Age", 18, { min: 0, max: 120 });
  const height = numberField("Taille (cm)", 180, { min: 0, max: 250 });
  const weight = numberField("Poids total", 70, { min: 0, max: 1100, step: "any" });
  const weightUnit = selectField("Unit", [["kg", "kg"], ["lbs", "lbs"]]);
  const creatinine = numberField("Creatinine", 60, { min: 0, max: 1500, step: "any" });
  const creatinineUnit = selectField("Unit", [["mg/dL", "mg/dL"], ["uM/L", "µmol/L"]], "uM/L");
  const sex = selectField("Sex", [["Male", "Male"], ["Female", "Female"]]);
  const urineCreatinine = numberField("", 0, { min: 0, max: 100, step: "any" });
  const urineOutput = numberField("Urine output (mL / 24 h)", 0, { min: 0, max: 20000, step: 50 });
  const manualRenal = numberField("Manual renal function override (mL/min)", null, { min: 0, step: "any" });

  // ---- Outputs ------------------------------------------------------------
  const modelWarning = h("div");
  const renalNote = h("div");
  const message = h("div", { class: "form-message", role: "alert" });
  const summary = h("div", {},
    h("div", { class: "icu-patient-summary" },
      h("span", { class: "icu-patient-summary__title" }, "Patient information"),
      h("p", { class: "icu-patient-summary__copy" },
        "Compute PTA to display the model renal formula, the renal value used, and the derived weight values.")));
  const chart = (label: string) => h("div", { class: "chart", role: "img", "aria-label": label });
  const doseChart = chart("Css/MIC ratio by MIC for the selected dose and its neighbours");
  const intervalChart = chart("Css/MIC ratio by MIC with its 95% probability interval");
  const cfrChart = chart("Cumulative fraction of response by daily dose");
  const [doseHeader, doseFooter, intervalHeader, intervalFooter] = [h("div"), h("div"), h("div"), h("div")];
  const cfrFooter = h("div", {},
    footerNote("Select a bacterium from EUCAST to compute the cumulative fraction of response."));

  const staleNote = h("div", { class: "stale-note", role: "status", hidden: true },
    "The inputs have changed since these results were computed. Compute PTA again to update them.");

  let eucast: EucastData = {};
  let hasResults = false;

  const selectedModel = (): ModelDefinition | null => {
    if (!drug.input.value) return null;
    const chosen = modelsForDrug(drug.input.value).find((m) => m.model === model.input.value);
    return advanced.input.checked && chosen ? chosen : defaultModel(drug.input.value);
  };
  const selectedMic = (): MicEntry | null => eucast[drug.input.value]?.[bacteria.input.value] ?? null;
  /** Number, or null when the field is empty. */
  const read = (field: Field<HTMLInputElement>): number | null =>
    field.input.value.trim() === "" || Number.isNaN(field.input.valueAsNumber) ? null : field.input.valueAsNumber;

  function updateBacteria(): void {
    const species = Object.keys(eucast[drug.input.value] ?? {}).sort();
    setOptions(bacteria.input, [[PROBABILISTIC, "Probabilistic"], ...species.map((name) => [name, name] as const)],
      bacteria.input.value);
  }

  function updateModels(): void {
    const models = drug.input.value ? modelsForDrug(drug.input.value) : [];
    setOptions(model.input, models.map((m) => [m.model, m.model]), drug.input.value ? defaultModel(drug.input.value).model : undefined);
  }

  function updateNotes(): void {
    const definition = selectedModel();
    const isAdvanced = advanced.input.checked;
    for (const element of [freeFraction.element, percentile.element, model.element]) element.hidden = !isAdvanced;

    modelWarning.replaceChildren();
    if (isAdvanced && definition?.is_not_available) {
      modelWarning.append(h("div", { class: "icu-select-warning" },
        h("span", { class: "icu-select-warning__icon" }, icon("triangle-exclamation")),
        h("p", { class: "icu-select-warning__copy" },
          `This selected model requires caution. See the model documentation for ${definition.model} in the Model Library.`)));
    }

    const manual = read(manualRenal);
    const copy = !definition
      ? "Select a drug to display the renal function method used by the current model."
      : definition.renal_metric === "none"
        ? "This model does not use a renal function formula."
        : manual !== null && manual > 0
          ? `Manual override will replace ${definition.renal_formula}.`
          : `This model uses ${definition.renal_formula}.`;
    renalNote.replaceChildren(h("div", { class: `icu-renal-note${definition ? "" : " icu-renal-note--placeholder"}` },
      h("span", { class: "icu-renal-note__title" }, "Renal function source"),
      h("p", { class: "icu-renal-note__copy" }, copy)));

    // The calculation expects g/L with mg/dL serum values, and mmol/L otherwise.
    urineCreatinine.label.textContent =
      `Urinary creatinine (${creatinineUnit.input.value === "mg/dL" ? "g/L" : "mmol/L"})`;
  }

  /** Show every problem next to its field; true when the inputs can be used. */
  function validate(): boolean {
    let valid = true;
    const check = (field: Field<HTMLInputElement> | Field<HTMLSelectElement>, error: string | false | null) => {
      field.setError(error || null);
      if (error) valid = false;
    };
    const range = (field: Field<HTMLInputElement>, name: string, low: number, high: number, unit: string) => {
      const value = read(field);
      check(field, value === null ? `${name} is required`
        : (value < low || value > high) && `${name} must be between ${low} and ${high} ${unit}`);
    };
    const positive = (field: Field<HTMLInputElement>, name: string) =>
      check(field, !((read(field) ?? 0) > 0) && `${name} must be greater than 0`);
    const notNegative = (field: Field<HTMLInputElement>, name: string) =>
      check(field, (read(field) ?? 0) < 0 && `${name} must be greater than or equal to 0`);

    check(drug, !drug.input.value && "Choose a drug before computing PTA");
    positive(dose, "Dose");
    notNegative(additional, "Concentration");
    const p = read(percentile);
    check(percentile, advanced.input.checked && !(p !== null && p > 0 && p < 1) && "Concentration percentile must be between 0 and 1");

    const ageValue = read(age);
    check(age, !(ageValue !== null && ageValue > 0 && ageValue <= 120) && "Age must be greater than 0 and at most 120");
    range(height, "Height", 10, 250, "cm");
    const isPounds = weightUnit.input.value === "lbs";
    range(weight, "Weight", 1, isPounds ? 1100 : 500, isPounds ? "lbs" : "kg");
    positive(creatinine, "Creatinine");
    notNegative(manualRenal, "Manual renal function");

    // Without these the measured clearance is 0, and the concentration infinite.
    const needsUrine = selectedModel()?.renal_metric === "uvp" && !((read(manualRenal) ?? 0) > 0);
    for (const [field, name] of [[urineCreatinine, "Urinary creatinine"], [urineOutput, "Urine output"]] as const) {
      if (needsUrine && !((read(field) ?? 0) > 0)) check(field, `${name} is required by this model`);
      else notNegative(field, name);
    }
    return valid;
  }

  async function compute(): Promise<void> {
    const showMessage = (text: string) => { message.textContent = text; };
    showMessage("");
    if (!validate()) return showMessage("Please fix the highlighted inputs before continuing.");

    const definition = selectedModel()!;
    const biological = deriveBiological({
      sex: sex.input.value as Sex,
      age: read(age)!,
      weight: read(weight)!,
      weightUnit: weightUnit.input.value as WeightUnit,
      height: read(height)!,
      creatinine: read(creatinine)!,
      creatinineUnit: creatinineUnit.input.value as CreatinineUnit,
      urineCreatinine: read(urineCreatinine) ?? 0,
      urineOutput: read(urineOutput) ?? 0,
    });
    const parameters = resolveParameters(definition, biological, read(manualRenal));
    if (!(parameters.clearance > 0 && Number.isFinite(parameters.clearance))) {
      return showMessage(`${definition.model} predicts no drug clearance for this patient (outside the range of the model).`);
    }

    const wantsFree = !advanced.input.checked || freeFraction.input.checked;
    const useFree = wantsFree && definition.fu !== null;
    if (wantsFree && !useFree) showMessage("The selected model has no free fraction configured. Total Css was used.");

    const mic = selectedMic();
    const micRows = mic?.mic_distribution ?? [];
    const doseG = read(dose)!;
    const additionalConcentration = read(additional);
    const input: PtaInput = {
      dose: doseG,
      doseIncrement: definition.dose_increment,
      exposure: {
        clearance: parameters.clearance,
        etaClearance: parameters.etaClearance,
        multiplier: useFree ? definition.fu! : 1,
      },
      freeFraction: useFree,
      percentile: advanced.input.checked ? read(percentile)! : DEFAULT_PERCENTILE,
      mics: buildMicGrid(micRows.map((row) => row.mic)),
      ecoff: mic && ecoffValue(mic),
      toxicityThreshold: definition.toxicity_threshold,
      additionalConcentration: additionalConcentration !== null && additionalConcentration > 0 ? additionalConcentration : null,
    };
    const { multiplier } = input.exposure;

    summary.replaceChildren(patientSummary(definition, biological, parameters));
    doseHeader.replaceChildren(percentileBadge(input.percentile));
    intervalHeader.replaceChildren(percentileBadge(input.percentile));
    doseFooter.replaceChildren(
      h("div", { class: "icu-dose-badges" }, ...doseSteps(doseG, definition.dose_increment).map((value, index) =>
        value > 0 && h("span", { class: "icu-dose-badge", style: `background-color:${DOSE_COLORS[index]}` }, `${formatNumber(value)} g`))));
    if (input.toxicityThreshold !== null) {
      doseFooter.append(badge(`Toxicity threshold${useFree ? " (free)" : ""}: ${round(input.toxicityThreshold * multiplier, 1)} mg/L`,
        "icu-target-badge icu-target-badge--toxicity"));
    }
    if (input.additionalConcentration !== null) {
      doseFooter.append(badge(`Plotted concentration: ${round(input.additionalConcentration, 1)} mg/L`));
    }
    intervalFooter.replaceChildren(mic
      ? h("div", { class: "icu-footer-metrics" },
          h("span", {}, h("b", {}, "Probability interval: "), "95%"),
          h("span", {}, h("b", {}, "ECOFF: "), /\d/.test(mic.ecoff) ? `${mic.ecoff} mg/L` : "Not defined"),
          h("span", {}, h("b", {}, "Confidence interval: "), mic.ecoff_ci || "Not defined"))
      : footerNote("The 95% probability interval is shown across the default MIC range."));

    const drawings = [draw(doseChart, ptaFigure("doses", input)), draw(intervalChart, ptaFigure("interval", input))];
    if (mic) {
      const points = cfrByDose(definition.dose_increment, definition.max_dose, input.exposure, micRows, definition.toxicity_threshold);
      drawings.push(draw(cfrChart, cfrFigure(points)));
      cfrFooter.replaceChildren(footerNote("The dashed reference lines highlight 10% and 90% CFR."));
    } else {
      drawings.push(clear(cfrChart));
      cfrFooter.replaceChildren(footerNote("Select a bacterium from EUCAST to compute the cumulative fraction of response."));
    }
    hasResults = true;
    staleNote.hidden = true;
    await Promise.all(drawings);
  }

  // ---- Behaviour ----------------------------------------------------------
  drug.input.addEventListener("change", () => {
    updateBacteria();
    updateModels();
  });
  const onEdit = () => {
    updateNotes();
    staleNote.hidden = !hasResults;
  };
  const computeButton = h("button", { type: "submit", class: "icu-primary-button" }, "Compute PTA");
  const form = h("form", {
    class: "pta-grid", novalidate: true,
    onInput: onEdit,
    onChange: onEdit,
    onSubmit: (event) => {
      event.preventDefault();
      compute().catch((error: unknown) => {
        console.error(error);
        message.textContent = `The computation failed: ${error instanceof Error ? error.message : String(error)}`;
      });
    },
  },
    card("vial", "Pathogen and regimen", "icu-card--controls",
      bacteria.element, drug.element, dose.element, additional.element,
      advanced.element, freeFraction.element, percentile.element, model.element, modelWarning,
      h("p", { class: "icu-inline-note" }, "The probability interval is fixed at 95%."),
      computeButton, message, summary),
    card("chart-area", "Simulation outputs", "",
      staleNote,
      tabs("Simulation outputs", [
        { label: "Dose-response", content: h("div", {}, doseHeader, doseChart, doseFooter), onShow: () => void fit(doseChart) },
        { label: "Probability interval", content: h("div", {}, intervalHeader, intervalChart, intervalFooter), onShow: () => void fit(intervalChart) },
        { label: "CFR", content: h("div", {}, cfrChart, cfrFooter), onShow: () => void fit(cfrChart) },
      ])),
    card("user-injured", "Patient profile", "icu-card--controls",
      age.element, height.element,
      h("div", { class: "field-row" }, weight.element, weightUnit.element),
      h("div", { class: "field-row" }, creatinine.element, creatinineUnit.element),
      sex.element,
      h("div", { class: "field-row field-row--even" }, urineCreatinine.element, urineOutput.element),
      manualRenal.element, renalNote));

  updateNotes();
  loadEucast().then(
    (data) => { eucast = data; updateBacteria(); },
    () => { message.textContent = "EUCAST MIC data could not be loaded: only the probabilistic view is available."; },
  );
  return form;
}
