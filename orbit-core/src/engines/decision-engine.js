import { createId } from '../models/types.js';

export function runDecisionEngine(intent, options) {
  const recommended = [...options].sort((a, b) => b.confidence - a.confidence)[0];
  return {
    id: createId('decision'),
    intentId: intent.id,
    recommendedOptionId: recommended.id,
    selectedOption: recommended,
    status: 'recommended',
    explanation: `${recommended.title} has the highest confidence (${recommended.confidence.toFixed(2)}) and best fits the currently known constraints.`,
    decidedBy: 'deterministic-decision-policy',
    requiresHumanApproval: true,
    decidedAt: new Date().toISOString()
  };
}
