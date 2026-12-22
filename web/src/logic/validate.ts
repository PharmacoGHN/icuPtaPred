import { deriveBiological, isRenalMetric, type Patient } from "./biological.ts";
import { resolveParameters, type ModelDefinition } from "./model.ts";

/** Labels stored in the registry as `renal_formula`. */
export const RENAL_FORMULAS: Record<string, string> = {
  none: "No renal formula",
  cg_tbw: "Cockcroft-Gault (TBW)",
  cg_ajbw: "Cockcroft-Gault (AJBW)",
  cg_ibw: "Cockcroft-Gault (IBW)",
  cg_lbw: "Cockcroft-Gault (LBW)",
  mdrd: "MDRD",
  ckd_2009: "CKD-EPI 2009",
  ckd_2021: "CKD-EPI 2021",
  schwartz: "Schwartz",
  uvp: "UV/P clearance",
  ekfc: "EKFC",
};

/** Used to check that a model gives usable values, and for the editor preview. */
export const EXAMPLE_PATIENT: Patient = {
  sex: "Male", age: 60, weight: 75, weightUnit: "kg", height: 175, creatinine: 80, creatinineUnit: "uM/L",
  urineCreatinine: 6, urineOutput: 1500,
};

/** Clearance (L/h) of the example patient for a given renal function. Throws on an invalid expression. */
export const exampleClearance = (definition: ModelDefinition, renalFunction: number | null): number =>
  resolveParameters(definition, deriveBiological(EXAMPLE_PATIENT), renalFunction).clearance;

/** Problems that make a model definition unusable, by field. */
export function validateDefinition(definition: ModelDefinition): Partial<Record<keyof ModelDefinition, string>> {
  const errors: Partial<Record<keyof ModelDefinition, string>> = {};
  const positive = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0;

  if (!definition.drug?.trim()) errors.drug = "Enter the drug";
  if (!definition.model?.trim()) errors.model = "Enter the model name";
  if (!positive(definition.dose_increment)) errors.dose_increment = "Must be greater than 0";
  if (!positive(definition.max_dose)) errors.max_dose = "Must be greater than 0";
  if (definition.toxicity_threshold !== null && !positive(definition.toxicity_threshold)) {
    errors.toxicity_threshold = "Must be empty or greater than 0";
  }
  if (definition.fu !== null && !(positive(definition.fu) && definition.fu <= 1)) {
    errors.fu = "Must be empty, or above 0 and at most 1";
  }
  if (definition.renal_metric !== "none" && !isRenalMetric(definition.renal_metric)) {
    errors.renal_metric = "Unknown renal function formula";
  }
  if (Object.keys(errors).length) return errors;

  const biological = deriveBiological(EXAMPLE_PATIENT);
  const evaluate = (field: "clearance_expr" | "eta_cl_expr", valid: (value: number) => boolean, message: string) => {
    // Evaluate one expression at a time, so that each error lands on its own field.
    const probe = { ...definition, clearance_expr: "1", eta_cl_expr: "0", [field]: definition[field] };
    try {
      const parameters = resolveParameters(probe, biological);
      const value = field === "clearance_expr" ? parameters.clearance : parameters.etaClearance;
      if (!Number.isFinite(value) || !valid(value)) errors[field] = message;
    } catch (error) {
      errors[field] = (error as Error).message;
    }
  };
  evaluate("clearance_expr", (value) => value > 0, "Gives no positive clearance for a typical patient");
  evaluate("eta_cl_expr", (value) => value >= 0, "Must be a positive number");
  return errors;
}

export interface Variability {
  value: number;
  unit: "cv" | "sd";
}

/** "get_sd_from_cv(0.271)" is a 27.1% CV; "0.24" is a standard deviation of log clearance. */
export function parseVariability(expression: string): Variability | null {
  const cv = /^get_sd_from_cv\(\s*([\d.]+)\s*\)$/.exec(expression.trim());
  const value = Number(cv ? cv[1] : expression);
  if (!expression.trim() || !Number.isFinite(value)) return null;
  return cv ? { value: Number((value * 100).toPrecision(12)), unit: "cv" } : { value, unit: "sd" };
}

export const formatVariability = ({ value, unit }: Variability): string =>
  unit === "cv" ? `get_sd_from_cv(${Number((value / 100).toPrecision(12))})` : String(value);
