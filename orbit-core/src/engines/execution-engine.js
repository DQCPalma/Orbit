import { createId } from '../models/types.js';

export function runExecutionEngine(decision) {
  return {
    id: createId('plan'),
    decisionId: decision.id,
    optionId: decision.recommendedOptionId,
    status: 'planned',
    mode: 'dry-run',
    actions: decision.selectedOption.requiredActions.map((title, index) => ({
      id: createId('action'),
      order: index + 1,
      title,
      status: 'planned',
      executor: index === 2 && decision.requiresHumanApproval ? 'human-or-policy' : 'orbit',
      sideEffectExecuted: false
    })),
    notice: 'Prototype only: no external action has been executed.'
  };
}
