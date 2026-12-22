import changelog from "../data/changelog.html?raw";
import { externalLink, h, icon, tabs } from "./dom.ts";

const step = (number: string, title: string, copy: string) =>
  h("div", { class: "icu-doc-step" },
    h("span", { class: "icu-doc-step__index" }, number),
    h("div", {}, h("h4", { class: "icu-doc-step__title" }, title), h("p", { class: "icu-doc-step__copy" }, copy)));

const point = (title: string, ...lines: string[]) =>
  h("div", { class: "icu-doc-point" }, title && h("h4", {}, title), ...lines.map((line) => h("p", {}, line)));

function author(name: string, orcid?: string): HTMLElement {
  const link = orcid && externalLink(`https://orcid.org/${orcid}`, icon("orcid"));
  if (link) link.setAttribute("aria-label", `ORCID profile of ${name}`);
  return h("span", { class: "author" }, h("strong", {}, name), link);
}

const section = (title: string, ...children: HTMLElement[]) =>
  [h("h5", { class: "general-info-section__heading" }, title), h("hr"), ...children];

const softwareInformation = () =>
  h("div", { class: "general-info-section" },
    h("h4", { class: "general-info-section__title" }, "Software Information"),
    h("hr"),
    ...section("Authors:", h("p", { class: "general-info-section__authors" },
      author("Lisa Leyenberger"), ", ",
      author("Romain Garreau", "0000-0002-6605-4808"), ", ",
      author("Arnaud Friggeri", "0000-0003-4687-2173"), ", ",
      author("Sylvain Goutelle", "0000-0002-1853-2932"))),
    ...section("Publications:", h("p", { class: "general-info-section__copy" }, "Future publication title placeholder")),
    ...section("General information:", h("div", { class: "general-info-section__meta" },
      h("div", {}, h("strong", {}, "Version: "), "1.0.0"),
      h("div", {}, h("strong", {}, "Date: "), "2025-06-28"),
      h("div", {}, h("strong", {}, "License: "), "AGPL-3"))));

const overview = () => h("div", {},
  h("div", { class: "icu-doc-note" },
    h("p", {}, "This application is intended for dosing support and discussion. It helps frame expected exposure, but it does not replace bedside judgement, local microbiology, stewardship review, or therapeutic drug monitoring."),
    h("p", {}, "Use the model library when you want to confirm whether the population, renal descriptor, and clinical setting behind a result are appropriate for the patient in front of you."),
    h("p", {}, "This tool is only intended to help structure thinking around a dose that has already been selected for discussion. It must not be used to choose or prescribe dosing, and the maintainers decline responsibility for clinical decisions made from this tool alone.")),
  point("Features",
    "Simulates expected steady-state exposure for continuous-infusion beta-lactams.",
    "Shows how candidate dose steps compare with MIC-based pharmacodynamic targets.",
    "Adds CFR when a bacterium is selected and EUCAST distribution data are available."),
  softwareInformation());

const workflow = () => h("div", { class: "icu-doc-step-list" },
  step("1", "Choose the clinical scenario", "Select the drug, enter the regimen, and decide whether you want a probabilistic view or an organism-specific assessment."),
  step("2", "Enter the patient profile", "Fill in the patient anthropometric and renal data that the selected population PK model needs."),
  point("",
    "Drug, daily dose, and optional organism selection.",
    "Age, height, weight, sex, and serum creatinine.",
    "Urinary creatinine and urine output when a model depends on measured renal function."),
  step("3", "Compute PTA", "Generate the exposure curves, probability interval, and CFR view when organism data are available."),
  step("4", "Review the model context", "Open the model library to confirm the study population and clearance formula behind the displayed output."),
  point("Dose-response", "Shows the expected Css/MIC line for the chosen dose and the nearby dose steps, so you can see how exposure moves when the regimen is increased or reduced."),
  point("Probability interval", "Highlights the spread caused by population variability and helps you judge how robust the exposure target is around the selected dose."),
  point("CFR", "Summarizes how well a regimen is expected to cover the selected organism distribution instead of a single MIC value."));

export function documentationPage(): HTMLElement {
  const history = h("div");
  history.innerHTML = changelog; // Our own file, bundled at build time.
  return h("div", {},
    h("div", { class: "icu-doc-banner" },
      h("div", {},
        h("span", { class: "icu-doc-banner__eyebrow" }, "Documentation"),
        h("h2", { class: "icu-doc-banner__title" }, "What ICU PTA Predictor is designed to support"),
        h("p", { class: "icu-doc-banner__copy" }, "ICU PTA Predictor helps clinicians explore whether a continuous-infusion beta-lactam regimen is likely to reach pharmacodynamic targets in critically ill patients.")),
      h("div", { class: "icu-doc-feature-list" },
        ...["Patient covariates", "Population PK models", "EUCAST MIC data"].map((text) => h("span", { class: "icu-doc-feature" }, text)))),
    tabs("Documentation", [
      { label: "Overview", content: overview() },
      { label: "Workflow", content: workflow() },
      { label: "Changelog", content: history },
    ], "tab-group--vertical"));
}
