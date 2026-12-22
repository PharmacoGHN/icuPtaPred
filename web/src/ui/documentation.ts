import changelog from "../data/changelog.html?raw";
import { externalLink, h, icon } from "./dom.ts";
import { pager } from "./pager.ts";

const step = (title: string, copy: string) => h("li", {}, h("h3", {}, title), h("p", {}, copy));

function author(name: string, orcid?: string): HTMLElement {
  const link = orcid && externalLink(`https://orcid.org/${orcid}`, icon("orcid"));
  if (link) link.setAttribute("aria-label", `ORCID profile of ${name}`);
  return h("span", { class: "author" }, h("strong", {}, name), link);
}

const page = (title: string, ...content: HTMLElement[]) =>
  h("article", { class: "panel prose" }, h("h2", {}, title), pager(...content).element);

export const overviewPage = (contact: HTMLElement) => page("Overview",
  h("div", { class: "disclaimer" },
    h("p", {}, "This application is intended for dosing support and discussion. It helps frame expected exposure, but it does not replace bedside judgement, local microbiology, stewardship review, or therapeutic drug monitoring."),
    h("p", {}, "Use the model library when you want to confirm whether the population, renal descriptor, and clinical setting behind a result are appropriate for the patient in front of you."),
    h("p", {}, "This tool is only intended to help structure thinking around a dose that has already been selected for discussion. It must not be used to choose or prescribe dosing, and the maintainers decline responsibility for clinical decisions made from this tool alone.")),
  h("h3", {}, "What it does"),
  h("ul", {},
    h("li", {}, "Simulates expected steady-state exposure for continuous-infusion beta-lactams."),
    h("li", {}, "Shows how candidate dose steps compare with MIC-based pharmacodynamic targets."),
    h("li", {}, "Adds the cumulative fraction of response (CFR) when a pathogen with EUCAST data is selected.")),
  h("h3", {}, "Your data"),
  h("p", {}, "Everything is computed in your browser. Patient data are not sent or stored anywhere."),
  h("h3", {}, "Authors"),
  h("p", {},
    author("Lisa Leyenberger"), ", ",
    author("Romain Garreau", "0000-0002-6605-4808"), ", ",
    author("Arnaud Friggeri", "0000-0003-4687-2173"), ", ",
    author("Sylvain Goutelle", "0000-0002-1853-2932")),
  h("h3", {}, "Contact"),
  contact,
  h("p", {}, "License: AGPL-3"));

export const howToUsePage = () => page("How to use",
  h("ol", {},
    step("Describe the regimen", "Select the antibiotic and the daily dose. Add a pathogen to use its EUCAST MIC distribution instead of a standard MIC range."),
    step("Describe the patient", "Enter sex, age, height, weight and serum creatinine. Urine values are only asked for when the model needs a measured clearance. You can also enter the renal function yourself."),
    step("Read the results", "They update as you type. Click another dose in the comparison table to select it."),
    step("Check the model", "Open it from the results to see its study population and clearance formula, or choose another one in “Model and options”.")),
  h("h3", {}, "How to read the results"),
  h("dl", { class: "definitions" },
    h("dt", {}, "Css"), h("dd", {}, "Steady-state concentration under continuous infusion."),
    h("dt", {}, "MIC covered"), h("dd", {}, "Highest standard MIC for which the concentration reaches the target in the given proportion of patients."),
    h("dt", {}, "CFR"), h("dd", {}, "Proportion of patients expected to have Css above the MIC, averaged over the MIC distribution of the pathogen."),
    h("dt", {}, "Toxicity risk"), h("dd", {}, "Proportion of patients expected to have Css above the toxicity threshold of the model."),
    h("dt", {}, "Exposure by MIC"), h("dd", {}, "Css/MIC for each MIC. The shaded area covers 95% of patients, and the dashed lines mark one and four times the MIC."),
    h("dt", {}, "Neighbouring doses"), h("dd", {}, "The same curve for the doses one and two steps away.")));

export function changelogPage(): HTMLElement {
  const history = h("div", { class: "prose" });
  history.innerHTML = changelog; // Our own file, bundled at build time.
  return page("Changelog", history);
}
