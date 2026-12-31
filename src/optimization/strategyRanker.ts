import {
  STRATEGY_EFFORT_WEIGHTS,
  type EffortWeights,
  type EvaluatedCandidate,
  type ImplementationPriority,
} from './optimizationTypes';

export function computeWeightedEffortScore(
  candidate: EvaluatedCandidate,
  weights: EffortWeights,
): number {
  return (
    100 *
    (weights.electricity *
      candidate.normalizedElectricityEffort *
      candidate.normalizedElectricityEffort +
      weights.transportation *
        candidate.normalizedTransportEffort *
        candidate.normalizedTransportEffort)
  );
}

/**
 * Deterministic 4-level tie-breaking among feasible candidates:
 * 1. Lowest preference-weighted convex effort score
 * 2. Lowest unnecessary target overshoot
 * 3. Lowest maximum normalized intervention
 * 4. Stable electricity %, then transport % ascending
 */
export function selectBestFeasibleCandidate(
  feasibleCandidates: EvaluatedCandidate[],
  priority: ImplementationPriority,
): { candidate: EvaluatedCandidate; weightedEffort: number; weights: EffortWeights } | null {
  if (feasibleCandidates.length === 0) return null;

  const weights = STRATEGY_EFFORT_WEIGHTS[priority];
  const eps = 1e-9;

  let best = feasibleCandidates[0];
  let bestEffort = computeWeightedEffortScore(best, weights);

  for (let i = 1; i < feasibleCandidates.length; i++) {
    const curr = feasibleCandidates[i];
    const currEffort = computeWeightedEffortScore(curr, weights);

    if (currEffort < bestEffort - eps) {
      best = curr;
      bestEffort = currEffort;
      continue;
    }
    if (Math.abs(currEffort - bestEffort) <= eps) {
      if (curr.gapOrOvershootKgCo2e < best.gapOrOvershootKgCo2e - eps) {
        best = curr;
        bestEffort = currEffort;
        continue;
      }
      if (Math.abs(curr.gapOrOvershootKgCo2e - best.gapOrOvershootKgCo2e) <= eps) {
        if (curr.maxNormalizedIntervention < best.maxNormalizedIntervention - eps) {
          best = curr;
          bestEffort = currEffort;
          continue;
        }
        if (Math.abs(curr.maxNormalizedIntervention - best.maxNormalizedIntervention) <= eps) {
          if (
            curr.electricityReductionPct < best.electricityReductionPct ||
            (curr.electricityReductionPct === best.electricityReductionPct &&
              curr.transportShiftPct < best.transportShiftPct)
          ) {
            best = curr;
            bestEffort = currEffort;
          }
        }
      }
    }
  }

  return { candidate: best, weightedEffort: bestEffort, weights };
}
