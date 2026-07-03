import { clampConfidence, createId } from '../models/types.js';

const STRATEGIES = {
  scheduling: ['Earliest mutual slot', 'Balanced availability', 'Ask participants to choose'],
  family: ['Best shared family plan', 'Lowest-friction family option', 'Clarify family preferences'],
  personal: ['Best personal plan', 'Lowest-effort alternative', 'Clarify before planning'],
  social: ['Best shared evening', 'Lowest-friction venue', 'Run a short group poll'],
  travel: ['Best overall itinerary', 'Lower-cost alternative', 'Lower-travel-time alternative'],
  health: ['Earliest eligible appointment', 'Preferred clinic option', 'Request missing clinical context'],
  focus: ['Protect the earliest block', 'Protect the least disrupted block', 'Split only with approval'],
  workforce: ['Coverage-first roster', 'Balanced-duty roster', 'Resilience-first roster'],
  general: ['Direct coordination plan', 'Lower-effort alternative', 'Clarify before planning']
};

const ACTIONS = {
  scheduling: ['check availability', 'confirm participant', 'create calendar commitment', 'send confirmation'],
  family: ['collect family availability', 'resolve shared constraints', 'request agreement', 'prepare commitments'],
  personal: ['review personal context', 'compare options', 'request approval', 'prepare next action'],
  social: ['collect availability', 'check venue', 'confirm group', 'reserve venue'],
  travel: ['compare transport', 'compare accommodation', 'request approval', 'book selected itinerary'],
  health: ['verify authority', 'check eligible provider', 'request selection', 'book appointment'],
  focus: ['inspect commitments', 'rank free blocks', 'request approval if needed', 'create focus block'],
  workforce: ['load qualifications', 'validate duty constraints', 'request dispatcher approval', 'publish roster'],
  general: ['resolve context gaps', 'present candidate', 'request decision', 'record outcome']
};

export function runCoordinationEngine(intent, context) {
  const strategies = STRATEGIES[intent.category] || STRATEGIES.general;
  const baseConfidence = intent.confidence - context.gaps.length * 0.06;
  return strategies.map((title, index) => ({
    id: createId('option'),
    intentId: intent.id,
    title,
    reasoning: index === 0
      ? `Best current fit for the ${intent.category} goal while respecting known constraints.`
      : index === strategies.length - 1 && context.gaps.length
        ? `Reduces risk by resolving ${context.gaps.length} missing context item(s) before commitment.`
        : 'Provides a viable trade-off when the recommended option is unavailable or undesirable.',
    confidence: clampConfidence(baseConfidence - index * 0.08),
    requiredActions: ACTIONS[intent.category] || ACTIONS.general,
    constraintsConsidered: context.constraints.map(constraint => constraint.kind || String(constraint)),
    assumptions: context.gaps.map(gap => `Pending: ${gap}`)
  }));
}
