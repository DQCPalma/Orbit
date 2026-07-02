import assert from 'node:assert/strict';
import { coordinate, COORDINATION_CATEGORIES } from '../orbit-core/src/index.js';
import { EXAMPLES, runExamples } from '../orbit-core/src/examples/run-examples.js';

const response = coordinate('Schedule a 30 minute meeting with Ana next week.');
assert.equal(response.status, 'planned');
assert.equal(response.intent.category, 'scheduling');
assert.equal(response.intent.goal, 'Schedule a 30 minute meeting with Ana next week');
assert.deepEqual(response.intent.participants, ['Ana']);
assert.ok(response.intent.timeHints.includes('30 minute'));
assert.ok(response.intent.timeHints.includes('next week'));
assert.ok(response.options.length >= 1);
assert.ok(response.decision.recommendedOptionId);
assert.ok(response.decision.explanation);
assert.ok(response.recommendedPlan.actions.length >= 1);
assert.equal(response.recommendedPlan.mode, 'dry-run');
assert.equal(response.recommendedPlan.actions.every(action => action.sideEffectExecuted === false), true);
assert.equal(response.learningSignal.persistence, 'none');

const structured = coordinate({
  goal: 'Organise dinner with Ana and Bruno next Friday evening.',
  actorId: 'actor_test',
  constraints: [{ kind: 'budget', value: '€150', strength: 'hard' }],
  preferences: [{ kind: 'venue', value: 'quiet', weight: 0.8 }]
});
assert.equal(structured.intent.actorId, 'actor_test');
assert.equal(structured.intent.category, 'social');
assert.deepEqual(structured.intent.participants, ['Ana', 'Bruno']);
assert.ok(structured.context.constraints.some(constraint => constraint.kind === 'budget'));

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
