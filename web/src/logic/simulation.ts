import { normalCdf, normalQuantile } from "./math.ts";

/**
 * Steady state under continuous infusion: Css = (dose / 24) / CL.
 *
 * Clearance is log-normal and is the only random term, so Css is log-normal too
 * and its percentiles and exceedance probabilities have exact expressions. These
 * replace the 50,000-patient Monte Carlo simulation of the R version.
 */
export interface Exposure {
  /** Typical clearance, L/h */
  clearance: number;
  /** Between-patient standard deviation of log clearance */
  etaClearance: number;
  /** Free fraction, or 1 for total concentrations */
  multiplier: number;
}

export interface MicFrequency {
  mic: number;
  distribution: number;
}

const DEFAULT_MIC_GRID = [0.0625, 0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 32, 64];
/** Standard MIC values (mg/L). */
export const DILUTION_SERIES = [
  0.001, 0.002, 0.004, 0.008, 0.016, 0.03, 0.06, 0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024,
];

export const medianCss = (doseMg: number, exposure: Exposure): number =>
  (doseMg / 24 / exposure.clearance) * exposure.multiplier;

export const cssPercentile = (doseMg: number, exposure: Exposure, percentile: number): number =>
  medianCss(doseMg, exposure) * Math.exp(exposure.etaClearance * normalQuantile(percentile));

/** Proportion of patients whose Css is above a concentration. */
export function probabilityAbove(doseMg: number, exposure: Exposure, concentration: number): number {
  const median = medianCss(doseMg, exposure);
  if (median <= 0) return 0;
  if (exposure.etaClearance === 0) return median > concentration ? 1 : 0;
  return normalCdf(Math.log(median / concentration) / exposure.etaClearance);
}

/** MIC axis: the observed values plus the standard dilutions between them. */
export function buildMicGrid(observed: number[] = []): number[] {
  if (!observed.length) return DEFAULT_MIC_GRID;
  const low = Math.min(...observed);
  const high = Math.max(...observed);
  const dilutions = DILUTION_SERIES.filter((mic) => mic >= low && mic <= high);
  return [...new Set([...observed, ...dilutions])].sort((a, b) => a - b);
}

/** Cumulative fraction of response: probability of Css > MIC, weighted by MIC frequency. */
export function cumulativeFractionOfResponse(doseMg: number, exposure: Exposure, distribution: MicFrequency[]): number {
  const total = distribution.reduce((sum, row) => sum + row.distribution, 0);
  return distribution.reduce(
    (sum, row) => sum + probabilityAbove(doseMg, exposure, row.mic) * (row.distribution / total), 0,
  );
}

export interface CfrPoint {
  doseG: number;
  cfr: number;
  toxicity: number | null;
}

export function cfrByDose(
  incrementG: number,
  maxDoseG: number,
  exposure: Exposure,
  distribution: MicFrequency[],
  /** mg/L, total concentration */
  toxicityThreshold: number | null,
): CfrPoint[] {
  const steps = Math.floor(maxDoseG / incrementG + 1e-9);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const doseG = step * incrementG;
    return {
      doseG,
      cfr: cumulativeFractionOfResponse(doseG * 1000, exposure, distribution),
      toxicity:
        toxicityThreshold === null
          ? null
          : probabilityAbove(doseG * 1000, exposure, toxicityThreshold * exposure.multiplier),
    };
  });
}
