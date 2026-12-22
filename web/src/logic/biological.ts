import { round } from "./math.ts";

export type Sex = "Male" | "Female";
export type WeightUnit = "kg" | "lbs";
export type CreatinineUnit = "uM/L" | "mg/dL";

export interface Patient {
  sex: Sex;
  age: number;
  weight: number;
  weightUnit: WeightUnit;
  /** cm */
  height: number;
  creatinine: number;
  creatinineUnit: CreatinineUnit;
  /** mmol/L when creatinineUnit is "uM/L", g/L when it is "mg/dL" (as in the R version). */
  urineCreatinine: number | null;
  /** mL / 24 h; null, like the urine creatinine, when it was not measured */
  urineOutput: number | null;
}

const RENAL_METRICS = [
  "cg_tbw", "cg_ajbw", "cg_ibw", "cg_lbw", "mdrd", "ckd_2009", "ckd_2021", "schwartz", "uvp", "ekfc",
] as const;
const BODY_METRICS = ["age", "height", "weight", "tbw", "lbw", "ajbw", "ibw", "bmi", "bsa"] as const;

export type RenalMetric = (typeof RENAL_METRICS)[number];
/** Covariates available to the registry expressions; the names match the R version. `uvp` is NaN without urine values. */
export type Biological = Record<RenalMetric | (typeof BODY_METRICS)[number], number>;

export const isRenalMetric = (value: string): value is RenalMetric =>
  (RENAL_METRICS as readonly string[]).includes(value);

/** Body surface area in m² (Du Bois 1916). */
export const bodySurfaceArea = (heightCm: number, weightKg: number): number =>
  round(0.007184 * heightCm ** 0.725 * weightKg ** 0.425, 2);

export function idealBodyWeight(sex: Sex, heightCm: number): number {
  return (sex === "Female" ? 45.5 : 50) + 2.3 * Math.max(0, (heightCm - 152.4) / 2.54);
}

/** Lean body weight (Janmahasatian 2005). */
export function leanBodyWeight(sex: Sex, weightKg: number, heightCm: number): number {
  const bmi = weightKg / (heightCm / 100) ** 2;
  return (9270 * weightKg) / (sex === "Female" ? 8780 + 244 * bmi : 6680 + 216 * bmi);
}

/** Cockcroft-Gault creatinine clearance (mL/min), creatinine in µmol/L. */
export const cockcroftGault = (sex: Sex, age: number, weightKg: number, creatinineUmol: number): number =>
  (sex === "Male" ? 1.23 : 1.04) * (140 - age) * (weightKg / creatinineUmol);

export function mdrd(sex: Sex, age: number, creatinineMgDl: number): number {
  return 175 * creatinineMgDl ** -1.154 * (age === 0 ? 1 : age) ** -0.203 * (sex === "Male" ? 1 : 0.742);
}

export function ckdEpi2009(sex: Sex, age: number, creatinineMgDl: number): number {
  const ratio = creatinineMgDl / (sex === "Male" ? 0.9 : 0.7);
  return (
    141 * Math.min(ratio, 1) ** (sex === "Male" ? -0.411 : -0.329) * Math.max(ratio, 1) ** -1.209 *
    0.993 ** age * (sex === "Male" ? 1 : 1.018)
  );
}

/**
 * CKD-EPI 2021 with the coefficients of the R version (0.993 and 1.018).
 * The published equation uses 0.9938 and 1.012; no registry model uses it yet.
 */
export function ckdEpi2021(sex: Sex, age: number, creatinineMgDl: number): number {
  const ratio = creatinineMgDl / (sex === "Male" ? 0.9 : 0.7);
  return (
    142 * Math.min(ratio, 1) ** (sex === "Male" ? -0.302 : -0.241) * Math.max(ratio, 1) ** -1.2 *
    0.993 ** age * (sex === "Male" ? 1 : 1.018)
  );
}

export const schwartz = (age: number, heightCm: number, creatinineMgDl: number): number =>
  ((age < 12 ? 0.55 : 0.7) * heightCm) / creatinineMgDl;

export function ekfc(sex: Sex, age: number, creatinineMgDl: number): number {
  const ratio = creatinineMgDl / (sex === "Male" ? 0.9 : 0.7);
  return 107.3 * ratio ** (ratio < 1 ? -0.322 : -1.132) * 0.99 ** Math.max(0, age - 40);
}

/** Measured creatinine clearance UV/P (mL/min), from mmol/L, mL/24 h and µmol/L. */
export const measuredClearance = (urineMmol: number, urineOutputMl: number, creatinineUmol: number): number =>
  ((urineMmol * urineOutputMl) / creatinineUmol / (24 * 60)) * 1000;

/** Derive every covariate used by the models. Intermediate rounding follows the R version. */
export function deriveBiological(patient: Patient): Biological {
  const { sex, age, height } = patient;
  const isMgDl = patient.creatinineUnit === "mg/dL";
  const creatinineMgDl = isMgDl ? patient.creatinine : patient.creatinine / 88.4;
  const creatinineUmol = isMgDl ? patient.creatinine * 88.4 : patient.creatinine;
  const { urineCreatinine, urineOutput } = patient;
  const uvp = urineCreatinine === null || urineOutput === null ? NaN
    : measuredClearance(isMgDl ? urineCreatinine * 8.84 : urineCreatinine, urineOutput, creatinineUmol);

  const tbw = patient.weightUnit === "lbs" ? patient.weight / 2.20462 : patient.weight;
  const rawIbw = idealBodyWeight(sex, height);
  const ibw = round(rawIbw, 1);
  const ajbw = round(rawIbw + 0.4 * (tbw - rawIbw), 1);
  const lbw = round(leanBodyWeight(sex, tbw, height), 1);
  const cg = (weight: number) => round(cockcroftGault(sex, age, weight, creatinineUmol), 1);

  return {
    age,
    height,
    weight: tbw,
    tbw,
    lbw,
    ajbw,
    ibw,
    bmi: round(tbw / (height / 100) ** 2, 1),
    bsa: bodySurfaceArea(height, tbw),
    cg_tbw: cg(tbw),
    cg_ajbw: cg(ajbw),
    cg_ibw: cg(ibw),
    cg_lbw: cg(lbw),
    mdrd: round(mdrd(sex, age, creatinineMgDl), 1),
    ckd_2009: round(ckdEpi2009(sex, age, creatinineMgDl), 1),
    ckd_2021: round(ckdEpi2021(sex, age, creatinineMgDl), 1),
    schwartz: round(schwartz(age, height, creatinineMgDl), 1),
    uvp: round(uvp, 1),
    ekfc: round(ekfc(sex, age, creatinineMgDl), 1),
  };
}
