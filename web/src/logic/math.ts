/**
 * Round like R (>= 4.0): pick the closest representable candidate, ties to even.
 * Math.round() would differ on values such as 0.15 or 2.5, and these rounded
 * covariates feed the clearance models.
 */
export function round(x: number, digits = 0): number {
  if (!Number.isFinite(x)) return x;
  const scale = 10 ** digits;
  const floor = Math.floor(x * scale);
  const lower = floor / scale;
  const upper = Math.ceil(x * scale) / scale;
  const toLower = x - lower;
  const toUpper = upper - x;
  return toLower < toUpper || (toLower === toUpper && floor % 2 === 0) ? lower : upper;
}

/** Standard normal cumulative distribution function (absolute error around 1e-15). */
export function normalCdf(z: number): number {
  if (Number.isNaN(z)) return NaN;
  if (z > 8.5) return 1;
  if (z < -8.5) return 0;
  // Phi(z) = 1/2 + phi(z) * (z + z^3/3 + z^5/(3*5) + ...)
  let term = z;
  let sum = z;
  for (let k = 3; Math.abs(term) > 1e-17 * Math.abs(sum); k += 2) {
    term *= (z * z) / k;
    sum += term;
  }
  const value = 0.5 + (sum * Math.exp(-(z * z) / 2)) / Math.sqrt(2 * Math.PI);
  return Math.min(1, Math.max(0, value));
}

/** Standard normal quantile, by bisection of normalCdf. */
export function normalQuantile(p: number): number {
  if (!(p > 0 && p < 1)) return NaN;
  let low = -8.5;
  let high = 8.5;
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (normalCdf(middle) < p) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** Coefficient of variation to standard deviation, for a log-normal distribution. */
export const sdFromCv = (cv: number): number => Math.sqrt(Math.log(cv ** 2 + 1));

/** Standard deviation to coefficient of variation, for a log-normal distribution. */
export const cvFromSd = (sd: number): number => Math.sqrt(Math.exp(sd ** 2) - 1);
