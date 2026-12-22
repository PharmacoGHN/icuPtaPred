import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import eucastJson from "../src/data/eucast-mic.json" with { type: "json" };
import {
  bodySurfaceArea, ckdEpi2009, cockcroftGault, deriveBiological, ekfc, isRenalMetric, mdrd, measuredClearance,
  schwartz, type Patient,
} from "../src/logic/biological.ts";
import { documentationFor } from "../src/logic/documentation.ts";
import { ecoffValue, type EucastData } from "../src/logic/eucast.ts";
import { evaluateExpression } from "../src/logic/expression.ts";
import { round } from "../src/logic/math.ts";
import { modelsForDrug, registry, resolveParameters } from "../src/logic/registry.ts";
import { cfrByDose, cssPercentile, probabilityAbove } from "../src/logic/simulation.ts";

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

describe("expressions", () => {
  it("follows R precedence", () => {
    expect(evaluateExpression("-2^2", {})).toBe(-4);
    expect(evaluateExpression("2^3^2", {})).toBe(512);
    expect(evaluateExpression("2^-1", {})).toBe(0.5);
    expect(evaluateExpression("8 / 2 / 2 - 1 - 1", {})).toBe(0);
    expect(evaluateExpression("1.5e1 * (a + biological$b)", { a: 1, b: 2 })).toBe(45);
  });
  it.each(["", "1 +", "2 3", "(1", "unknown * 2", "1.2.3", "system(1)", "constructor", "a <- 1"])(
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

// Guards manual edits of src/data.
describe.each(registry)("registry entry $drug $model", (definition) => {
  it("is valid", () => {
    expect(definition.dose_increment).toBeGreaterThan(0);
    expect(definition.max_dose).toBeGreaterThan(0);
    if (definition.toxicity_threshold !== null) expect(definition.toxicity_threshold).toBeGreaterThan(0);
    if (definition.fu !== null) {
      expect(definition.fu).toBeGreaterThan(0);
      expect(definition.fu).toBeLessThanOrEqual(1);
    }
    expect(definition.renal_metric === "none" || isRenalMetric(definition.renal_metric)).toBe(true);
    const { clearance, etaClearance } = resolveParameters(definition, deriveBiological(patient));
    expect(clearance).toBeGreaterThan(0);
    expect(etaClearance).toBeGreaterThanOrEqual(0);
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
