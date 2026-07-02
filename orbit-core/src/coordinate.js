import { normalizeCoordinateInput, createId, assertEngineResult } from './models/types.js';
import { runIntentEngine } from './engines/intent-engine.js';
import { runContextEngine } from './engines/context-engine.js';
import { runCoordinationEngine } from './engines/coordination-engine.js';
import { runDecisionEngine } from './engines/decision-engine.js';
import { runExecutionEngine } from './engines/execution-engine.js';
import { runLearningEngine } from './engines/learning-engine.js';

export function coordinate(input) {
  const request = normalizeCoordinateInput(input);
  const intent = assertEngineResult(runIntentEngine(request), 'Intent Engine');
  const context = assertEngineResult(runContextEngine(intent, request), 'Context Engine');
  const options = runCoordinationEngine(intent, context);
  if (!Array.isArray(options) || options.length === 0) throw new Error('Coordination Engine must return at least one option.');
  const decision = assertEngineResult(runDecisionEngine(intent, options), 'Decision Engine');
  const plan = assertEngineResult(runExecutionEngine(decision), 'Execution Engine');
  const learningSignal = assertEngineResult(runLearningEngine(intent, decision, plan), 'Learning Engine');

  return {
    id: createId('coordination'),
    status: 'planned',
    request: {
      text: request.text,
      actorId: request.actorId,
      requestedMode: request.requestedMode
    },
    intent,
    context,
    options,
    decision,
    recommendedPlan: plan,
    learningSignal,
    createdAt: new Date().toISOString()
  };
}
