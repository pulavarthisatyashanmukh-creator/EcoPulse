/**
 * Reusable pure financial decision metrics.
 * Never silently assumes missing operating costs are zero, and guards against divide-by-zero.
 */

export function computeSimplePaybackYears(
  implementationCostInr: number,
  annualNetOperatingSavingsInr: number | null,
): number | null {
  if (
    !Number.isFinite(implementationCostInr) ||
    implementationCostInr <= 0 ||
    annualNetOperatingSavingsInr === null ||
    !Number.isFinite(annualNetOperatingSavingsInr) ||
    annualNetOperatingSavingsInr <= 0
  ) {
    return null;
  }
  return implementationCostInr / annualNetOperatingSavingsInr;
}

export function computeCarbonSavingsPerInr(
  annualKgCo2eAvoided: number,
  implementationCostInr: number,
): number {
  if (
    !Number.isFinite(annualKgCo2eAvoided) ||
    annualKgCo2eAvoided <= 0 ||
    !Number.isFinite(implementationCostInr) ||
    implementationCostInr <= 0
  ) {
    return 0;
  }
  return annualKgCo2eAvoided / implementationCostInr;
}

/**
 * Capital investment per annual tonne avoided (explicitly NOT a complete MAC curve).
 */
export function computeCapitalPerAnnualTonneInr(
  implementationCostInr: number,
  annualKgCo2eAvoided: number,
): number | null {
  if (
    !Number.isFinite(implementationCostInr) ||
    implementationCostInr < 0 ||
    !Number.isFinite(annualKgCo2eAvoided) ||
    annualKgCo2eAvoided <= 0
  ) {
    return null;
  }
  return implementationCostInr / (annualKgCo2eAvoided / 1000);
}
