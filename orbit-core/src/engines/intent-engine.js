import { clampConfidence, createId } from '../models/types.js';
import { resolveTemporalIntent } from '../time/temporal-engine.js';

const CATEGORY_RULES = [
  ['health', /\b(pediatric|paediatric|doctor|clinic|appointment|medical|health)\b/i],
  ['workforce', /\b(pilot|roster|shift|crew|coverage|duty)\b/i],
  ['travel', /\b(holiday|vacation|trip|travel|flight|hotel)\b/i],
  ['family', /\b(family|children|child|school|household|parents?|grandparents?|babysitter|birthday|pickup|pick up|drop[- ]?off)\b/i],
  ['focus', /\b(focus|deep work|uninterrupted|protect time)\b/i],
  ['work', /\b(project|deadline|deliverable|workshop|decision|client work|context switch|workday)\b/i],
  ['social', /\b(dinner|lunch|friends|restaurant|party)\b/i],
  ['scheduling', /\b(meeting|meet|call|schedule|calendar)\b/i]
];

const PRIMARY_CATEGORY = {
  scheduling: 'scheduling', workforce: 'scheduling', work: 'work', family: 'family', travel: 'travel',
  health: 'health', focus: 'personal', social: 'personal', general: 'personal'
};

const TIME_RULES = [
  /\b(today|tomorrow|tonight)\b/gi,
  /\b(this|next)\s+(week|month|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi,
  /\b(before|by|after)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/gi,
  /\b\d+\s*(?:minutes?|mins?|hours?|hrs?|days?|weeks?)\b/gi
];

const CONSTRAINT_RULES = [
  ['budget', /\b(?:under|maximum|max|budget)\s*(?:of\s*)?[€$£]?\s*\d+/i],
  ['deadline', /\b(?:before|by|this week|next week|this month)\b/i],
  ['duration', /\b\d+\s*(?:minutes?|mins?|hours?|hrs?|days?|weeks?)\b/i],
  ['location', /\b(?:in|near|from)\s+[A-Z][\p{L}-]+/u],
  ['coverage', /\b(?:every|all)\s+(?:flight|shift|participant|person)|\bcovered\b/i],
  ['eligibility', /\b(?:qualified|eligible|certified|pediatric|paediatric)\b/i]
];

const PREFERENCE_RULES = [
  ['time-of-day', /\b(morning|afternoon|evening|night)\b/i],
  ['quality', /\b(quiet|beach|direct|uninterrupted|nearby)\b/i],
  ['avoidance', /\b(?:avoid|no|without)\s+[^,.]+/i]
];

function collectMatches(text, patterns) {
  const values = [];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) values.push(match[0]);
  }
  return [...new Set(values.map(value => value.trim()))];
}

function extractParticipants(text, structuredParticipants = []) {
  const participants = new Set(structuredParticipants.map(String));
  const withMatch = text.match(/\bwith\s+([^,.]+?)(?=,|\.|$|\s+(?:today|tomorrow|this|next|before|by|at|in)\b)/i);
  if (withMatch) {
    withMatch[1].split(/\s*(?:,|\band\b)\s*/i).filter(Boolean).forEach(name => participants.add(name.trim()));
  }
  if (/\bmy child\b/i.test(text)) participants.add('my child');
  for (const relation of ['children', 'family', 'parents', 'grandparents', 'babysitter']) {
    if (new RegExp(`\\b${relation}\\b`, 'i').test(text)) participants.add(relation);
  }
  const countMatch = text.match(/\b(?:for|with)\s+(\d+)\s+(friends|people|pilots|guests)\b/i);
  if (countMatch) participants.add(`${countMatch[1]} ${countMatch[2].toLowerCase()}`);
  return [...participants];
}

function extractEntities(text, participants, timeHints) {
  const duration = text.match(/\b\d+\s*(?:minutes?|mins?|hours?|hrs?|days?|weeks?)\b/i)?.[0] || null;
  const budget = text.match(/\b(?:under|maximum|max|budget)\s*(?:of\s*)?[€$£]?\s*\d+/i)?.[0] || null;
  const location = text.match(/\b(?:in|near|from)\s+([A-Z][\p{L}-]+)/u)?.[1] || null;
  return { participants, time: timeHints, duration, budget, location };
}

export function runIntentEngine(request) {
  const category = CATEGORY_RULES.find(([, pattern]) => pattern.test(request.text))?.[0] || 'general';
  const timeHints = collectMatches(request.text, TIME_RULES);
  const constraints = CONSTRAINT_RULES
    .filter(([, pattern]) => pattern.test(request.text))
    .map(([kind, pattern]) => ({ kind, value: request.text.match(pattern)?.[0] || kind, strength: 'hard' }));
  const preferences = PREFERENCE_RULES
    .filter(([, pattern]) => pattern.test(request.text))
    .map(([kind, pattern]) => ({ kind, value: request.text.match(pattern)?.[0] || kind, weight: 0.6 }));
  const extractedParticipants = extractParticipants(request.text, request.participants || []);
  const hasSpecificParticipants = extractedParticipants.some(participant => !/^(friends|family|team|colleagues|people)$/i.test(participant));
  const participants = hasSpecificParticipants
    ? extractedParticipants.filter(participant => !/^(friends|family|team|colleagues|people)$/i.test(participant))
    : extractedParticipants;
  const extractedSignals = Number(category !== 'general') + Number(participants.length > 0) + Number(timeHints.length > 0);
  const temporal = resolveTemporalIntent(request.text, { now: request.context?.now, timezone: request.context?.timezone || request.timezone || 'UTC' });
  const genericParticipants = participants.length > 0 && participants.every(participant => /^(friends|family|team|colleagues|people)$/i.test(participant));
  const broadTimeRange = ['week', 'month'].includes(temporal.precision) && !temporal.preferredPeriod;
  const missingInformation = [
    ...(participants.length && !genericParticipants || ['focus', 'personal', 'work'].includes(category) ? [] : [{ field: 'participants', question: category === 'social' ? 'Which friends should be involved?' : category === 'travel' ? 'Who is travelling?' : category === 'family' ? 'Who in the family needs to be included?' : 'Who should be involved?' }]),
    ...(timeHints.length || temporal.resolved ? [] : [{ field: 'time', question: 'When should this happen?' }]),
    ...(broadTimeRange && category === 'social' ? [{ field: 'timePreference', question: 'Do you prefer a weekday evening or the weekend?', options: ['Weekday evening', 'Weekend'] }] : []),
    ...(category === 'focus' && !temporal.durationMinutes ? [{ field: 'duration', question: 'How much uninterrupted time do you need?', options: ['30 minutes', '1 hour', '2 hours'] }] : []),
    ...(category === 'travel' && !request.text.match(/\b(?:to|in)\s+[A-Z][\p{L}-]+/u) ? [{ field: 'destination', question: 'Where would you like to go?' }] : [])
  ].slice(0, 3);
  const confidence = clampConfidence(0.55 + extractedSignals * 0.12 - missingInformation.length * 0.04);
  const entities = extractEntities(request.text, participants, timeHints);

  return {
    id: createId('intent'),
    category,
    classification: { category: PRIMARY_CATEGORY[category], domain: category },
    goal: request.text.replace(/[.!?]+$/, ''),
    actorId: request.actorId,
    participants,
    timeHints,
    constraints: [...(request.constraints || []), ...constraints],
    preferences: [...(request.preferences || []), ...preferences],
    entities,
    temporal,
    missingInformation,
    ambiguity: missingInformation.map(item => item.question),
    confidence,
    explanation: `Orbit classified this as ${PRIMARY_CATEGORY[category]} coordination${category !== PRIMARY_CATEGORY[category] ? ` (${category})` : ''} from the stated goal${timeHints.length ? ', timing' : ''}${participants.length ? ', and participants' : ''}.`,
    source: 'deterministic-rules',
    createdAt: new Date().toISOString()
  };
}
