import { normalizeCoordinateInput, createId, assertEngineResult } from './models/types.js';
import { runIntentEngine } from './engines/intent-engine.js';
import { runContextEngine } from './engines/context-engine.js';
import { runCoordinationEngine } from './engines/coordination-engine.js';
import { runDecisionEngine } from './engines/decision-engine.js';
import { runExecutionEngine } from './engines/execution-engine.js';
import { runLearningEngine } from './engines/learning-engine.js';
import { runResponseEngine } from './engines/response-engine.js';
import { defaultMemoryService } from './memory/memory-service.js';

export function coordinate(input) {
  const request = normalizeCoordinateInput(input);
  const memoryService = request.memoryService || defaultMemoryService;
  const memoryContext = memoryService.context(request.actorId);
  const requestWithMemory = { ...request, context: { ...memoryContext, ...(request.context || {}) } };
  const intent = assertEngineResult(runIntentEngine(requestWithMemory), 'Intent Engine');
  const context = assertEngineResult(runContextEngine(intent, requestWithMemory), 'Context Engine');
  const options = runCoordinationEngine(intent, context);
  if (!Array.isArray(options) || options.length === 0) throw new Error('Coordination Engine must return at least one option.');
  const decision = assertEngineResult(runDecisionEngine(intent, options), 'Decision Engine');
  const plan = assertEngineResult(runExecutionEngine(decision), 'Execution Engine');
  const learningSignal = assertEngineResult(runLearningEngine(intent, decision, plan), 'Learning Engine');
  const responseMessage = assertEngineResult(runResponseEngine(intent, context, decision), 'Response Engine');

  const response = {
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
    response: responseMessage,
    createdAt: new Date().toISOString()
  };
  response.memory = memoryService.remember(request.actorId, response);
  return response;
}
