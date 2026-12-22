import registryJson from "../data/model-registry.json" with { type: "json" };
import type { ModelDefinition } from "./model.ts";

export const registry: ModelDefinition[] = registryJson;

export const modelsForDrug = (drug: string): ModelDefinition[] => registry.filter((m) => m.drug === drug);

export function defaultModel(drug: string): ModelDefinition {
  const models = modelsForDrug(drug);
  const model = models.find((m) => m.is_default) ?? models[0];
  if (!model) throw new Error(`No model is available for ${drug}.`);
  return model;
}

export const DRUGS: string[] = [...new Set(registry.map((model) => model.drug))].sort();

export const findModel = (drug: string, model: string): ModelDefinition | undefined =>
  registry.find((m) => m.drug === drug && m.model === model);
