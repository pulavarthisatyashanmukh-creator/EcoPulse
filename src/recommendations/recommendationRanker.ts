import {
  DEFAULT_PRIORITY_WEIGHTS,
  type PriorityBand,
  type PriorityScoreBreakdown,
  type PriorityWeights,
  type RankingGroup,
} from './recommendationTypes';

function clamp100(val: number): number {
  return Math.max(0, Math.min(100, val));
}

export function classifyPriorityBand(score: number | null): PriorityBand {
  if (score === null) return 'Data Required';
  if (score >= 75) return 'High';
  if (score >= 50) return 'Medium';
  return 'Low';
}

export function computeEaseScore(durationLabel: string): number {
  const lower = durationLabel.toLowerCase();
  if (lower.includes('0–30') || lower.includes('immediate') || lower.includes('2 week')) return 95;
  if (lower.includes('1 month') || lower.includes('1–2')) return 82;
  if (lower.includes('2–3') || lower.includes('1–3')) return 68;
  if (lower.includes('2–4') || lower.includes('3–6')) return 50;
  return 35;
}

/**
 * Deterministic internal priority heuristic (0–100).
 * Never rewards missing cost data; separates incompatible physical units via ranking groups.
 */
export function calculatePriorityScore(input: {
  rankingGroup: RankingGroup;
  carbonSavingsKgCo2e: number | null;
  wasteDivertedKg: number | null;
  costInr: number | null;
  durationLabel: string;
  targetReductionPct: number;
  baselineFootprintKgCo2e: number | null;
  weights?: PriorityWeights;
}): PriorityScoreBreakdown {
  const w = input.weights ?? DEFAULT_PRIORITY_WEIGHTS;

  if (input.rankingGroup === 'data-improvement') {
    return {
      totalScore: null,
      band: 'Data Required',
      environmentalOpportunity: null,
      investmentEfficiency: null,
      implementationEase: computeEaseScore(input.durationLabel),
      targetAlignment: null,
      weightsUsed: w,
      explanation:
        'Missing data items are grouped separately under Data Required so missing information is never confused with poor physical performance.',
    };
  }

  let envScore: number | null = null;
  if (input.rankingGroup === 'quantified-carbon' && input.carbonSavingsKgCo2e !== null) {
    // Normalize relative to 100,000 kg CO2e benchmark for consistent internal comparison
    envScore = clamp100((input.carbonSavingsKgCo2e / 100_000) * 100);
  } else if (input.rankingGroup === 'waste-diversion' && input.wasteDivertedKg !== null) {
    // Separate mass-diversion normalization (never mixed directly with kg CO2e)
    envScore = clamp100((input.wasteDivertedKg / 1_500) * 100);
  } else if (input.rankingGroup === 'operational-investigation') {
    envScore = 60;
  }

  let effScore: number | null = null;
  if (
    input.rankingGroup === 'quantified-carbon' &&
    input.carbonSavingsKgCo2e !== null &&
    input.costInr !== null &&
    input.costInr > 0
  ) {
    // 1.0 kg CO2e per INR = 100
    effScore = clamp100((input.carbonSavingsKgCo2e / input.costInr) * 100);
  }

  const easeScore = computeEaseScore(input.durationLabel);

  let targetScore: number | null = null;
  if (
    input.rankingGroup === 'quantified-carbon' &&
    input.carbonSavingsKgCo2e !== null &&
    input.baselineFootprintKgCo2e !== null &&
    input.baselineFootprintKgCo2e > 0 &&
    input.targetReductionPct > 0
  ) {
    const requiredKg = (input.baselineFootprintKgCo2e * input.targetReductionPct) / 100;
    targetScore = clamp100((input.carbonSavingsKgCo2e / requiredKg) * 100 * 2.5);
  }

  // Reweight strictly across valid available dimensions (never rewarding missing cost!)
  const parts: Array<{ val: number; weight: number }> = [];
  if (envScore !== null) parts.push({ val: envScore, weight: w.environmentalOpportunity });
  if (effScore !== null) parts.push({ val: effScore, weight: w.investmentEfficiency });
  parts.push({ val: easeScore, weight: w.implementationEase });
  if (targetScore !== null) parts.push({ val: targetScore, weight: w.targetAlignment });

  const sumW = parts.reduce((acc, p) => acc + p.weight, 0);
  if (sumW <= 0 || envScore === null) {
    return {
      totalScore: null,
      band: 'Data Required',
      environmentalOpportunity: envScore,
      investmentEfficiency: effScore,
      implementationEase: easeScore,
      targetAlignment: targetScore,
      weightsUsed: w,
      explanation: 'Insufficient quantitative evidence for a numerical ranking score.',
    };
  }

  const totalScore = parts.reduce((acc, p) => acc + p.val * p.weight, 0) / sumW;
  const band = classifyPriorityBand(totalScore);

  return {
    totalScore,
    band,
    environmentalOpportunity: envScore,
    investmentEfficiency: effScore,
    implementationEase: easeScore,
    targetAlignment: targetScore,
    weightsUsed: w,
    explanation: `Internal heuristic (${parts.length} available dimension(s) reweighted): Env ${envScore.toFixed(0)}, Eff ${effScore !== null ? effScore.toFixed(0) : 'N/A'}, Ease ${easeScore.toFixed(0)}, Target ${targetScore !== null ? targetScore.toFixed(0) : 'N/A'}.`,
  };
}
