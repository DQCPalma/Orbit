import assert from 'node:assert/strict';
import { coordinate, COORDINATION_CATEGORIES, MemoryService, buildCalendarContext, DeterministicReasoner, OpenAIReasoner, reasonWithFallback, executeConfirmedPlan } from '../orbit-core/src/index.js';
import { EXAMPLES, runExamples } from '../orbit-core/src/examples/run-examples.js';

const response = coordinate('Schedule a 30 minute meeting with Ana next week.');
assert.equal(response.status, 'planned');
assert.equal(response.intent.category, 'scheduling');
assert.equal(response.intent.classification.category, 'scheduling');
assert.equal(response.intent.entities.duration, '30 minute');
assert.equal(response.intent.missingInformation.length, 0);
assert.ok(response.intent.explanation);
assert.ok(response.intent.confidence > 0 && response.intent.confidence <= 1);
assert.equal(response.intent.goal, 'Schedule a 30 minute meeting with Ana next week');
assert.deepEqual(response.intent.participants, ['Ana']);
assert.ok(response.intent.timeHints.includes('30 minute'));
assert.ok(response.intent.timeHints.includes('next week'));
assert.ok(response.options.length >= 1);
assert.deepEqual(response.options.map(option => option.rank), [1, 2, 3]);
assert.equal(response.options[0].strategy, 'best-fit');
assert.ok(response.options[0].tradeOffs.benefits.length);
assert.ok(response.options[0].priorityResolution);
assert.equal(response.decision.alternatives.length, 2);
assert.ok(response.decision.recommendedOptionId);
assert.ok(response.decision.explanation);
assert.ok(response.recommendedPlan.actions.length >= 1);
assert.equal(response.recommendedPlan.mode, 'dry-run');
assert.equal(response.recommendedPlan.actions.every(action => action.sideEffectExecuted === false), true);
assert.equal(response.recommendedPlan.confirmation.status, 'pending');
assert.equal(response.learningSignal.persistence, 'memory-service');
assert.equal(response.learningSignal.commitOn, 'successful-confirmed-execution');
assert.equal(response.learningSignal.minimumObservations, 2);
assert.equal(response.response.status, 'ready-for-confirmation');
assert.match(response.response.answer, /practical time/);
assert.deepEqual(response.context.providers, ['time', 'timezone', 'calendar', 'location', 'history', 'preferences']);
assert.equal(response.context.timezone.timezone, 'UTC');
assert.equal(response.context.calendar.mode, 'mock');

const structured = coordinate({
  goal: 'Organise dinner with Ana and Bruno next Friday evening.',
  actorId: 'actor_test',
  constraints: [{ kind: 'budget', value: '€150', strength: 'hard' }],
  preferences: [{ kind: 'venue', value: 'quiet', weight: 0.8 }]
});
assert.equal(structured.intent.actorId, 'actor_test');
assert.equal(structured.intent.category, 'social');
assert.equal(structured.intent.classification.category, 'personal');
assert.deepEqual(structured.intent.participants, ['Ana', 'Bruno']);
assert.ok(structured.context.constraints.some(constraint => constraint.kind === 'budget'));

const family = coordinate('Plan a family day with my child next month near Lisbon.');
assert.equal(family.intent.category, 'family');
assert.equal(family.intent.classification.category, 'family');
assert.equal(family.intent.entities.location, 'Lisbon');

const incomplete = coordinate('Plan a family dinner.');
assert.ok(incomplete.intent.missingInformation.some(item => item.field === 'time'));
const socialClarification = coordinate('Dinner with friends next week.');
assert.deepEqual(socialClarification.intent.missingInformation.map(item => item.field), ['participants', 'timePreference']);
assert.match(socialClarification.intent.missingInformation[0].question, /Which friends/);
const focusClarification = coordinate('Find focus time tomorrow.');
assert.ok(focusClarification.intent.missingInformation.some(item => item.field === 'duration'));
assert.deepEqual(focusClarification.intent.missingInformation.find(item => item.field === 'duration').options, ['30 minutes', '1 hour', '2 hours']);

const familyCoordination = coordinate('Coordinate school pickup for my children tomorrow afternoon.');
assert.equal(familyCoordination.intent.category, 'family');
assert.equal(familyCoordination.context.intelligence.type, 'family-logistics');
assert.match(familyCoordination.response.answer, /family plan/);
assert.ok(familyCoordination.context.intelligence.impactsConsidered.includes('care coverage'));
assert.ok(familyCoordination.context.intelligence.risks.some(risk => risk.kind === 'care-coverage'));

const workCoordination = coordinate('Protect two hours for the project deadline tomorrow morning.');
assert.equal(workCoordination.intent.category, 'work');
assert.ok(workCoordination.context.intelligence.impactsConsidered.includes('context switching'));

const travelCoordination = coordinate('Plan a flight to Paris in August with Ana and Bruno, including a layover.');
assert.equal(travelCoordination.intent.category, 'travel');
assert.equal(travelCoordination.context.intelligence.type, 'door-to-door-travel');
assert.match(travelCoordination.response.answer, /door-to-door travel plan/);
assert.ok(travelCoordination.context.intelligence.risks.some(risk => risk.kind === 'connection-risk'));

const pilotCoordination = coordinate('Coordinate my pilot standby roster next week with a night duty and commute.');
assert.equal(pilotCoordination.intent.category, 'workforce');
assert.equal(pilotCoordination.context.intelligence.type, 'aviation-operations');
assert.match(pilotCoordination.response.answer, /operational coordination plan/);
assert.equal(pilotCoordination.context.intelligence.authority, 'explicit-human-confirmation');
assert.ok(pilotCoordination.context.intelligence.risks.some(risk => risk.kind === 'fatigue-review'));

const contextual = coordinate({
  intent: 'Find focus time tomorrow',
  timezone: 'Europe/Lisbon',
  context: { busyBlocks: [{ start: '10:00', end: '11:00' }], location: 'Lisbon', history: [{ category: 'focus' }], savedPreferences: ['morning'] }
});
assert.equal(contextual.context.timezone.timezone, 'Europe/Lisbon');
assert.equal(contextual.context.calendar.busyBlocks.length, 1);
assert.equal(contextual.options[0].conflicts[0].kind, 'calendar');
assert.equal(contextual.context.history.coordinations.length, 1);

const memoryService = new MemoryService();
const rememberedFirst = coordinate({ intent: 'Plan dinner tomorrow evening', actorId: 'memory_user', memoryService });
const rememberedSecond = coordinate({ intent: 'Plan lunch next week', actorId: 'memory_user', memoryService });
assert.equal(rememberedFirst.memory.history.length, 1);
assert.equal(rememberedSecond.context.history.coordinations.length, 1);
assert.equal(rememberedSecond.memory.history.length, 2);
assert.ok(rememberedSecond.memory.patterns.some(pattern => pattern.count >= 2));
const hydratedMemory = new MemoryService().hydrate('memory_user', { preferences: ['morning'], patterns: { personal: 3 }, history: [{ id: 'old', category: 'personal', goal: 'Focus', option: 'Morning', createdAt: '2026-07-01' }] });
const hydratedResult = coordinate({ intent: 'Find focus time tomorrow', actorId: 'memory_user', memoryService: hydratedMemory });
assert.equal(hydratedResult.context.history.coordinations[0].goal, 'Focus');
assert.ok(hydratedResult.memory.patterns.find(pattern => pattern.category === 'personal').count >= 4);

const realCalendar = buildCalendarContext({
  bookings: [{ id: 'booking_1', eventTypeId: 'meeting', date: '2026-07-06', time: '10:00', status: 'upcoming', googleCalendarEventId: 'google_1' }],
  eventTypes: [{ id: 'meeting', duration: 45 }],
  availability: { timezone: 'Europe/Lisbon', weekly: [{ day: 1, enabled: true }] },
  providers: ['google-calendar']
});
assert.equal(realCalendar.mode, 'read-only');
assert.equal(realCalendar.events[0].durationMinutes, 45);
assert.equal(realCalendar.busyBlocks[0].source, 'google-calendar');
assert.equal(realCalendar.timezone, 'Europe/Lisbon');

const deterministicReasoning = await reasonWithFallback({ intent: response.intent, options: response.options });
assert.equal(deterministicReasoning.provider, 'deterministic');
assert.equal(deterministicReasoning.fallback, true);
assert.equal(deterministicReasoning.advisoryOnly, true);
const failingProvider = new OpenAIReasoner({ apiKey: 'test', fetchImpl: async () => ({ ok: false, status: 503 }) });
const fallbackReasoning = await reasonWithFallback({ intent: response.intent, options: response.options }, [failingProvider], new DeterministicReasoner());
assert.equal(fallbackReasoning.provider, 'deterministic');
assert.equal(fallbackReasoning.failures[0].provider, 'openai');

const temporal = coordinate({ intent: 'Find two hours of focus time tomorrow morning', timezone: 'Europe/Lisbon', context: { now: '2026-07-03T09:00:00.000Z', calendar: { availability: { weekly: [{ day: 6, enabled: true, ranges: [['08:00', '13:00']] }] }, busyBlocks: [{ date: '2026-07-04', start: '08:00', durationMinutes: 60 }] } } });
assert.deepEqual(temporal.intent.temporal.range, { start: '2026-07-04', end: '2026-07-04' });
assert.equal(temporal.intent.temporal.durationMinutes, 120);
assert.equal(temporal.intent.temporal.preferredPeriod.label, 'morning');
assert.equal(temporal.context.feasibleWindows[0].start, '09:00');
assert.equal(temporal.options[0].recommendedWindow.start, '09:00');
assert.match(temporal.response.answer, /I found a 2-hour window on 2026-07-04 from 09:00 to 11:00/);
assert.ok(temporal.options[0].evidence.includes('no known calendar conflict'));
assert.match(temporal.decision.explanation, /currently free/);

const blockedExecution = await executeConfirmedPlan(response.recommendedPlan);
assert.equal(blockedExecution.status, 'confirmation-required');
let calendarWrites = 0;
const confirmedExecution = await executeConfirmedPlan(response.recommendedPlan, { confirmed: true, adapters: { 'calendar.create': async () => { calendarWrites += 1; return { id: 'calendar_event' }; } } });
assert.equal(confirmedExecution.status, 'executed');
assert.equal(calendarWrites, 1);

assert.throws(() => coordinate(''), /non-empty request/);
assert.throws(() => coordinate({}), /requires text, intent, or goal/);

const examples = runExamples();
assert.equal(examples.length, EXAMPLES.length);
assert.equal(examples.length, 6);
for (const example of examples) {
  assert.ok(COORDINATION_CATEGORIES.includes(example.result.intent.category));
  assert.ok(example.result.options.length >= 2);
  assert.ok(example.result.recommendedPlan.actions.length >= 1);
}

assert.deepEqual(
  examples.map(example => example.result.intent.category),
  ['scheduling', 'social', 'travel', 'health', 'focus', 'workforce']
);

console.log('Orbit Core tests passed: input normalization, intent extraction, options, decisions, dry-run plans, and six domains.');
