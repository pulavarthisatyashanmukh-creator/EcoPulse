/**
 * Pure activity-specific overlap resolvers preventing double counting.
 * All operations are deterministic when inputs are sorted by intervention ID.
 */

/**
 * Independent sequential residual reduction:
 * Example: 1000 kWh with 20% then 10% => 1000 * 0.80 * 0.90 = 720 kWh (280 kWh saved, NOT 300).
 */
export function applyResidualElectricityReduction(
  baselineKwh: number,
  reductionPcts: number[],
): { remainingKwh: number; savedKwh: number } {
  let remaining = Math.max(0, baselineKwh);
  for (const rawPct of reductionPcts) {
    const pct = Math.max(0, Math.min(100, rawPct)) / 100;
    remaining *= 1 - pct;
  }
  const savedKwh = Math.max(0, baselineKwh - remaining);
  return { remainingKwh: remaining, savedKwh };
}

/**
 * Independent sequential residual diversion of unrecycled waste mass.
 * Guarantees remaining unrecycled waste is never negative.
 */
export function applyResidualWasteDiversion(
  baselineUnrecycledKg: number,
  diversionPcts: number[],
): { remainingUnrecycledKg: number; divertedKg: number } {
  let remaining = Math.max(0, baselineUnrecycledKg);
  for (const rawPct of diversionPcts) {
    const pct = Math.max(0, Math.min(100, rawPct)) / 100;
    remaining *= 1 - pct;
  }
  const divertedKg = Math.max(0, baselineUnrecycledKg - remaining);
  return { remainingUnrecycledKg: remaining, divertedKg };
}
