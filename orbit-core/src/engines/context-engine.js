import { createId } from '../models/types.js';
import { collectContext, defaultContextProviders } from '../context/context-providers.js';
import { findFeasibleWindows } from '../time/temporal-engine.js';
import { buildDomainIntelligence } from '../intelligence/domain-intelligence.js';

const MOCK_RESOURCES = {
  scheduling: ['calendar availability', 'meeting location'],
  family: ['family availability', 'shared responsibilities'],
  personal: ['personal availability', 'personal commitments'],
  social: ['participant availability', 'venue availability'],
  travel: ['transport options', 'accommodation options'],
  health: ['guardian authority', 'clinic availability'],
  focus: ['personal calendar', 'focus block'],
  work: ['work calendar', 'project commitments', 'focus capacity'],
  workforce: ['qualified participants', 'roster slots'],
  general: ['participant availability']
};

export function runContextEngine(intent, request) {
  const supplied = request.context && typeof request.context === 'object' ? request.context : {};
  const providers = request.contextProviders || defaultContextProviders;
  const providerContext = collectContext(providers, { intent, request });
  const context = {
    id: createId('context'),
    revision: 1,
    intentId: intent.id,
    source: 'provider-context',
    providers: providers.map(provider => provider.id),
    time: { ...providerContext.time, hints: intent.timeHints },
    timezone: providerContext.timezone,
    calendar: providerContext.calendar,
    feasibleWindows: findFeasibleWindows(intent.temporal, providerContext.calendar),
    location: providerContext.location,
    history: providerContext.history,
    preferenceContext: providerContext.preferences,
    actor: { id: intent.actorId, authority: request.authority || 'recommend-only' },
    participants: intent.participants.map((name, index) => ({ id: `participant_${index + 1}`, name, availability: 'unknown' })),
    timeHints: intent.timeHints,
    constraints: intent.constraints,
    preferences: intent.preferences,
    resources: supplied.resources || MOCK_RESOURCES[intent.category] || MOCK_RESOURCES.general,
    facts: supplied.facts || [],
    gaps: intent.ambiguity,
    assembledAt: new Date().toISOString()
  };
  context.intelligence = buildDomainIntelligence(intent, context);
  return context;
}
