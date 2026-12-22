import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import eucastJson from "../src/data/eucast-mic.json" with { type: "json" };
import {
  bodySurfaceArea, ckdEpi2009, cockcroftGault, deriveBiological, ekfc, mdrd, measuredClearance,
  schwartz, type Patient,
} from "../src/logic/biological.ts";
import { documentationFor, populationItems } from "../src/logic/documentation.ts";
import { ecoffValue, type EucastData } from "../src/logic/eucast.ts";
import { evaluateExpression } from "../src/logic/expression.ts";
import { round } from "../src/logic/math.ts";
import { assess } from "../src/logic/assessment.ts";
import { resolveParameters, type ModelDefinition } from "../src/logic/model.ts";
import { modelsForDrug, registry } from "../src/logic/registry.ts";
import { cfrByDose, cssPercentile, probabilityAbove } from "../src/logic/simulation.ts";
import { formatVariability, parseVariability, RENAL_FORMULAS, validateDefinition } from "../src/logic/validate.ts";

const eucast: EucastData = eucastJson;
const patient: Patient = {
  sex: "Male", age: 30, weight: 70, weightUnit: "kg", height: 170, creatinine: 70, creatinineUnit: "uM/L",
  urineCreatinine: 100, urineOutput: 1500,
};

describe("covariates (values from the R unit tests)", () => {
  it("derives weights and renal function", () => {
    expect(deriveBiological(patient)).toMatchObject({
      tbw: 70, lbw: 54.5, ajbw: 67.6, ibw: 65.9, bsa: 1.81, cg_tbw: 135.3, cg_ajbw: 130.7, cg_ibw: 127.4,
      cg_lbw: 105.3, mdrd: 114.9, ckd_2009: 120.4, ckd_2021: 119.6, schwartz: 150.3,
    });
  });
  it("converts pounds", () => {
    const pounds = deriveBiological({ ...patient, weight: 70 * 2.20462, weightUnit: "lbs" });
    expect(pounds.cg_tbw).toBe(135.3);
    expect(pounds.lbw).toBe(54.5);
  });
  it("evaluates individual formulas", () => {
    expect(bodySurfaceArea(170, 60)).toBe(1.69);
    expect(round(cockcroftGault("Male", 40, 70, 81.2), 1)).toBe(106);
    expect(round(mdrd("Male", 30, 70 / 88.4), 1)).toBe(114.9);
    expect(round(ckdEpi2009("Male", 30, 70 / 88.4), 1)).toBe(120.4);
    expect(round(schwartz(2, 90, 0.9), 1)).toBe(55);
    expect(round(measuredClearance(4.5, 1000, 40), 1)).toBe(78.1);
    expect(ekfc("Female", 50, 1)).toBeCloseTo(64.9, 0);
  });
});

describe("measured clearance", () => {
  const definition = {
    drug: "D", model: "M", is_default: true, is_not_available: false, availability_message: null, dose_increment: 1, max_dose: 10,
    toxicity_threshold: null, fu: null, renal_metric: "uvp", renal_formula: "UV/P clearance", clearance_expr: "renal_value", eta_cl_expr: "0.3",
  };
  const patient: Patient = {
    sex: "Male", age: 60, weight: 75, weightUnit: "kg", height: 175, creatinine: 80, creatinineUnit: "uM/L", urineCreatinine: 6, urineOutput: 1500,
  };
  const resolve = (changes: Partial<Patient>, manual: number | null = null) =>
    resolveParameters(definition, deriveBiological({ ...patient, ...changes }), manual);
  it("is used when both urine values are entered", () =>
    expect(resolve({})).toMatchObject({ renalMetric: "uvp", clearance: 78.1 }));
  it.each([{ urineCreatinine: null }, { urineOutput: null }, { urineCreatinine: null, urineOutput: null }])(
    "is replaced by Cockcroft-Gault with %j", (changes) =>
      expect(resolve(changes)).toMatchObject({ renalMetric: "cg_tbw", clearance: 92.2 }));
  it("is kept when it is almost zero", () =>
    expect(resolve({ urineOutput: 0.1 })).toMatchObject({ renalMetric: "uvp", renalValue: 0 }));
  it("can be overridden", () => {
    expect(resolve({}, 50)).toMatchObject({ clearance: 50, usedManualRenal: true });
    expect(resolve({ urineOutput: null }, 50)).toMatchObject({ clearance: 50, usedManualRenal: true });
  });
});

describe("expressions", () => {
  it("follows R precedence", () => {
    expect(evaluateExpression("-2^2", {})).toBe(-4);
    expect(evaluateExpression("2^3^2", {})).toBe(512);
    expect(evaluateExpression("2^-1", {})).toBe(0.5);
    expect(evaluateExpression("8 / 2 / 2 - 1 - 1", {})).toBe(0);
    expect(evaluateExpression("1.5e1 * (a + b)", { a: 1, b: 2 })).toBe(45);
  });
  it.each(["", "1 +", "2 3", "(1", "unknown * 2", "1.2.3", "system(1)", "constructor", "a <- 1", "biological$a"])(
    "rejects %j", (source) => expect(() => evaluateExpression(source, { a: 1 })).toThrow("Invalid model expression"),
  );
});

describe("exposure", () => {
  const exposure = { clearance: 10, etaClearance: 0.4, multiplier: 1 };
  it("has consistent percentiles and probabilities", () => {
    expect(probabilityAbove(6000, exposure, cssPercentile(6000, exposure, 0.05))).toBeCloseTo(0.95, 10);
    expect(cssPercentile(2400, exposure, 0.5)).toBeCloseTo(10, 10);
  });
  it("handles a zero dose and no variability", () => {
    expect(probabilityAbove(0, exposure, 1)).toBe(0);
    expect(probabilityAbove(2400, { ...exposure, etaClearance: 0 }, 9)).toBe(1);
    expect(probabilityAbove(2400, { ...exposure, etaClearance: 0 }, 11)).toBe(0);
  });
  it("compares free concentrations with a scaled toxicity threshold", () => {
    const distribution = [{ mic: 1, distribution: 1 }];
    const total = cfrByDose(1, 20, exposure, distribution, 45).map((p) => p.toxicity!);
    const free = cfrByDose(1, 20, { ...exposure, multiplier: 0.5 }, distribution, 45).map((p) => p.toxicity!);
    free.forEach((value, i) => expect(value).toBeCloseTo(total[i]!, 12));
  });
});

describe("assessment", () => {
  const definition: ModelDefinition = {
    drug: "Test", model: "Test_2026", is_default: true, is_not_available: false, availability_message: null,
    dose_increment: 1, max_dose: 20, toxicity_threshold: 40, fu: 0.5, renal_metric: "none",
    renal_formula: "No renal formula", clearance_expr: "10", eta_cl_expr: "0.3",
  };
  const parameters = { clearance: 10, etaClearance: 0.3, renalMetric: null, estimatedRenalValue: null, renalValue: null, usedManualRenal: false };
  const options = { dose: 2.4, useFreeFraction: true, percentile: 0.05, distribution: [{ mic: 1, distribution: 3 }, { mic: 8, distribution: 1 }] };

  it("summarises the selected dose", () => {
    const { selected, toxicityThreshold, coveredMic } = assess(definition, parameters, options);
    expect(selected.median).toBeCloseTo(5, 10);
    expect(selected.low).toBeCloseTo(5 * Math.exp(-0.3 * 1.959964), 5);
    expect(toxicityThreshold).toBe(20);
    // 5th percentile: 5 * exp(-0.3 * 1.645) = 3.05 mg/L
    expect(coveredMic).toEqual({ one: 2, four: 0.5 });
    const above = (mic: number) => probabilityAbove(2400, { clearance: 10, etaClearance: 0.3, multiplier: 0.5 }, mic);
    expect(selected.cfr).toBeCloseTo(0.75 * above(1) + 0.25 * above(8), 12);
  });
  it("leaves out doses of zero or less", () => {
    expect(assess(definition, parameters, { ...options, dose: 2 }).doses.map((row) => row.dose)).toEqual([1, 2, 3, 4]);
  });
  it("uses total concentrations without a free fraction", () => {
    const result = assess({ ...definition, fu: null }, parameters, options);
    expect(result.isFree).toBe(false);
    expect(result.selected.median).toBeCloseTo(10, 10);
    expect(result.toxicityThreshold).toBe(40);
  });
});

// Guards edits of src/data.
describe.each(registry)("registry entry $drug $model", (definition) => {
  it("is valid", () => {
    expect(validateDefinition(definition)).toEqual({});
    expect(definition.renal_formula).toBe(RENAL_FORMULAS[definition.renal_metric]);
  });
  it("has a variability that the editor can read and write back", () => {
    expect(formatVariability(parseVariability(definition.eta_cl_expr)!)).toBe(definition.eta_cl_expr);
  });
  it("is unique, with one default model per drug", () => {
    const models = modelsForDrug(definition.drug);
    expect(models.filter((m) => m.model === definition.model)).toHaveLength(1);
    expect(models.filter((m) => m.is_default)).toHaveLength(1);
  });
  it("has documentation and MIC data", () => {
    expect(documentationFor(definition.drug, definition.model)?.Title).toBeTruthy();
    expect(Object.keys(eucast[definition.drug] ?? {}).length).toBeGreaterThan(0);
  });
});

it("MIC data are usable", () => {
  for (const species of Object.values(eucast)) {
    for (const entry of Object.values(species)) {
      expect(entry.mic_distribution.length).toBeGreaterThan(0);
      for (const row of entry.mic_distribution) {
        expect(row.mic).toBeGreaterThan(0);
        expect(row.distribution).toBeGreaterThan(0);
      }
    }
  }
  expect(ecoffValue(eucast.Meropenem!["Pseudomonas aeruginosa"]!)).toBe(2);
  expect(ecoffValue({ mic_distribution: [], ecoff: "(4)", ecoff_ci: "" })).toBeNull();
  expect(ecoffValue({ mic_distribution: [], ecoff: "ID", ecoff_ci: "" })).toBeNull();
});

// While both versions live in this repository, a model edited in one must be edited in the other.
const legacyRegistry = new URL("../../app/models/model-registry.json", import.meta.url);
it.skipIf(!existsSync(legacyRegistry))("registry is in sync with the R app", () => {
  expect(registry).toEqual(JSON.parse(readFileSync(legacyRegistry, "utf8")));
});

describe("population of a model", () => {
  it("is split into items on semicolons, or on commas when there are none", () => {
    expect(populationItems("Critically ill, ventilated ; Adults\nsepsis.")).toEqual(["Critically ill, ventilated", "Adults", "Sepsis"]);
    expect(populationItems("Healthy volunteers, and patients with cUTI")).toEqual(["Healthy volunteers", "Patients with cUTI"]);
    expect(populationItems("")).toEqual([]);
  });
});
