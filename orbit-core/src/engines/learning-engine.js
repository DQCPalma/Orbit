import { createId } from '../models/types.js';

export function runLearningEngine(intent, decision, plan) {
  return {
    id: createId('learning'),
    intentId: intent.id,
    decisionId: decision.id,
    planId: plan.id,
    kind: 'prototype-placeholder',
    signals: [],
    persistence: 'none',
    message: 'Capture explicit feedback and execution outcomes after an approved plan runs.'
  };
}
