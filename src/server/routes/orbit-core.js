import { coordinate, MemoryService, resolveTemporalIntent, completionMessage } from '../../../orbit-core/src/index.js';
import { buildCalendarContext } from '../../../orbit-core/src/context/calendar-context.js';
import { databaseProvider } from '../config.js';
import { signedJsonToken, verifySignedJsonToken } from '../session.js';
import { optionalSupabaseRequest } from '../supabase.js';
import { writeDb } from '../data.js';
import { send, body, allowRequest } from '../http.js';
import { googleFreeBusyContext } from '../google.js';
import {
  orbitTodayContext, coordinationMemoryInsights, coordinationEventTitle,
  coordinationAttendees, executeCoordinationCalendarAction
} from '../coordination.js';

export async function orbitCoreRoutes(ctx) {
  const { req, res, url, method, db, userId, actorUserId } = ctx;
    if (method === 'GET' && url.pathname === '/api/orbit-core/today') {
      return send(res, 200, await orbitTodayContext(db));
    }
  
    if (method === 'POST' && url.pathname === '/api/orbit-core/coordinate') {
      if (!allowRequest(req, 'orbit-core-coordinate', 60)) {
        res.setHeader('Retry-After', '60');
        return send(res, 429, { error: 'Too many coordination requests. Please wait a minute and try again.' });
      }
      const payload = await body(req);
      const originalIntent = String(payload.intent || '').trim();
      const answers = payload.clarificationAnswers && typeof payload.clarificationAnswers === 'object' ? payload.clarificationAnswers : {};
      const answerText = [
        answers.participants ? `with ${String(answers.participants).trim()}` : '',
        answers.time ? String(answers.time).trim() : '',
        answers.timePreference ? String(answers.timePreference).trim() : '',
        answers.duration ? String(answers.duration).trim() : '',
        answers.destination ? `to ${String(answers.destination).trim()}` : ''
      ].filter(Boolean).join(' ');
      const intent = `${originalIntent}${answerText ? ` ${answerText}` : ''}`.trim();
      if (!intent) return send(res, 400, { error: 'Describe what you would like to coordinate.' });
      if (intent.length > 2000) return send(res, 400, { error: 'Keep the coordination request under 2,000 characters.' });
      const persistedMemory = databaseProvider === 'supabase'
        ? await optionalSupabaseRequest('coordination_memory', { query: `?owner_user_id=eq.${userId}&select=*&order=created_at.desc&limit=50` }) || []
        : (db.coordinationMemory || []).filter(item => item.ownerUserId === userId).slice(-50).reverse();
      const patterns = {};
      const preferences = [];
      for (const item of persistedMemory) {
        const category = item.category || 'personal';
        const wasExecuted = (item.execution_status || item.executionStatus) === 'executed';
        patterns[category] = (patterns[category] || 0) + (wasExecuted ? 2 : 1);
        for (const preference of item.preferences || []) if (!preferences.includes(preference)) preferences.push(preference);
      }
      const memoryService = new MemoryService().hydrate(actorUserId || userId, {
        preferences,
        patterns,
        history: persistedMemory.map(item => ({ id: item.coordination_id || item.coordinationId, category: item.category, goal: item.goal, option: item.selected_option || item.selectedOption, executionStatus: item.execution_status || item.executionStatus || 'planned', outcome: item.execution_result || item.executionResult || null, createdAt: item.created_at || item.createdAt }))
      });
      const temporal = resolveTemporalIntent(intent, { timezone: db.availability?.timezone || 'UTC' });
      const localCalendar = buildCalendarContext({
        bookings: db.bookings,
        eventTypes: db.eventTypes,
        availability: db.availability,
        providers: [
          ...(db.user.googleCalendarConnected ? ['google-calendar'] : []),
          ...(db.integrations.some(item => item.id === 'outlook' && item.connected) ? ['microsoft-calendar'] : []),
          'orbit'
        ]
      });
      const liveCalendar = await googleFreeBusyContext(db, temporal);
      localCalendar.busyBlocks = [...localCalendar.busyBlocks, ...liveCalendar.busyBlocks];
      localCalendar.liveStatus = liveCalendar.status;
      localCalendar.fallbackMessage = liveCalendar.error || null;
      const result = coordinate({
        intent,
        actorId: actorUserId || userId,
        participants: answers.participants ? String(answers.participants).split(/\s*(?:,|\band\b)\s*/i).filter(Boolean) : [],
        requestedMode: 'advise',
        memoryService,
        timezone: db.availability?.timezone,
        context: {
          timezone: db.availability?.timezone,
          calendar: localCalendar
        }
      });
      result.originalIntent = originalIntent;
      result.clarification = {
        required: result.intent.missingInformation.length > 0,
        questions: result.intent.missingInformation.slice(0, 3)
      };
      result.memory.insights = coordinationMemoryInsights(persistedMemory, result.intent.classification?.domain || result.intent.category);
      if (result.clarification.required) result.status = 'needs-clarification';
      const selectedWindow = result.decision?.selectedOption?.recommendedWindow;
      const category = result.intent.classification?.domain || result.intent.category;
      const executableCalendarDomain = ['focus', 'scheduling', 'health', 'social', 'family', 'work'].includes(category);
      if (!result.clarification.required && executableCalendarDomain && selectedWindow?.date && selectedWindow?.start && selectedWindow?.end) {
        const executionPayload = {
          purpose: 'coordination-execution',
          coordinationId: result.id,
          ownerUserId: userId,
          category,
          title: coordinationEventTitle(category, result.intent.goal),
          timezone: result.context.timezone || db.availability?.timezone || 'UTC',
          window: { date: selectedWindow.date, start: selectedWindow.start, end: selectedWindow.end },
          attendees: coordinationAttendees(intent),
          exp: Math.floor(Date.now() / 1000) + 15 * 60
        };
        result.execution = {
          available: true,
          action: db.user.googleCalendarConnected ? 'Create this calendar commitment' : 'Save this coordination result',
          requiresConfirmation: true,
          provider: db.user.googleCalendarConnected ? 'google-calendar' : 'orbit',
          warning: result.context.intelligence?.risks?.find(risk => risk.severity === 'high')?.message || '',
          window: executionPayload.window,
          token: signedJsonToken(executionPayload)
        };
      } else {
        result.execution = { available: false, requiresConfirmation: true, reason: result.clarification.required ? 'Clarification is required first.' : 'No executable time window is available yet.' };
      }
      const memoryRow = {
        coordination_id: result.id,
        owner_user_id: userId,
        category: result.intent.classification?.category || result.intent.category,
        goal: result.intent.goal,
        selected_option: result.decision.selectedOption.title,
        preferences: result.intent.preferences.map(item => item.value || String(item)),
        coordination_context: {
          window: selectedWindow || null,
          timezone: result.context.timezone || db.availability?.timezone || 'UTC',
          timePreference: result.intent.temporal?.preferredPeriod?.label || null,
          participants: result.intent.participants
        },
        created_at: result.createdAt
      };
      if (!result.clarification.required && databaseProvider === 'supabase') {
        await optionalSupabaseRequest('coordination_memory', { method: 'POST', body: memoryRow });
      } else if (!result.clarification.required) {
        db.coordinationMemory ||= [];
        db.coordinationMemory.push({ coordinationId: memoryRow.coordination_id, ownerUserId: userId, category: memoryRow.category, goal: memoryRow.goal, selectedOption: memoryRow.selected_option, preferences: memoryRow.preferences, coordinationContext: memoryRow.coordination_context, createdAt: memoryRow.created_at });
        db.coordinationMemory = db.coordinationMemory.slice(-250);
        await writeDb(db);
      }
      return send(res, 200, result);
    }
  
    if (method === 'POST' && url.pathname === '/api/orbit-core/execute') {
      if (!allowRequest(req, 'orbit-core-execute', 30)) {
        res.setHeader('Retry-After', '60');
        return send(res, 429, { error: 'Too many execution requests. Please wait a minute and try again.' });
      }
      const input = await body(req);
      if (input.confirmed !== true) return send(res, 400, { error: 'Explicit confirmation is required before Orbit can take this action.' });
      const execution = verifySignedJsonToken(input.executionToken);
      if (!execution || execution.purpose !== 'coordination-execution' || execution.ownerUserId !== userId) {
        return send(res, 400, { error: 'This confirmation has expired or is not valid. Build the plan again.' });
      }
  
      let memory;
      if (databaseProvider === 'supabase') {
        memory = (await optionalSupabaseRequest('coordination_memory', { query: `?coordination_id=eq.${encodeURIComponent(execution.coordinationId)}&owner_user_id=eq.${userId}&select=*&limit=1` }) || [])[0];
      } else {
        memory = (db.coordinationMemory || []).find(item => item.coordinationId === execution.coordinationId && item.ownerUserId === userId);
      }
      if (!memory) return send(res, 404, { error: 'This coordination plan is no longer available. Build it again.' });
      const previousResult = memory.execution_result || memory.executionResult;
      if ((memory.execution_status || memory.executionStatus) === 'executed' && previousResult) {
        return send(res, 200, { status: 'executed', result: previousResult, message: completionMessage(execution), learned: true, idempotent: true });
      }
  
      try {
        const result = db.user.googleCalendarConnected
          ? await executeCoordinationCalendarAction(db, execution)
          : { provider: 'orbit', saved: true, notificationsSent: false };
        const executedAt = new Date().toISOString();
        const executionResult = { ...result, action: execution.title, window: execution.window, executedAt };
        if (databaseProvider === 'supabase') {
          await optionalSupabaseRequest('coordination_memory', {
            method: 'PATCH',
            query: `?coordination_id=eq.${encodeURIComponent(execution.coordinationId)}&owner_user_id=eq.${userId}`,
            body: { execution_status: 'executed', execution_result: executionResult, updated_at: executedAt }
          });
        } else {
          memory.executionStatus = 'executed';
          memory.executionResult = executionResult;
          memory.updatedAt = executedAt;
          db.coordinationExecutions ||= [];
          db.coordinationExecutions.push({ coordinationId: execution.coordinationId, ownerUserId: userId, ...executionResult });
          db.coordinationExecutions = db.coordinationExecutions.slice(-250);
          await writeDb(db);
        }
        return send(res, 200, { status: 'executed', result: executionResult, message: completionMessage(execution), learned: true, idempotent: false });
      } catch (error) {
        console.error('Orbit Core execution failed:', error.message);
        return send(res, 502, { error: `Orbit could not complete the approved action: ${error.message}` });
      }
    }
  
}
