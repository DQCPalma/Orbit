import { clampConfidence, createId } from '../models/types.js';

const STRATEGIES = {
  scheduling: ['Earliest mutual slot', 'Balanced availability', 'Ask participants to choose'],
  family: ['Best shared family plan', 'Lowest-friction family option', 'Clarify family preferences'],
  personal: ['Best personal plan', 'Lowest-effort alternative', 'Clarify before planning'],
  social: ['Best shared evening', 'Lowest-friction venue', 'Run a short group poll'],
  travel: ['Best overall itinerary', 'Lower-cost alternative', 'Lower-travel-time alternative'],
  health: ['Earliest eligible appointment', 'Preferred clinic option', 'Request missing clinical context'],
  focus: ['Protect the earliest block', 'Protect the least disrupted block', 'Split only with approval'],
  work: ['Protect the highest-value work', 'Sequence dependencies first', 'Reduce context switching'],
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
  work: ['identify the true priority', 'protect working time', 'sequence dependencies', 'prepare stakeholder update'],
  workforce: ['load qualifications', 'validate duty constraints', 'request dispatcher approval', 'publish roster'],
  general: ['resolve context gaps', 'present candidate', 'request decision', 'record outcome']
};

export function runCoordinationEngine(intent, context) {
  const strategies = STRATEGIES[intent.category] || STRATEGIES.general;
  const baseConfidence = intent.confidence - context.gaps.length * 0.06;
  const usesCalendarWindows = ['scheduling', 'family', 'social', 'health', 'focus', 'work'].includes(intent.category);
  const windows = usesCalendarWindows ? context.feasibleWindows || [] : [];
  const rememberedPatterns = context.history?.patterns || [];
  const categoryPattern = rememberedPatterns.find(item => item.category === (intent.classification?.category || intent.category));
  const memoryBoost = Math.min(0.05, Number(categoryPattern?.count || 0) * 0.01);
  const hardConstraints = context.constraints.filter(item => (item.strength || 'hard') === 'hard');
  const conflicts = (context.calendar?.busyBlocks || []).length && intent.timeHints.length
    ? [{ kind: 'calendar', severity: 'medium', message: 'Known busy time may constrain the requested window.' }]
    : [];
  return strategies.map((strategyTitle, index) => {
    const window = windows[index] || (index === 0 ? windows[0] : null);
    const title = window ? `${window.date} at ${window.start}` : strategyTitle;
    const fit = baseConfidence - index * 0.08 + (window ? 0.08 : 0) + memoryBoost;
    return ({
    id: createId('option'),
    intentId: intent.id,
    title,
    strategy: index === 0 ? 'best-fit' : index === 1 ? 'lowest-friction' : 'clarify-or-fallback',
    rank: index + 1,
    reasoning: window
      ? `This window fits the requested range, required duration, current availability, and known busy time.`
      : index === 0
      ? `Best current fit for the ${intent.category} goal while respecting known constraints${categoryPattern ? ' and a repeated coordination pattern' : ''}.`
      : index === strategies.length - 1 && context.gaps.length
        ? `Reduces risk by resolving ${context.gaps.length} missing context item(s) before commitment.`
        : 'Provides a viable trade-off when the recommended option is unavailable or undesirable.',
    confidence: clampConfidence(fit),
    score: clampConfidence(fit - conflicts.length * (index === 0 ? 0.03 : 0.01)),
    recommendedWindow: window,
    requiredActions: ACTIONS[intent.category] || ACTIONS.general,
    constraintsConsidered: context.constraints.map(constraint => constraint.kind || String(constraint)),
    assumptions: context.gaps.map(gap => `Pending: ${gap}`),
    tradeOffs: {
      benefits: index === 0 ? ['best overall fit', 'respects known priorities'] : ['viable alternative', index === 1 ? 'lower coordination effort' : 'lower commitment risk'],
      costs: [...(index > 0 ? ['not the strongest overall fit'] : []), ...(context.gaps.length ? ['depends on missing context'] : [])]
    },
    conflicts: [...conflicts, ...(context.intelligence?.risks || [])],
    priorityResolution: hardConstraints.length ? 'Hard constraints take precedence; preferences break ties.' : 'Known preferences break ties between feasible plans.',
    evidence: [
      ...(window ? ['available time window', 'no known calendar conflict'] : []),
      ...(context.preferences.length ? ['expressed preferences'] : []),
      ...(categoryPattern ? [`repeated ${intent.classification?.category || intent.category} pattern`] : []),
      ...(context.intelligence?.impactsConsidered || []).map(impact => `${impact} impact considered`)
    ],
    consequences: context.intelligence,
    explanation: `Ranked ${index + 1} using feasibility, known constraints, preferences, memory, and coordination effort.`
  });
  });
}
