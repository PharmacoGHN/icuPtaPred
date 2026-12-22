/** Up to `digits` significant digits, without floating-point noise or exponents. */
export const formatNumber = (value: number, digits = 6): string =>
  Number(value.toPrecision(digits)).toLocaleString("en-US", { maximumFractionDigits: 12, useGrouping: false });
