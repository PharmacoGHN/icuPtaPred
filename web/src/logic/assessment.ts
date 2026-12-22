import type { ModelDefinition, ModelParameters } from "./model.ts";
import {
  buildMicGrid, cssPercentile, cumulativeFractionOfResponse, DILUTION_SERIES, probabilityAbove, type Exposure,
  type MicFrequency,
} from "./simulation.ts";

export interface DoseRow {
  /** g/day */
  dose: number;
  /** 0 for the selected dose, otherwise the number of increments away from it */
  step: number;
  /** mg/L */
  median: number;
  low: number;
  high: number;
  /** null without a pathogen */
  cfr: number | null;
  /** null when the model has no toxicity threshold */
  toxicity: number | null;
}

export interface Assessment {
  exposure: Exposure;
  isFree: boolean;
  /** mg/L, on the same scale (free or total) as the concentrations */
  toxicityThreshold: number | null;
  /** The selected dose and its neighbours, by increasing dose */
  doses: DoseRow[];
  selected: DoseRow;
  mics: number[];
  /** Highest standard MIC for which the plotted percentile of Css reaches 1 and 4 times the MIC */
  coveredMic: { one: number | null; four: number | null };
}

/** Everything shown for a regimen. Doses are in g/day and `percentile` is between 0 and 1. */
export function assess(
  definition: ModelDefinition,
  parameters: ModelParameters,
  options: { dose: number; useFreeFraction: boolean; percentile: number; distribution: MicFrequency[] | null },
): Assessment {
  const { dose, percentile, distribution } = options;
  const isFree = options.useFreeFraction && definition.fu !== null;
  const exposure: Exposure = {
    clearance: parameters.clearance,
    etaClearance: parameters.etaClearance,
    multiplier: isFree ? definition.fu! : 1,
  };
  const toxicityThreshold =
    definition.toxicity_threshold === null ? null : definition.toxicity_threshold * exposure.multiplier;

  const row = (step: number): DoseRow => {
    const value = Number((dose + step * definition.dose_increment).toPrecision(12));
    const mg = value * 1000;
    return {
      dose: value,
      step,
      median: cssPercentile(mg, exposure, 0.5),
      low: cssPercentile(mg, exposure, 0.025),
      high: cssPercentile(mg, exposure, 0.975),
      cfr: distribution && cumulativeFractionOfResponse(mg, exposure, distribution),
      toxicity: toxicityThreshold === null ? null : probabilityAbove(mg, exposure, toxicityThreshold),
    };
  };
  const concentration = cssPercentile(dose * 1000, exposure, percentile);
  const covered = (ratio: number) => DILUTION_SERIES.findLast((mic) => mic * ratio <= concentration) ?? null;

  return {
    exposure,
    isFree,
    toxicityThreshold,
    doses: [-2, -1, 0, 1, 2].map(row).filter((r) => r.dose > 0),
    selected: row(0),
    mics: buildMicGrid(distribution?.map((r) => r.mic)),
    coveredMic: { one: covered(1), four: covered(4) },
  };
}
