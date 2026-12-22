export interface ModelDocumentation {
  drug: string;
  model: string;
  Title: string;
  Authors: string;
  Year: string;
  Journal: string;
  DOI: string;
  URL: string;
  Abstract_Introduction: string;
  Abstract_Methods: string;
  Abstract_Results: string;
  Abstract_Conclusions: string;
  Clearance_Formula: string;
  Model_Description: string;
  Population_Studied: string;
}

const files = import.meta.glob<ModelDocumentation>("../data/documentation/*.json", { eager: true, import: "default" });
const byKey = new Map(Object.values(files).map((doc) => [`${doc.drug}::${doc.model}`, doc]));

/** Separate items of a population: "Adults; Surgical ICU" or "Adults, trauma" when there is no semicolon. */
export function populationItems(text: string): string[] {
  return text.split(text.includes(";") ? /[;\n]/ : /[,\n]/)
    .map((item) => item.trim().replace(/^and /, "").replace(/\.$/, ""))
    .filter(Boolean)
    .map((item) => item[0]!.toUpperCase() + item.slice(1));
}

export const documentationFor = (drug: string, model: string): ModelDocumentation | undefined =>
  byKey.get(`${drug}::${model}`);
