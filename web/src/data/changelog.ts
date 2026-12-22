/**
 * Versions, newest first. The version shown in the header is the newest one with a date:
 * to release, give the first entry its number and its date (YYYY-MM-DD).
 */
export type ChangeKind = "models" | "new" | "improved" | "fixed";

export interface Release {
  /** null until it has a number */
  version: string | null;
  /** YYYY-MM-DD or YYYY-MM, or null until it is released */
  date: string | null;
  title: string;
  summary: string;
  changes: Partial<Record<ChangeKind, string[]>>;
}

export const releases: Release[] = [
  {
    version: "1.2.0",
    date: "2026-12-22",
    title: "Redesigned interface",
    summary: "The models are the same as in version 1.1.0.2.",
    changes: {
      new: [
        "Key figures: median concentration, MIC covered, CFR and toxicity risk.",
        "Tables to compare neighbouring doses and to read the probability for each MIC.",
        "Copy of a text summary, without age, sex, weight or height.",
        "Search in the model library, with each published formula next to the one used in the calculations.",
        "A detailed user guide, with a worked example, the formulas and the limits of the app.",
      ],
      improved: [
        "Caution messages are shown to every user.",
        "Urine values are optional for models built with UV/P clearance: without them, Cockcroft-Gault is used.",
        "Patient fields start empty, and results are hidden until all values are valid.",
        "A layout for phones, tablets and large screens, without scrolling.",
      ],
    },
  },
  {
    version: "1.1.0.2",
    date: "2026-06-26",
    title: "Median concentration on the charts",
    summary: "A small update of the charts.",
    changes: {
      improved: ["The curve of the median patient is shown by default."],
      fixed: ["The size of the charts follows the height of the screen."],
    },
  },
  {
    version: "1.1.0.1",
    date: "2026-06-18",
    title: "Values aligned with the publications",
    summary: "Free fractions and variability were checked against the articles.",
    changes: {
      models: [
        "Free fraction updated for cefiderocol, ceftazidime (Buning 2021 and Launay 2024), ceftolozane and piperacillin-tazobactam.",
        "Variability of clearance updated for Zhang 2021, Klastrup 2020 and Udy 2015.",
      ],
      improved: ["A message states which percentile is plotted."],
      fixed: ["The default percentile is the 5th instead of the 95th, so that 95% of patients are above the curve."],
    },
  },
  {
    version: "1.1.0",
    date: "2026-06-17",
    title: "Free concentrations and more meropenem models",
    summary: "More meropenem models, and results as free concentrations.",
    changes: {
      models: [
        "Meropenem: Kees 2016 added. Ehrmann 2019, Gijsen 2021, Huang 2025, Lan 2022 and Minichmayr 2018 now use their clearance formula.",
        "Cefepime: Barreto 2023 uses the renal function of the patient and becomes the default model.",
        "Ceftazidime: toxicity threshold added.",
      ],
      new: [
        "Free (unbound) concentrations in the calculations and charts.",
        "Choice of the percentile to plot.",
        "Caution message for models with a known restriction.",
      ],
    },
  },
  {
    version: "1.0.0",
    date: "2026-06",
    title: "Initial release",
    summary: "First public version, for six antibiotics given to critically ill patients.",
    changes: {
      new: [
        "Target attainment (Css/MIC) for a dose and its neighbouring doses, with interactive charts.",
        "MIC distributions from EUCAST.",
        "Cumulative fraction of response (CFR) when a pathogen is selected.",
        "Documentation of each model in the app.",
      ],
    },
  },
];

export const currentVersion: string = releases.find((release) => release.date && release.version)!.version!;
