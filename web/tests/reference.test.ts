/**
 * Compares the TypeScript logic with results computed by the original R code.
 * Uses the registry as it was at that time, so correcting a model breaks nothing here.
 */
import { describe, expect, it } from "vitest";
import eucastJson from "../src/data/eucast-mic.json" with { type: "json" };
import { deriveBiological, type Patient } from "../src/logic/biological.ts";
import type { EucastData } from "../src/logic/eucast.ts";
import { normalCdf, normalQuantile, round } from "../src/logic/math.ts";
import { resolveParameters } from "../src/logic/model.ts";
import { buildMicGrid, cfrByDose, cssPercentile } from "../src/logic/simulation.ts";
import registry from "./reference/model-registry.json" with { type: "json" };
import reference from "./reference/reference.json" with { type: "json" };

const eucast: EucastData = eucastJson;
const SIMULATED_PATIENTS = 50_000;

const patients = reference.patients.map((p) => ({
  manual: p.manual,
  patient: {
    sex: p.sex, age: p.age, weight: p.weight, weightUnit: p.weight_unit, height: p.height,
    creatinine: p.creatinine, creatinineUnit: p.creat_unit,
    urineCreatinine: p.urine_creat, urineOutput: p.urine_output,
  } as Patient,
}));

const expectClose = (actual: number, expected: number, relative = 1e-10) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(relative * Math.max(1e-6, Math.abs(expected)));

/** Sampling error (5 standard errors) of a simulated percentile, on the log scale. */
function percentileTolerance(p: number, eta: number): number {
  const density = Math.exp(-(normalQuantile(p) ** 2) / 2) / Math.sqrt(2 * Math.PI);
  return (5 * eta * Math.sqrt((p * (1 - p)) / SIMULATED_PATIENTS)) / density + 1e-4;
}

describe("numerical functions match R", () => {
  it("pnorm", () => reference.pnorm.x.forEach((x, i) =>
    expect(Math.abs(normalCdf(x) - reference.pnorm.y[i]!)).toBeLessThan(1e-14)));
  it("qnorm", () => reference.qnorm.x.forEach((x, i) =>
    expect(Math.abs(normalQuantile(x) - reference.qnorm.y[i]!)).toBeLessThan(1e-10)));
  it("round", () => expect(reference.round1.x.map((x) => round(x, 1))).toEqual(reference.round1.y));
  it("MIC grid", () => expect(buildMicGrid(reference.grid.input)).toEqual(reference.grid.output));
});

describe("covariates match R", () => {
  it.each(patients.map((p, i) => [i, p.patient] as const))("patient %i", (index, patient) => {
    const actual = deriveBiological(patient);
    expect([actual.age, actual.height, actual.weight]).toEqual([patient.age, patient.height, actual.tbw]);
    const expected = reference.biological[index]!;
    expect(Object.keys(actual)).toEqual(expect.arrayContaining(Object.keys(expected)));
    for (const [name, value] of Object.entries(expected)) expectClose(actual[name as keyof typeof actual], value);
  });
});

it("the reference covers every registry model", () => {
  const covered = new Set(reference.scenarios.map((s) => `${s.drug}::${s.model}`));
  expect([...covered].sort()).toEqual(registry.map((m) => `${m.drug}::${m.model}`).sort());
});

describe.each(registry)("$drug $model matches R", (definition) => {
  const scenarios = reference.scenarios.filter((s) => s.drug === definition.drug && s.model === definition.model);

  it.each(scenarios)("patient $patient, $dose g", (scenario) => {
    const { patient, manual } = patients[scenario.patient]!;
    const parameters = resolveParameters(definition, deriveBiological(patient), manual);
    expectClose(parameters.clearance, scenario.cl);
    expectClose(parameters.etaClearance, scenario.eta_cl);
    expect(parameters.renalValue).toBe(scenario.renal_value);
    expect(parameters.usedManualRenal).toBe(scenario.used_manual_renal);

    const exposure = { ...parameters, multiplier: scenario.multiplier };
    const eta = parameters.etaClearance;
    const expectPercentile = (doseG: number, p: number, simulated: number) => {
      const exact = cssPercentile(doseG * 1000, exposure, p);
      expect(Math.abs(Math.log(exact / (simulated * 0.01)))).toBeLessThan(percentileTolerance(p, eta));
    };
    const step = definition.dose_increment;
    const { curve, dose, percentile } = scenario;
    expectPercentile(dose, percentile, curve.css_mic);
    expectPercentile(dose, 0.5, curve.css_mic_median);
    expectPercentile(dose, 0.025, curve["percentile_2.5"]);
    expectPercentile(dose, 0.975, curve["percentile_97.5"]);
    expectPercentile(dose - 2 * step, percentile, curve.css_mic_below2);
    expectPercentile(dose - step, percentile, curve.css_mic_below1);
    expectPercentile(dose + step, percentile, curve.css_mic_above1);
    expectPercentile(dose + 2 * step, percentile, curve.css_mic_above2);

    const distribution = eucast[definition.drug]![scenario.species]!.mic_distribution;
    const points = cfrByDose(step, definition.max_dose, exposure, distribution, definition.toxicity_threshold);
    expect(points).toHaveLength(scenario.cfr.length);
    // 5 standard errors of a simulated proportion, at most.
    const tolerance = 5 * Math.sqrt(0.25 / SIMULATED_PATIENTS);
    points.forEach((point, i) => {
      expect(Math.abs(point.cfr - scenario.cfr[i]!)).toBeLessThan(tolerance);
      if (point.toxicity === null) expect(scenario.toxicity ?? null).toBeNull();
      else expect(Math.abs(point.toxicity - scenario.toxicity![i]!)).toBeLessThan(tolerance);
    });
  });
});
