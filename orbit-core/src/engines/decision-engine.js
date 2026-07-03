import { createId } from '../models/types.js';

export function runDecisionEngine(intent, options) {
  const rankedOptions = [...options].sort((a, b) => (b.score ?? b.confidence) - (a.score ?? a.confidence));
  const recommended = rankedOptions[0];
  return {
    id: createId('decision'),
    intentId: intent.id,
    recommendedOptionId: recommended.id,
    selectedOption: recommended,
    alternatives: rankedOptions.slice(1).map(option => option.id),
    status: 'recommended',
    explanation: recommended.recommendedWindow
      ? `${recommended.title} is currently free, fits the requested duration, and avoids known commitments.`
      : `${recommended.title} offers the best balance of feasibility, constraints, preferences, memory, and coordination effort.`,
    decidedBy: 'deterministic-decision-policy',
    requiresHumanApproval: true,
    decidedAt: new Date().toISOString()
  };
}
