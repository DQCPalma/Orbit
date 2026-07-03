import { createId } from '../models/types.js';

export function runLearningEngine(intent, decision, plan) {
  const candidates = [
    ...(intent.temporal?.preferredPeriod ? [{ kind: 'time-of-day', value: intent.temporal.preferredPeriod.label }] : []),
    ...(intent.temporal?.durationMinutes ? [{ kind: 'duration', value: intent.temporal.durationMinutes }] : []),
    ...(intent.participants?.length ? [{ kind: 'participants', value: intent.participants }] : [])
  ];
  return {
    id: createId('learning'),
    intentId: intent.id,
    decisionId: decision.id,
    planId: plan.id,
    kind: 'bounded-outcome-learning',
    signals: candidates,
    persistence: 'memory-service',
    commitOn: 'successful-confirmed-execution',
    minimumObservations: 2,
    message: 'Orbit proposes bounded learning signals now and consolidates them only after repeated, successfully executed coordinations.'
  };
}
