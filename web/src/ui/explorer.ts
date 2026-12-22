import { assess, type Assessment } from "../logic/assessment.ts";
import { deriveBiological, type Biological, type CreatinineUnit, type Sex, type WeightUnit } from "../logic/biological.ts";
import { ecoffValue, type EucastData, type MicEntry } from "../logic/eucast.ts";
import { resolveParameters, type ModelDefinition, type ModelParameters } from "../logic/model.ts";
import { defaultModel, DRUGS, findModel, modelsForDrug } from "../logic/registry.ts";
import { cfrByDose, probabilityAbove } from "../logic/simulation.ts";
import { cfrFigure, draw, exposureFigure, type Figure } from "./charts.ts";
import {
  caution, checkbox, field, h, icon, numberInput, readNumber, select, setOptions, tabs, type Child, type Field,
} from "./dom.ts";
import { cautionText, formatNumber, formatPercent, formatShort, modelName, ordinal } from "./format.ts";

const DEFAULT_PERCENTILE = 5;
const FREQUENT_SPECIES = 8;

interface Result {
  definition: ModelDefinition;
  parameters: ModelParameters;
  biological: Biological;
  assessment: Assessment;
  species: string | null;
  mic: MicEntry | null;
  /** 0 to 1 */
  percentile: number;
  /** mg/L, on the same scale as the results */
  additional: number | null;
}

export interface Explorer {
  element: HTMLElement;
  /** Start from a given model, keeping the patient. */
  useModel(definition: ModelDefinition): void;
}

const stat = (label: string, value: string, ...details: Child[]) =>
  h("div", { class: "stat" }, h("dt", {}, label), h("dd", {}, value, ...details.map((d) => d && h("small", {}, d))));

export function createExplorer(loadEucast: () => Promise<EucastData>): Explorer {
  let eucast: EucastData = {};

  // ---- Regimen ------------------------------------------------------------
  const drug = field("Antibiotic", select([["", "Select…"], ...DRUGS.map((name) => [name, name] as const)]));
  const doseHint = h("span");
  const stepDose = (direction: number) => h("button", {
    type: "button", class: "step", "aria-label": direction < 0 ? "Decrease the dose" : "Increase the dose",
    onClick: () => {
      const increment = currentModel()?.dose_increment ?? 1;
      setDose(Math.max(0, (readNumber(dose.input) ?? 0) + direction * increment));
    },
  }, direction < 0 ? "−" : "+");
  const dose = field("Daily dose, continuous infusion", numberInput({ min: 0 }), {
    unit: h("span", { class: "stepper" }, h("span", { class: "unit" }, "g/day"), stepDose(-1), stepDose(1)), hint: doseHint,
  });
  const pathogen = field("Pathogen (optional)", select([["", "None: use a standard MIC range"]]));

  // ---- Patient ------------------------------------------------------------
  const sexInput = (value: Sex) => h("input", { type: "radio", name: "sex", value });
  const sexInputs = [sexInput("Male"), sexInput("Female")];
  const sexField = h("fieldset", { class: "field segmented" }, h("legend", {}, "Sex"),
    h("div", {}, ...sexInputs.map((input) => h("label", {}, input, input.value))));
  const weightUnit = select([["kg", "kg"], ["lbs", "lbs"]]);
  weightUnit.setAttribute("aria-label", "Weight unit");
  const creatinineUnit = select([["uM/L", "µmol/L"], ["mg/dL", "mg/dL"]]);
  creatinineUnit.setAttribute("aria-label", "Serum creatinine unit");
  const urineUnit = h("span", { class: "unit" });
  const age = field("Age", numberInput({ min: 0, max: 120 }), { unit: "years" });
  const height = field("Height", numberInput({ min: 10, max: 250 }), { unit: "cm" });
  const weight = field("Weight", numberInput({ min: 1 }), { unit: weightUnit });
  const creatinine = field("Serum creatinine", numberInput({ min: 0 }), { unit: creatinineUnit });

  // ---- Renal function -----------------------------------------------------
  const renalText = h("p", { class: "renal-value" });
  const useManual = checkbox("Enter the renal function myself");
  const manualRenal = field("Renal function", numberInput({ min: 0 }), { unit: "mL/min" });
  const urineCreatinine = field("Urinary creatinine", numberInput({ min: 0 }), { unit: urineUnit });
  const urineOutput = field("Urine output", numberInput({ min: 0 }), { unit: "mL/24 h" });
  const urineFields = h("div", { class: "pair" }, urineCreatinine.element, urineOutput.element);
  const renal = h("div", { class: "renal" }, urineFields, renalText, useManual.element, manualRenal.element);

  // ---- Model and options --------------------------------------------------
  const model = field("Population PK model", select([]));
  const freeFraction = checkbox("Show free (unbound) concentrations", true);
  const percentile = field("Percentile shown", numberInput({ min: 0, max: 100, value: DEFAULT_PERCENTILE }), {
    unit: "%", hint: "With 5%, 95% of patients are expected to have a higher concentration.",
  });
  const additional = field("Extra concentration to plot", numberInput({ min: 0 }), { unit: "mg/L" });
  const optionsSummary = h("summary");
  const options = h("details", { class: "options panel" }, optionsSummary,
    model.element, freeFraction.element, percentile.element, additional.element);

  // ---- Results ------------------------------------------------------------
  const pending = h("div", { class: "pending panel" });
  const results = h("div", { class: "results-content" });
  const heading = h("header", { class: "results-header" });
  const stats = h("dl", { class: "stats" });
  const basis = h("div", { class: "basis" });
  const doseTable = h("div", { class: "table-scroll" });
  const chart = (label: string) => h("div", { class: "chart", role: "group", "aria-label": label });
  const intervalChart = chart("Css/MIC ratio by MIC with the range covering 95% of patients");
  const dosesChart = chart("Css/MIC ratio by MIC for neighbouring doses");
  const cfrChart = chart("Cumulative fraction of response and toxicity risk by daily dose");
  const cfrEmpty = h("p", { class: "note" }, "Select a pathogen to see the cumulative fraction of response (CFR).");
  const intervalNote = h("p", { class: "note" });
  const micTable = h("div", { class: "table-scroll" });
  // Narrow screens only: a bar fixed at the bottom, to go from the form to the results and back.
  const jumpBar = h("button", { type: "button", class: "jump", onClick: () => {
    (showsResults ? form : resultsPanel).scrollIntoView({ behavior: "smooth" });
  } });
  let showsResults = false;
  let keyFigures = "";
  const renderJumpBar = () => jumpBar.replaceChildren(
    h("span", {}, showsResults ? "Back to the inputs" : keyFigures), icon(showsResults ? "arrow-up" : "arrow-down"));

  let result: Result | null = null;
  let visibleTab = 0;
  const views = tabs("Charts", [
    { label: "Exposure by MIC", content: h("div", {}, intervalChart, intervalNote) },
    { label: "Neighbouring doses", content: dosesChart },
    { label: "CFR by dose", content: h("div", {}, cfrEmpty, cfrChart) },
    { label: "Probability table", content: micTable },
  ], (index) => { visibleTab = index; drawVisible(); });
  results.append(
    h("div", { class: "panel" }, heading, views),
    h("div", { class: "panel" }, h("h3", {}, "Summary"), stats, basis),
    h("div", { class: "panel" }, doseTable));
  const resultsPanel = h("section", { class: "results", "aria-label": "Results" }, pending, results);

  // ---- Reading the form ---------------------------------------------------
  const currentModel = (): ModelDefinition | null =>
    drug.input.value ? (findModel(drug.input.value, model.input.value) ?? defaultModel(drug.input.value)) : null;
  const currentMic = (): MicEntry | null => eucast[drug.input.value]?.[pathogen.input.value] ?? null;
  const usesUrine = () => currentModel()?.renal_metric === "uvp" && !useManual.input.checked;
  const usesManual = () => useManual.input.checked && currentModel()?.renal_metric !== "none";

  interface Rule {
    field: Field<HTMLInputElement>;
    name: string;
    required: boolean;
    problem: (value: number) => string | false;
  }
  const above0 = (value: number) => value <= 0 && "Must be greater than 0";
  const between = (low: number, high: number, unit: string) => (value: number) =>
    (value < low || value > high) && `Must be between ${low} and ${high} ${unit}`;

  function rules(): Rule[] {
    const isPounds = weightUnit.value === "lbs";
    return [
      { field: dose, name: "daily dose", required: true, problem: above0 },
      { field: age, name: "age", required: true, problem: (v) => above0(v) || (v > 120 && "Must be at most 120 years") },
      { field: height, name: "height", required: true, problem: between(10, 250, "cm") },
      { field: weight, name: "weight", required: true, problem: between(1, isPounds ? 1100 : 500, isPounds ? "lbs" : "kg") },
      { field: creatinine, name: "serum creatinine", required: true, problem: above0 },
      ...(usesUrine() ? [
        { field: urineCreatinine, name: "urinary creatinine", required: true, problem: above0 },
        { field: urineOutput, name: "urine output", required: true, problem: above0 },
      ] : []),
      ...(usesManual() ? [{ field: manualRenal, name: "renal function", required: true, problem: above0 }] : []),
      { field: percentile, name: "percentile shown", required: true, problem: (v) => (v <= 0 || v >= 100) && "Must be between 0 and 100" },
      { field: additional, name: "extra concentration", required: false, problem: above0 },
    ];
  }
  const problemOf = (rule: Rule): string | null => {
    if (rule.field.input.validity.badInput) return "Enter a number";
    const value = readNumber(rule.field.input);
    return value === null ? null : rule.problem(value) || null;
  };

  /** What is still needed before anything can be computed. */
  function outstanding(): string[] {
    const items: string[] = [];
    if (!drug.input.value) items.push("Antibiotic");
    for (const rule of rules()) {
      const problem = problemOf(rule);
      const name = rule.name[0]!.toUpperCase() + rule.name.slice(1);
      if (problem) items.push(`${name}: ${problem.toLowerCase()}`);
      else if (rule.required && readNumber(rule.field.input) === null) items.push(name);
    }
    if (!sexInputs.some((input) => input.checked)) items.push("Sex");
    return items;
  }

  const readBiological = (): Biological => deriveBiological({
    sex: sexInputs.find((input) => input.checked)!.value as Sex,
    age: readNumber(age.input)!,
    weight: readNumber(weight.input)!,
    weightUnit: weightUnit.value as WeightUnit,
    height: readNumber(height.input)!,
    creatinine: readNumber(creatinine.input)!,
    creatinineUnit: creatinineUnit.value as CreatinineUnit,
    urineCreatinine: readNumber(urineCreatinine.input) ?? 0,
    urineOutput: readNumber(urineOutput.input) ?? 0,
  });

  // ---- Rendering ----------------------------------------------------------
  function renderHeading({ definition, parameters, assessment, biological }: Result): void {
    const renalSource = parameters.usedManualRenal ? "Entered renal function" : definition.renal_formula;
    const facts = [
      ...(parameters.renalValue === null ? [] : [`${renalSource}: ${formatNumber(parameters.renalValue)} mL/min`]),
      `Drug clearance: ${formatShort(parameters.clearance)} L/h`,
      assessment.isFree ? `Free concentrations (${formatNumber(definition.fu! * 100)}% of total)` : "Total concentrations",
    ];
    const body = [
      `Total ${formatNumber(biological.tbw, 4)} kg`, `ideal ${biological.ibw} kg`, `adjusted ${biological.ajbw} kg`,
      `lean ${biological.lbw} kg`, `BMI ${biological.bmi} kg/m²`, `BSA ${biological.bsa} m²`,
    ];
    basis.replaceChildren(
      h("p", {}, facts.join(" · ")),
      h("details", {}, h("summary", {}, "Body weights used"), h("p", {}, body.join(", "))));
    heading.replaceChildren(
      h("h2", {}, `${definition.drug} ${formatNumber(assessment.selected.dose)} g/day`),
      h("p", {}, "Model: ",
        h("a", { href: `#/models/${encodeURIComponent(definition.drug)}/${encodeURIComponent(definition.model)}` }, modelName(definition))),
      ...(definition.is_not_available ? [caution("Use this model with caution", cautionText(definition))] : []),
      ...(assessment.selected.dose > definition.max_dose
        ? [caution("Unusually high dose", `The highest daily dose set for this model is ${formatNumber(definition.max_dose)} g.`)] : []),
    );
  }

  function renderStats({ assessment, percentile: p, species }: Result): void {
    const { selected, coveredMic, toxicityThreshold } = assessment;
    const free = assessment.isFree ? "free " : "";
    const upTo = (mic: number | null) => (mic === null ? "None" : `≤ ${formatNumber(mic)} mg/L`);
    stats.replaceChildren(
      stat(`Median ${free}Css`, `${formatShort(selected.median)} mg/L`,
        `95% of patients: ${formatShort(selected.low)} to ${formatShort(selected.high)}`),
      stat(`MIC covered in ${formatNumber((1 - p) * 100)}% of patients`, upTo(coveredMic.one), `For Css ≥ 4 × MIC: ${upTo(coveredMic.four)}`),
      stat("Response (CFR)", selected.cfr === null ? "–" : formatPercent(selected.cfr),
        species === null ? "Select a pathogen" : h("span", {}, "Css > MIC across ", h("i", {}, species))),
      stat("Toxicity risk", selected.toxicity === null ? "–" : formatPercent(selected.toxicity),
        toxicityThreshold === null ? "No threshold for this model" : `${free ? "Free " : ""}Css above ${formatShort(toxicityThreshold)} mg/L`));
  }

  function renderDoses({ assessment }: Result): void {
    const percent = (value: number | null) => h("td", {}, value === null ? "–" : formatPercent(value));
    doseTable.replaceChildren(h("table", { class: "doses" },
      h("caption", {}, "Compare doses"),
      h("thead", {}, h("tr", {}, ...["Daily dose", "Median Css", "95% of patients", "CFR", "Toxicity risk"].map((text) => h("th", { scope: "col" }, text)))),
      h("tbody", {}, ...assessment.doses.map((row) => h("tr", { class: row.step === 0 && "selected" },
        h("th", { scope: "row" }, row.step === 0
          ? `${formatNumber(row.dose)} g (selected)`
          : h("button", { type: "button", class: "link", "aria-label": `Select ${formatNumber(row.dose)} g/day`, onClick: () => setDose(row.dose) },
              `${formatNumber(row.dose)} g`)),
        h("td", {}, `${formatShort(row.median)} mg/L`),
        h("td", {}, `${formatShort(row.low)} to ${formatShort(row.high)}`),
        percent(row.cfr), percent(row.toxicity))))));
  }

  function renderMicTable({ assessment, mic }: Result): void {
    const total = mic?.mic_distribution.reduce((sum, row) => sum + row.distribution, 0) ?? 0;
    const frequency = new Map(mic?.mic_distribution.map((row) => [row.mic, row.distribution / total]));
    const reach = (concentration: number) =>
      h("td", {}, formatPercent(probabilityAbove(assessment.selected.dose * 1000, assessment.exposure, concentration)));
    micTable.replaceChildren(h("table", {},
      h("caption", {}, "Proportion of patients reaching each target at the selected dose"),
      h("thead", {}, h("tr", {}, ...["MIC", "Css > MIC", "Css > 4 × MIC", ...(mic ? ["Strains with this MIC"] : [])].map((text) => h("th", { scope: "col" }, text)))),
      h("tbody", {}, ...assessment.mics.map((value) => h("tr", {},
        h("th", { scope: "row" }, `${formatNumber(value)} mg/L`), reach(value), reach(4 * value),
        mic && h("td", {}, frequency.has(value) ? formatPercent(frequency.get(value)!) : "–"))))));
  }

  /** Only the visible chart is drawn: a hidden one has no size. */
  function drawVisible(): void {
    if (!result) return;
    const { assessment, definition, mic, percentile: p } = result;
    const input = { assessment, percentile: p, ecoff: mic && ecoffValue(mic), additionalConcentration: result.additional, width: views.clientWidth };
    let job: [HTMLElement, Figure] | null = null;
    if (visibleTab === 0) job = [intervalChart, exposureFigure("interval", input)];
    if (visibleTab === 1) job = [dosesChart, exposureFigure("doses", input)];
    if (visibleTab === 2 && mic) {
      const points = cfrByDose(definition.dose_increment, definition.max_dose, assessment.exposure, mic.mic_distribution, definition.toxicity_threshold);
      job = [cfrChart, cfrFigure(points, assessment.selected)];
    }
    if (job) draw(...job).catch((error: unknown) => { console.error(error); });
  }

  function render(next: Result): void {
    result = next;
    renderHeading(next);
    renderStats(next);
    renderDoses(next);
    renderMicTable(next);
    const { mic } = next;
    cfrChart.hidden = !mic;
    cfrEmpty.hidden = mic !== null;
    const curve = ordinal(Number((next.percentile * 100).toPrecision(6)));
    intervalNote.replaceChildren(`The green line is the ${curve} percentile: ${formatNumber((1 - next.percentile) * 100)}% of patients are expected to be above it.`,
      ...(mic ? [` ECOFF: ${/\d/.test(mic.ecoff) ? `${mic.ecoff} mg/L` : "not defined"}${mic.ecoff_ci ? ` (confidence interval ${mic.ecoff_ci})` : ""}.`] : []));
    const { selected } = next.assessment;
    keyFigures = [
      `${formatShort(selected.median)} mg/L`,
      ...(selected.cfr === null ? [] : [`CFR ${formatPercent(selected.cfr)}`]),
      ...(selected.toxicity === null ? [] : [`toxicity ${formatPercent(selected.toxicity)}`]),
    ].join(" · ");
    renderJumpBar();
    drawVisible();
  }

  /** Hide results that no longer match the inputs, and say what is missing. */
  function setPending(content: Child[], status = ""): void {
    const isPending = content.length > 0;
    pending.hidden = !isPending;
    pending.replaceChildren(...content.filter((c): c is Node | string => Boolean(c)));
    results.hidden = isPending && result === null;
    results.inert = isPending;
    resultsPanel.classList.toggle("is-pending", isPending && result !== null);
    keyFigures = status;
    renderJumpBar();
  }

  function updateForm(): void {
    const definition = currentModel();
    options.hidden = !definition;
    renal.hidden = !definition || definition.renal_metric === "none";
    urineFields.hidden = !usesUrine();
    manualRenal.element.hidden = !usesManual();
    // The calculation expects g/L with mg/dL serum values, and mmol/L otherwise.
    urineUnit.textContent = creatinineUnit.value === "mg/dL" ? "g/L" : "mmol/L";
    doseHint.textContent = definition ? `Steps of ${formatNumber(definition.dose_increment)} g` : "";
    freeFraction.element.hidden = !definition || definition.fu === null || definition.fu === 1;
    if (definition) optionsSummary.replaceChildren("Model and options", h("small", {}, modelName(definition)));
  }

  function refresh(): void {
    updateForm();
    renalText.textContent = "";
    const items = outstanding();
    if (rules().some((rule) => [percentile, additional].includes(rule.field) && problemOf(rule))) options.open = true;

    if (items.length) {
      const hasError = rules().some(problemOf);
      const isBlank = !drug.input.value && [dose, age, height, weight, creatinine].every((f) => !f.input.value);
      return setPending([
        h("h2", {}, isBlank ? "Will this dose reach the target?" : hasError ? "Check the inputs" : "Almost there"),
        h("p", {}, isBlank ? "Fill in the regimen and the patient: the results appear here as you type." : hasError ? "To correct or complete:" : "Still needed:"),
        !isBlank && h("ul", {}, ...items.map((item) => h("li", {}, item))),
        isBlank && h("button", { type: "button", class: "secondary", onClick: loadExample }, icon("flask"), "Try an example patient"),
      ], hasError ? "Check the inputs" : `${items.length} ${items.length === 1 ? "value" : "values"} still needed`);
    }

    const definition = currentModel()!;
    const biological = readBiological();
    const parameters = resolveParameters(definition, biological, usesManual() ? readNumber(manualRenal.input) : null);
    if (parameters.estimatedRenalValue !== null && !parameters.usedManualRenal) {
      renalText.textContent = `${definition.renal_formula}: ${formatNumber(parameters.estimatedRenalValue)} mL/min`;
    }
    if (!(parameters.clearance > 0 && Number.isFinite(parameters.clearance))) {
      return setPending([h("h2", {}, "No result for this patient"),
        h("p", {}, `${modelName(definition)} predicts no drug clearance at this renal function: the patient is outside the range of the model. Try another model.`)], "No result for this patient");
    }

    const mic = currentMic();
    const p = readNumber(percentile.input)! / 100;
    const assessment = assess(definition, parameters, {
      dose: readNumber(dose.input)!, useFreeFraction: freeFraction.input.checked, percentile: p,
      distribution: mic && mic.mic_distribution,
    });
    const extra = readNumber(additional.input);
    setPending([]);
    render({
      definition, parameters, biological, assessment, mic, percentile: p, species: mic && pathogen.input.value,
      // Entered as a total concentration, like the toxicity threshold.
      additional: extra === null ? null : extra * assessment.exposure.multiplier,
    });
  }

  // ---- Behaviour ----------------------------------------------------------
  function setDose(value: number): void {
    dose.input.value = String(Number(value.toPrecision(12)));
    dose.setError(null);
    refresh();
  }

  function updatePathogens(): void {
    const data = eucast[drug.input.value] ?? {};
    const count = (name: string) => data[name]!.mic_distribution.reduce((sum, row) => sum + row.distribution, 0);
    const names = Object.keys(data).sort();
    const frequent = names.toSorted((a, b) => count(b) - count(a)).slice(0, FREQUENT_SPECIES).sort();
    const rest = names.filter((name) => !frequent.includes(name));
    const toOptions = (list: string[]) => list.map((name) => [name, name] as const);
    setOptions(pathogen.input, [["", "None: use a standard MIC range"]],
      names.length ? [["Most documented", toOptions(frequent)], ["Other species", toOptions(rest)]] : []);
  }

  function onDrugChange(): void {
    const name = drug.input.value;
    setOptions(model.input, name ? modelsForDrug(name).map((m) =>
      [m.model, `${modelName(m)}${m.is_default ? " (default)" : ""}${m.is_not_available ? " – caution" : ""}`]) : []);
    if (name) model.input.value = defaultModel(name).model;
    updatePathogens();
    dose.input.value = ""; // A dose of one drug means nothing for another.
    dose.setError(null);
  }

  function loadExample(): void {
    drug.input.value = "Meropenem";
    onDrugChange();
    pathogen.input.value = "Pseudomonas aeruginosa";
    if (pathogen.input.selectedIndex < 0) pathogen.input.selectedIndex = 0;
    sexInputs[0]!.checked = true;
    weightUnit.value = "kg";
    creatinineUnit.value = "uM/L";
    for (const [target, value] of [[dose, 4], [age, 60], [height, 175], [weight, 75], [creatinine, 80]] as const) {
      target.input.value = String(value);
      target.setError(null);
    }
    refresh();
  }

  drug.input.addEventListener("input", onDrugChange); // Runs before the refresh of the form.
  const form = h("form", {
    class: "inputs", novalidate: true, "aria-label": "Regimen and patient",
    onSubmit: (event) => event.preventDefault(),
    onInput: refresh,
    // Errors appear when a field is left, not while it is being typed. Do not redraw here:
    // leaving a field by clicking a button would replace the button during the click.
    onChange: () => {
      for (const rule of rules()) rule.field.setError(problemOf(rule));
    },
    onReset: () => setTimeout(() => {
      for (const f of [dose, age, height, weight, creatinine, urineCreatinine, urineOutput, manualRenal, percentile, additional]) f.setError(null);
      onDrugChange();
      result = null;
      refresh();
    }),
  },
    h("section", { class: "panel" }, h("h2", {}, "Regimen"), drug.element, dose.element, pathogen.element),
    h("section", { class: "panel" },
      h("div", { class: "panel-title" }, h("h2", {}, "Patient"), h("button", { type: "reset", class: "link" }, "Clear all")),
      sexField,
      h("div", { class: "pair" }, age.element, height.element),
      weight.element, creatinine.element, renal),
    options);

  refresh();
  new IntersectionObserver(([entry]) => {
    showsResults = entry!.isIntersecting;
    renderJumpBar();
  }, { rootMargin: "0px 0px -75% 0px" }).observe(resultsPanel);
  // Text size and axis labels depend on the width of the window.
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => { if (resultsPanel.offsetParent) drawVisible(); }, 150);
  });
  loadEucast().then(
    (data) => { eucast = data; updatePathogens(); refresh(); },
    () => pathogen.setError("The EUCAST data could not be loaded. Reload the page to try again."),
  );

  return {
    element: h("div", { class: "explorer" }, form, resultsPanel, jumpBar),
    useModel(definition) {
      if (drug.input.value !== definition.drug) {
        drug.input.value = definition.drug;
        onDrugChange();
      }
      model.input.value = definition.model;
      options.open = true;
      refresh();
    },
  };
}
