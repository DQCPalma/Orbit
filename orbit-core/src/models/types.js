import { randomUUID } from 'node:crypto';

export const COORDINATION_CATEGORIES = Object.freeze([
  'scheduling',
  'family',
  'personal',
  'social',
  'travel',
  'health',
  'focus',
  'work',
  'workforce',
  'general'
]);

export const createId = prefix => `${prefix}_${randomUUID()}`;

export const clampConfidence = value => Math.max(0, Math.min(1, Number(value) || 0));

export function normalizeCoordinateInput(input) {
  if (typeof input === 'string') {
    const text = input.trim();
    if (!text) throw new TypeError('coordinate() requires a non-empty request.');
    return { text, actorId: 'actor_local', requestedMode: 'advise', metadata: {} };
  }

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('coordinate() expects a natural-language string or structured request.');
  }

  const text = String(input.text ?? input.intent ?? input.goal ?? '').trim();
  if (!text) throw new TypeError('A structured coordinate request requires text, intent, or goal.');

  return {
    ...input,
    text,
    actorId: String(input.actorId || 'actor_local'),
    requestedMode: input.requestedMode || 'advise',
    metadata: input.metadata && typeof input.metadata === 'object' ? input.metadata : {}
  };
}

export function assertEngineResult(value, engineName) {
  if (!value || typeof value !== 'object') {
    throw new TypeError(`${engineName} must return an object.`);
  }
  return value;
}
