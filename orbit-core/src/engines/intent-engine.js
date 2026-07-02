import { clampConfidence, createId } from '../models/types.js';

const CATEGORY_RULES = [
  ['health', /\b(pediatric|paediatric|doctor|clinic|appointment|medical|health)\b/i],
  ['workforce', /\b(pilot|roster|shift|crew|coverage|duty)\b/i],
  ['travel', /\b(holiday|vacation|trip|travel|flight|hotel)\b/i],
  ['focus', /\b(focus|deep work|uninterrupted|protect time)\b/i],
  ['social', /\b(dinner|lunch|friends|restaurant|party)\b/i],
  ['scheduling', /\b(meeting|meet|call|schedule|calendar)\b/i]
];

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
  const withMatch = text.match(/\bwith\s+([^,.]+?)(?:\s+(?:today|tomorrow|this|next|before|by|at|in)\b|$)/i);
  if (withMatch) {
    withMatch[1].split(/\s*(?:,|\band\b)\s*/i).filter(Boolean).forEach(name => participants.add(name.trim()));
  }
  if (/\bmy child\b/i.test(text)) participants.add('my child');
  const countMatch = text.match(/\b(?:for|with)\s+(\d+)\s+(friends|people|pilots|guests)\b/i);
  if (countMatch) participants.add(`${countMatch[1]} ${countMatch[2].toLowerCase()}`);
  return [...participants];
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
  const participants = extractParticipants(request.text, request.participants || []);
  const extractedSignals = Number(category !== 'general') + Number(participants.length > 0) + Number(timeHints.length > 0);

  return {
    id: createId('intent'),
    category,
    goal: request.text.replace(/[.!?]+$/, ''),
    actorId: request.actorId,
    participants,
    timeHints,
    constraints: [...(request.constraints || []), ...constraints],
    preferences: [...(request.preferences || []), ...preferences],
    ambiguity: [
      ...(participants.length ? [] : ['Participants are not explicit.']),
      ...(timeHints.length ? [] : ['Timing is not explicit.'])
    ],
    confidence: clampConfidence(0.55 + extractedSignals * 0.12),
    source: 'deterministic-rules',
    createdAt: new Date().toISOString()
  };
}
