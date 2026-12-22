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

export const documentationFor = (drug: string, model: string): ModelDocumentation | undefined =>
  byKey.get(`${drug}::${model}`);
