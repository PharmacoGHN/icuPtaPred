import type { MicFrequency } from "./simulation.ts";

export interface MicEntry {
  mic_distribution: MicFrequency[];
  /** As published: a number, "(4)" when tentative, "ID" when data are insufficient, or "-". */
  ecoff: string;
  ecoff_ci: string | null;
}

/** drug -> species -> entry */
export type EucastData = Record<string, Record<string, MicEntry>>;

/** Numeric ECOFF, or null when it is tentative or undefined. */
export function ecoffValue(entry: MicEntry): number | null {
  const value = Number(entry.ecoff);
  return entry.ecoff.trim() !== "" && Number.isFinite(value) ? value : null;
}
