import type { ModelDefinition } from "../logic/model.ts";

/** Up to `digits` significant digits, without floating-point noise or exponents. */
export const formatNumber = (value: number, digits = 6): string =>
  Number(value.toPrecision(digits)).toLocaleString("en-US", { maximumFractionDigits: 12, useGrouping: false });

/** Concentrations and clearances: three significant digits. */
export const formatShort = (value: number): string => formatNumber(value, 3);

export function formatPercent(proportion: number): string {
  if (proportion < 0.001) return "<0.1%";
  if (proportion > 0.999) return ">99.9%";
  return `${(proportion * 100).toFixed(1)}%`;
}

/** 5 -> "5th", 2.5 -> "2.5th" */
export function ordinal(value: number): string {
  const isTeen = value % 100 >= 11 && value % 100 <= 13;
  return `${formatNumber(value)}${isTeen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[value % 10] ?? "th")}`;
}

/** "Ehrmann_2019" -> "Ehrmann 2019" */
export const modelName = (definition: Pick<ModelDefinition, "model">): string => definition.model.replaceAll("_", " ");

export const DEFAULT_CAUTION =
  "This model has not been thoroughly validated yet. Review the source and interpret the results with caution.";

export const cautionText = (definition: ModelDefinition): string => definition.availability_message?.trim() || DEFAULT_CAUTION;
