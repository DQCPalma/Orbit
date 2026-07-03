import { createId } from '../models/types.js';
import { createExecutionPlan } from '../execution/execution-service.js';

export function runExecutionEngine(decision) {
  const safePlan = createExecutionPlan(decision);
  return {
    id: createId('plan'),
    decisionId: decision.id,
    optionId: decision.recommendedOptionId,
    status: 'planned',
    mode: 'dry-run',
    actions: safePlan.actions.map(action => ({ ...action, id: createId('action'), executor: action.order === 3 && decision.requiresHumanApproval ? 'human-or-policy' : 'orbit' })),
    confirmation: safePlan.confirmation,
    drafts: safePlan.drafts,
    notice: 'No external action is executed until the user confirms the plan.'
  };
}
