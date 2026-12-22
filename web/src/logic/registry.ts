import registryJson from "../data/model-registry.json" with { type: "json" };
import { isRenalMetric, type Biological } from "./biological.ts";
import { evaluateExpression } from "./expression.ts";

export interface ModelDefinition {
  drug: string;
  model: string;
  is_default: boolean;
  is_not_available: boolean;
  availability_message: string | null;
  /** g */
  dose_increment: number;
  /** g/day */
  max_dose: number;
  /** mg/L, total concentration */
  toxicity_threshold: number | null;
  /** Free fraction, 0 to 1 */
  fu: number | null;
  renal_metric: string;
  renal_formula: string;
  clearance_expr: string;
  eta_cl_expr: string;
}

export interface ModelParameters {
  /** Typical clearance, L/h */
  clearance: number;
  /** Between-patient standard deviation of log clearance */
  etaClearance: number;
  /** Estimate from the model's own formula, before any manual override */
  estimatedRenalValue: number | null;
  /** Value actually used by the model */
  renalValue: number | null;
  usedManualRenal: boolean;
}

export const registry: ModelDefinition[] = registryJson;

export const modelsForDrug = (drug: string): ModelDefinition[] => registry.filter((m) => m.drug === drug);

export function defaultModel(drug: string): ModelDefinition {
  const models = modelsForDrug(drug);
  const model = models.find((m) => m.is_default) ?? models[0];
  if (!model) throw new Error(`No model is available for ${drug}.`);
  return model;
}

export function resolveParameters(
  definition: ModelDefinition,
  biological: Biological,
  manualRenalFunction: number | null = null,
): ModelParameters {
  const metric = definition.renal_metric;
  const estimated = isRenalMetric(metric) ? biological[metric] : null;
  const usedManualRenal = estimated !== null && manualRenalFunction !== null && manualRenalFunction > 0;
  const renalValue = usedManualRenal ? manualRenalFunction : estimated;
  const variables = { ...biological, ...(renalValue !== null && { renal_value: renalValue }) };

  return {
    clearance: evaluateExpression(definition.clearance_expr, variables),
    etaClearance: evaluateExpression(definition.eta_cl_expr, variables),
    estimatedRenalValue: estimated,
    renalValue,
    usedManualRenal,
  };
}
