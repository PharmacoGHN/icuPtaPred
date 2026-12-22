import { currentVersion, releases, type ChangeKind, type Release } from "../data/changelog.ts";
import { assess } from "../logic/assessment.ts";
import { deriveBiological } from "../logic/biological.ts";
import { resolveParameters } from "../logic/model.ts";
import { defaultModel, DRUGS, registry } from "../logic/registry.ts";
import { cssPercentile, probabilityAbove } from "../logic/simulation.ts";
import { EXAMPLE_PATIENT } from "../logic/validate.ts";
import { externalLink, h, icon, tabs, type Child } from "./dom.ts";
import { formatNumber, formatPercent, formatShort, modelName } from "./format.ts";
import { formula } from "./library.ts";
import { lineIcon, type LineIcon } from "./line-icons.ts";
import { pager } from "./pager.ts";

// ---- Building blocks -------------------------------------------------------
const linkButton = (href: string, label: string, isPrimary = false) =>
  h("a", { class: isPrimary ? "primary" : "secondary", href }, label, isPrimary && lineIcon("arrow"));

const docPage = (title: string, subtitle: string, actions: HTMLElement[], content: HTMLElement) =>
  h("article", { class: "doc" },
    h("header", { class: "doc-header" },
      h("div", {}, h("h1", {}, title), h("p", {}, subtitle)),
      h("div", { class: "actions" }, ...actions)),
    content);

const card = (symbol: LineIcon, title: string, ...content: Child[]) =>
  h("section", { class: "panel doc-card" }, h("h2", { class: "with-icon" }, lineIcon(symbol), title), ...content);

const tile = (symbol: LineIcon, title: string, ...content: Child[]) =>
  h("div", { class: "tile" }, lineIcon(symbol), h("div", {}, h("h3", {}, title), ...content));

const p = (...content: Child[]) => h("p", {}, ...content);
const b = (text: string) => h("strong", {}, text);
const list = (...items: Child[][]) => h("ul", {}, ...items.map((item) => h("li", {}, ...item)));
const tiles = (columns: 2 | 3, ...items: HTMLElement[]) => h("div", { class: `tiles tiles--${columns}` }, ...items);

// ---- Overview --------------------------------------------------------------
function author(name: string, orcid?: string): HTMLElement {
  const link = orcid && externalLink(`https://orcid.org/${orcid}`, icon("orcid"));
  if (link) link.setAttribute("aria-label", `ORCID profile of ${name}`);
  return h("li", { class: "author" }, name, link);
}

export const overviewPage = (contact: HTMLElement) => docPage(
  "Overview", "Expected exposure to continuous-infusion beta-lactams in critically ill patients.",
  [linkButton("#/", "Open dose explorer", true), linkButton("#/models", "Browse model library")],
  pager(
    h("section", { class: "panel doc-card notice" },
      h("h2", { class: "with-icon" }, lineIcon("shieldAlert"), "Clinical scope and important notice"),
      list(
        [b("Dosing support and discussion only"), " – It helps frame the expected exposure. It does not replace bedside judgement, local microbiology, stewardship review or therapeutic drug monitoring (TDM)."],
        [b("Confirm that the population is suitable"), " – Use the model library to check that the population, the renal function formula and the clinical setting behind a result suit your patient."],
        [b("Not a prescribing tool"), " – It helps structure thinking around a dose that has already been selected for discussion. It must not be used to choose or prescribe a dose. The maintainers decline responsibility for clinical decisions made from this tool alone."])),
    card("sliders", "What it does",
      p("Critically ill patients given the same dose can have very different concentrations, mainly because their clearance differs. From a dose and a few patient characteristics, the app estimates the range of concentrations to expect and compares it with the MIC."),
      tiles(3,
        tile("spread", "Steady-state exposure", p("Estimates the concentration reached under continuous infusion, for a typical patient and for 95% of patients.")),
        tile("target", "Comparison with the MIC", p("Shows for which MICs the concentration stays above 1 or 4 times the MIC, at this dose and at neighbouring doses.")),
        tile("microbe", "Pathogen and toxicity", p("Adds the cumulative fraction of response (CFR) from EUCAST data, and the risk of exceeding a toxicity threshold."))),
      h("div", { class: "included" },
        p(b(`${DRUGS.length} antibiotics, ${registry.length} published models:`)),
        h("ul", { class: "chips" }, ...DRUGS.map((drug) => h("li", {}, h("a", { href: `#/models/${encodeURIComponent(drug)}` }, drug)))))),
    h("div", { class: "doc-columns" },
      card("shieldCheck", "Your data",
        h("h3", {}, "Everything is computed in your browser"),
        p("The patient data you enter are not sent to a server and not saved. They disappear when you close or reload the page."),
        p("“Copy summary” puts the results on your clipboard, without age, sex, weight or height.")),
      card("users", "Authors",
        h("ul", { class: "chips" },
          author("Lisa Leyenberger"),
          author("Romain Garreau", "0000-0002-6605-4808"),
          author("Arnaud Friggeri", "0000-0003-4687-2173"),
          author("Sylvain Goutelle", "0000-0002-1853-2932")),
        h("div", { class: "doc-contact" }, contact, h("span", { class: "tag" }, "License: AGPL-3")))),
  ).element);

// ---- How to use ------------------------------------------------------------
function quickStart(): HTMLElement[] {
  const step = (number: number, title: string, ...content: Child[]) =>
    h("li", {}, h("span", { class: "step-number", "aria-hidden": "true" }, String(number)), h("h3", {}, title), ...content);
  return [
    card("route", "Four steps",
      h("ol", { class: "steps" },
        step(1, "Describe the regimen", p("Select the antibiotic and the total dose over 24 hours. Add a pathogen if you know or suspect one.")),
        step(2, "Describe the patient", p("Enter sex, age, height, weight and serum creatinine. Check the units.")),
        step(3, "Read the results", p("They update as you type. Select another dose in “Compare doses” to switch to it.")),
        step(4, "Check the model", p("Open the model from the results, and make sure that its population resembles your patient.")))),
    card("info", "Good to know when filling in the form",
      tiles(2,
        tile("pills", "Daily dose", p("The total dose given by continuous infusion over 24 hours, in grams. For combinations, enter the dose of the beta-lactam alone (piperacillin or ceftolozane, without tazobactam).")),
        tile("microbe", "Pathogen (optional)", p("With a pathogen, the app uses its EUCAST MIC distribution and calculates the CFR. Without one, it uses a standard range of MICs.")),
        tile("kidneys", "Renal function", p("It is calculated with the formula the model was built with. For a model built with a measured urinary clearance (UV/P), you can enter the urine values U and V; without them, Cockcroft-Gault is used. You can also enter your own value.")),
        tile("sliders", "Model and options", p("Choose another published model, switch between free and total concentrations, change the percentile, or add a concentration of your own to the chart.")),
        tile("warning", "Missing or invalid value", p("The results are blurred until every value is valid, so that you never read a result that does not match the form.")),
        tile("info", "Try an example", p("With an empty form, “Try an example patient” fills in a complete case to explore the app.")))),
  ];
}

const readingResults = (): HTMLElement[] => [
  card("target", "Key figures",
    tiles(2,
      tile("spread", "Median Css", p("Css is the steady-state concentration: the stable level reached under continuous infusion. Half of similar patients are expected to be above the median, and 95% are within the range shown below it.")),
      tile("target", "MIC covered", p("The highest standard MIC that the concentration reaches in 95% of patients. “≤ 8 mg/L” means that at least 95% of patients are expected to have a Css of 8 mg/L or more. The second value is for the stricter target of 4 × MIC. To use another proportion than 95%, change the percentile in “Model and options”.")),
      tile("microbe", "Response (CFR)", p("The probability that Css exceeds the MIC when the exact MIC is unknown: an average over the MICs of the species. It is green from 90%.")),
      tile("warning", "Toxicity risk", p("The proportion of patients expected to exceed the toxicity threshold of the model. It is red from 10%. A dash means that the model has no threshold.")))),
  card("spread", "Charts and tables",
    tiles(2,
      tile("trend", "Exposure by MIC", p("Css divided by the MIC, for each MIC. The solid line is the median patient, the shaded area covers 95% of patients, and the dashed green line is the 5th percentile. Where that line is above “Css = MIC”, at least 95% of patients reach the target.")),
      tile("trend", "Neighbouring doses", p("The 5th percentile line for the selected dose and for the doses one and two steps away, to see what a change of dose would bring.")),
      tile("trend", "CFR by dose", p("The CFR and the toxicity risk for every dose up to the highest one of the model. It shows where a higher dose adds more risk than benefit.")),
      tile("table", "Probability table", p("The proportion of patients above the MIC and above 4 × MIC. Use it when you know the MIC of the strain.")),
      tile("table", "Compare doses", p("The key figures side by side for up to five doses. Select a dose to make it the current one.")),
      tile("info", "ECOFF and toxicity point", p("The vertical line is the ECOFF: the highest MIC of strains without acquired resistance. It is not a clinical breakpoint. The red point is the toxicity threshold, drawn at MIC = 1, where Css/MIC equals Css.")))),
];

/** The figures come from the same calculation as the dose explorer, so they follow any correction of the model. */
function workedExample(): HTMLElement[] {
  const definition = defaultModel("Meropenem");
  const patient = EXAMPLE_PATIENT;
  const dose = 4;
  const parameters = resolveParameters(definition, deriveBiological(patient));
  const { exposure, selected, coveredMic, isFree, toxicityThreshold } =
    assess(definition, parameters, { dose, useFreeFraction: true, percentile: 0.05, distribution: null });
  const free = isFree ? "free " : "";
  const above = (concentration: number) => formatPercent(probabilityAbove(dose * 1000, exposure, concentration));
  const total = (dose * 1000) / 24 / exposure.clearance;
  const line = (title: string, value: string, ...explanation: Child[]) =>
    h("li", {}, h("h3", {}, title), h("p", { class: "example-value" }, value), p(...explanation));
  return [
    card("users", "The patient",
      p(`A ${patient.age}-year-old ${patient.sex === "Male" ? "man" : "woman"}, ${formatNumber(patient.weight)} kg, ${patient.height} cm, serum creatinine ${formatNumber(patient.creatinine)} µmol/L, receives meropenem ${dose} g/day by continuous infusion. The model is ${modelName(definition)}.`),
      h("ol", { class: "example" },
        ...(parameters.renalValue === null ? [] : [line("Renal function", `${formatNumber(parameters.renalValue)} mL/min`, `Calculated with ${definition.renal_formula}, the formula used by this model.`)]),
        line("Drug clearance", `${formatShort(exposure.clearance)} L/h`, "What the model predicts for a typical patient with this renal function."),
        line(`Median ${free}Css`, `${formatShort(selected.median)} mg/L`,
          `${dose * 1000} mg ÷ 24 h ÷ ${formatShort(exposure.clearance)} L/h = ${formatShort(total)} mg/L${isFree ? `, of which ${formatNumber(exposure.multiplier * 100)}% is free` : ""}.`),
        line("Range for 95% of patients", `${formatShort(selected.low)} to ${formatShort(selected.high)} mg/L`, "Similar patients do not all have the same clearance."),
        line("5th percentile", `${formatShort(cssPercentile(dose * 1000, exposure, 0.05))} mg/L`,
          coveredMic.one === null ? "Below every standard MIC." : `95% of patients are above it. The highest standard MIC at or below it is ${formatNumber(coveredMic.one)} mg/L: this is the “MIC covered”.`),
        ...(toxicityThreshold === null ? [] : [line("Toxicity risk", above(toxicityThreshold), `Proportion of patients expected above ${formatShort(toxicityThreshold)} mg/L.`)]))),
    card("info", "What it tells you",
      list(
        [b("If the MIC is 2 mg/L: "), `${above(2)} of patients are expected above the MIC, and ${above(8)} above 4 × MIC.`],
        [b("If the MIC is 16 mg/L: "), `${above(16)} are expected above the MIC. The same dose can be ample for one strain and uncertain for another.`],
        [b("For the patient in front of you: "), "these are probabilities for similar patients, not a prediction of one concentration. Only a measured concentration tells you where this patient is."]),
      p("To follow along, clear the dose explorer and select “Try an example patient”. It also adds a pathogen, for the CFR.")),
  ];
}

const calculations = (): HTMLElement[] => [
  card("route", "From the dose to the probability",
    tiles(2,
      tile("kidneys", "1. Renal function", p("Estimated from the patient with the formula of the model: Cockcroft-Gault, CKD-EPI 2009, EKFC, or a measured urinary clearance (UV/P), replaced by Cockcroft-Gault when the urine values are not entered.")),
      tile("route", "2. Drug clearance", p("The published equation of the model gives the clearance (CL) of a typical patient. Each model page shows the equation next to the one used here.")),
      tile("spread", "3. Concentration", formula("$$ C_{ss} = \\frac{dose / 24}{CL} \\times f_u $$"), p("The free fraction ", h("i", {}, "f"), h("sub", {}, "u"), " is 1 when total concentrations are shown.")),
      tile("users", "4. Variability", formula("$$ C_{ss,p} = C_{ss} \\times e^{\\,\\omega z_p} $$"), p("Clearance varies between patients with a log-normal distribution. ω is the variability of the model, and z the value of the normal distribution for percentile p.")),
      tile("target", "5. Probability of target", formula("$$ P(C_{ss} > c) = \\Phi\\left( \\frac{\\ln(C_{ss} / c)}{\\omega} \\right) $$"), p("c is the MIC, 4 × MIC or the toxicity threshold. Φ is the normal cumulative distribution.")),
      tile("microbe", "6. CFR", formula("$$ CFR = \\sum_i P(C_{ss} > MIC_i) \\times f_i $$"), p("f is the share of strains with each MIC. For example, if half of the strains have a probability of 100% and the other half 40%, the CFR is 70%.")))),
  card("info", "Details that matter",
    list(
      [b("Exact results. "), "The probabilities are calculated with formulas, not with random draws. The same inputs always give the same results."],
      [b("Free and total. "), "The free fraction is a fixed value for each model. The toxicity threshold is a total concentration, so it is multiplied by the same fraction when free concentrations are shown."],
      [b("Body weight. "), "Depending on the model, Cockcroft-Gault uses total (TBW), ideal (IBW), adjusted (AJBW) or lean (LBW) body weight. “Model and options” shows the values for the patient."],
      [b("Units of renal function. "), "CKD-EPI and EKFC are normalised to a body surface of 1.73 m², and are used as such. If you enter your own value for one of these models, use a normalised one."])),
];

function limits(): HTMLElement[] {
  const question = (title: string, ...answer: Child[]) => h("div", { class: "question" }, h("h3", {}, title), p(...answer));
  return [
    card("shieldAlert", "What the app does not take into account",
      list(
        [b("The time to reach steady state. "), "The results apply once the concentration is stable. The first hours of treatment and the loading dose are not modelled."],
        [b("Other ways of giving the drug. "), "Intermittent and extended infusions are not covered."],
        [b("Unstable renal function. "), "Creatinine lags behind rapid changes, so the estimated clearance can be wrong in acute kidney injury or recovery."],
        [b("Dialysis, haemofiltration and ECMO. "), "No setting accounts for them."],
        [b("The site of infection. "), "Concentrations are those in plasma. They can be much lower in the lung, brain or bone."],
        [b("The beta-lactamase inhibitor. "), "Only the beta-lactam is modelled."],
        [b("The uncertainty of the model itself. "), "The ranges show differences between patients, not how precisely the study estimated its parameters."])),
    card("info", "Frequent questions",
      question("Which model should I choose?", "Start with the default, then compare its population with your patient in the model library. If two suitable models disagree, the uncertainty is larger than either one shows."),
      question("Why do two models give different results?", "They come from different studies, with different patients, renal formulas and variability."),
      question("The measured concentration does not match. What does it mean?", "One patient can be far from the median. Check the time of sampling, the infusion, the renal function and whether the assay reports free or total drug. The measured value takes precedence."),
      question("Is EUCAST data the same as local resistance?", "No. The distributions gather strains from many sources and periods, and do not give resistance rates. Use the MIC of the strain or your local data when you have them."),
      question("Why is there a caution message?", "The model has a known restriction, or the dose is above the highest one set for it. Read the message before using the result."),
      question("Why is a result shown as “–”?", "The information is missing: no pathogen for the CFR, or no toxicity threshold in the model.")),
    card("table", "Abbreviations",
      h("dl", { class: "abbreviations" }, ...([
        ["AJBW, IBW, LBW, TBW", "Adjusted, ideal, lean and total body weight"], ["BSA", "Body surface area"], ["CFR", "Cumulative fraction of response"],
        ["CL", "Drug clearance (L/h)"], ["Css", "Steady-state concentration"], ["CV", "Coefficient of variation"],
        ["ECOFF", "Epidemiological cut-off value"], ["fu", "Free (unbound) fraction"], ["MIC", "Minimum inhibitory concentration"],
        ["PTA", "Probability of target attainment"], ["TDM", "Therapeutic drug monitoring"], ["UV/P", "Creatinine clearance measured from urine"],
      ] as const).map(([term, meaning]) => h("div", {}, h("dt", {}, term), h("dd", {}, meaning))))),
  ];
}

export const howToUsePage = () => docPage(
  "How to use", "What to enter, how to read the results, and what they can and cannot tell you.",
  [linkButton("#/", "Try it in the dose explorer", true)],
  tabs("Topics", ([
    ["Quick start", quickStart()], ["Reading the results", readingResults()], ["Worked example", workedExample()],
    ["Calculations", calculations()], ["Limits and questions", limits()],
  ] as const).map(([label, content]) => ({ label, content: pager(...content).element }))).element);

// ---- Changelog -------------------------------------------------------------
const CHANGE_KINDS: Record<ChangeKind, [LineIcon, string]> = {
  models: ["route", "Model changes"], new: ["plus", "New"], improved: ["trend", "Improved"], fixed: ["check", "Fixed"],
};

/** "2026-06-26" -> "26 June 2026", "2026-06" -> "June 2026" */
function formatDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day ?? 1))
    .toLocaleDateString("en-GB", { year: "numeric", month: "long", ...(day && { day: "numeric" }), timeZone: "UTC" });
}

const releaseCard = ({ version, date, title, summary, changes }: Release) =>
  h("section", { class: "panel doc-card release" },
    h("div", { class: "release-id" },
      h("p", { class: "release-version" }, version ?? "Next version"),
      h("p", { class: "note" }, date ? h("time", { datetime: date }, formatDate(date)) : "Not released yet"),
      version === currentVersion && h("span", { class: "tag tag--drug" }, "Current version")),
    h("div", { class: "release-body" },
      h("h2", {}, title), p(summary),
      ...(Object.keys(CHANGE_KINDS) as ChangeKind[]).filter((kind) => changes[kind]).map((kind) =>
        h("div", { class: `change change--${kind}` },
          h("h3", {}, lineIcon(CHANGE_KINDS[kind][0]), CHANGE_KINDS[kind][1], kind === "models" && h("small", {}, "These change the results")),
          list(...changes[kind]!.map((text) => [text]))))));

export const changelogPage = () => docPage(
  "Changelog", "What changed in each version, and which changes affect the results.",
  [linkButton("#/models", "Browse model library")],
  pager(...releases.map(releaseCard)).element);
