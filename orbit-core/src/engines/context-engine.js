import { createId } from '../models/types.js';

const MOCK_RESOURCES = {
  scheduling: ['calendar availability', 'meeting location'],
  family: ['family availability', 'shared responsibilities'],
  personal: ['personal availability', 'personal commitments'],
  social: ['participant availability', 'venue availability'],
  travel: ['transport options', 'accommodation options'],
  health: ['guardian authority', 'clinic availability'],
  focus: ['personal calendar', 'focus block'],
  workforce: ['qualified participants', 'roster slots'],
  general: ['participant availability']
};

export function runContextEngine(intent, request) {
  const supplied = request.context && typeof request.context === 'object' ? request.context : {};
  return {
    id: createId('context'),
    revision: 1,
    intentId: intent.id,
    source: 'mock-context',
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
}
