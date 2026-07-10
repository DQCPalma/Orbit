import { send, body, allowRequest } from '../http.js';
import { writeAuditLog } from '../data.js';
import { executeCoordinationCalendarAction } from '../coordination.js';
import { coordinationTemplate, publicTemplates } from '../templates.js';
import {
  proposeCandidateWindows, buildCoordination, ownerCoordinationView,
  coordinationDecisions, coordinationDecisionById, decisionOptionById, convergeDecision, allDecisionsClosed,
  groupPreferences, recordCoordinationRelations,
  createCoordinationRecord, listCoordinationRecords, getCoordinationRecord, updateCoordinationRecord,
  sendCoordinationInvite, sendCoordinationReminder, sendCoordinationConfirmation
} from '../coordinations.js';

function coordinationIdFrom(pathname) {
  const parts = pathname.split('/');
  return parts[3] || '';
}

export async function coordinationsRoutes(ctx) {
  const { req, res, url, method, db, userId } = ctx;
  if (!url.pathname.startsWith('/api/coordinations')) return false;

  // GET /api/coordinations/templates — archetype registry for the Studio picker.
  if (method === 'GET' && url.pathname === '/api/coordinations/templates') {
    return send(res, 200, { templates: publicTemplates() });
  }

  // POST /api/coordinations — create from a template + participants, invite.
  if (method === 'POST' && url.pathname === '/api/coordinations') {
    if (!allowRequest(req, 'coordinations-create', 20)) {
      res.setHeader('Retry-After', '60');
      return send(res, 429, { error: 'Too many coordination requests. Please wait a minute and try again.' });
    }
    const input = await body(req);
    const participants = Array.isArray(input.participants) ? input.participants : [];
    if (!participants.some(p => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(p.email || '').trim()))) {
      return send(res, 400, { error: 'Add at least one participant with a valid email address.' });
    }
    const template = coordinationTemplate(input.templateId);
    const category = template?.category || input.category || 'social';
    const deadlineDays = input.deadlineDays || template?.defaultDeadlineDays;
    const durationMinutes = Math.min(480, Math.max(15, Number(input.durationMinutes) || template?.defaultDurationMinutes || 60));

    // The decisions to build: from a multi-decision template, or a single decision.
    const specs = template?.decisions?.length
      ? template.decisions
      : [{ key: 'main', kind: template?.decisionKind || (input.decisionKind === 'choice' ? 'choice' : 'time') }];

    // Phase C: bias any time decision toward what this group has accepted before.
    const emails = participants.map(p => String(p.email || '').trim().toLowerCase()).filter(Boolean);
    const preferences = await groupPreferences(userId, emails, { db });
    const suppliedByKey = new Map((Array.isArray(input.decisions) ? input.decisions : []).map(d => [d.key, d.options]));

    const decisionSpecs = [];
    for (const spec of specs) {
      if (spec.kind === 'choice') {
        const supplied = suppliedByKey.get(spec.key) || (spec.key === 'main' ? input.options : null) || spec.defaultOptions || [];
        const labels = supplied.map(o => (typeof o === 'string' ? o : o.label)).filter(l => String(l ?? '').trim());
        if (labels.length < 2) {
          return send(res, 400, { error: `Add at least two options for "${spec.prompt || 'the choice'}".` });
        }
        decisionSpecs.push({ kind: 'choice', prompt: spec.prompt, options: labels.map(label => ({ label })) });
      } else {
        const windows = proposeCandidateWindows(db, {
          durationMinutes,
          count: Number(input.optionCount) || 3,
          weekdayWeights: preferences.weekdayWeights,
          periodWeights: preferences.periodWeights
        });
        if (!windows.length) {
          return send(res, 422, { error: 'Orbit could not find open windows on your calendar. Add availability or pick times manually.' });
        }
        decisionSpecs.push({ kind: 'time', prompt: spec.prompt, options: windows });
      }
    }

    const coordination = buildCoordination({
      ownerUserId: userId,
      decisions: decisionSpecs,
      intentText: input.intentText || input.goal || '',
      goal: input.goal || template?.label || 'Group plan',
      category,
      timezone: db.availability?.timezone || db.user?.timezone || 'UTC',
      durationMinutes,
      participants,
      deadlineDays
    });
    coordination.ownerName = db.user?.name || 'Your host';

    const ownerName = db.user?.name || 'Your host';
    for (const participant of coordination.participants) {
      const result = await sendCoordinationInvite(coordination, participant, ownerName).catch(error => ({ error: error.message }));
      participant.invitedAt = new Date().toISOString();
      participant.inviteStatus = result?.error ? 'failed' : (result?.skipped ? 'skipped' : 'sent');
    }
    await createCoordinationRecord(coordination, { db });
    await writeAuditLog(userId, 'coordination.created', 'coordination', coordination.id, { participants: coordination.participants.length });
    return send(res, 201, { ...ownerCoordinationView(coordination), relationInsight: preferences.insight });
  }

  // GET /api/coordinations — inbox.
  if (method === 'GET' && url.pathname === '/api/coordinations') {
    const list = await listCoordinationRecords(userId, { db });
    return send(res, 200, { coordinations: list.map(ownerCoordinationView) });
  }

  const id = coordinationIdFrom(url.pathname);
  const action = url.pathname.split('/')[4] || '';

  // GET /api/coordinations/:id
  if (method === 'GET' && id && !action) {
    const coordination = await getCoordinationRecord(id, { db });
    if (!coordination || coordination.ownerUserId !== userId) return send(res, 404, { error: 'Coordination not found.' });
    return send(res, 200, ownerCoordinationView(coordination));
  }

  // POST /api/coordinations/:id/decide — close one decision (or all recommended).
  if (method === 'POST' && id && action === 'decide') {
    const coordination = await getCoordinationRecord(id, { db });
    if (!coordination || coordination.ownerUserId !== userId) return send(res, 404, { error: 'Coordination not found.' });
    if (['scheduled', 'decided', 'cancelled'].includes(coordination.status)) return send(res, 409, { error: 'This coordination is already closed.' });
    const input = await body(req);
    const ownerName = db.user?.name || 'Your host';
    const attendees = coordination.participants.map(p => p.email);

    // Which decisions to close: one targeted decision, or every open one on its recommendation.
    const openDecisions = coordinationDecisions(coordination).filter(d => !d.decision);
    let targets;
    if (input.confirmAllRecommended) {
      targets = openDecisions;
    } else {
      const decision = coordinationDecisionById(coordination, input.decisionId);
      if (!decision || decision.decision) return send(res, 400, { error: 'That decision is not open.' });
      targets = [decision];
    }

    let anyTimeExecuted = false;
    for (const decision of targets) {
      const convergence = convergeDecision(coordination.participants, decision);
      const optionId = input.optionId && (targets.length === 1) ? input.optionId : convergence.recommendedOptionId;
      const option = decisionOptionById(decision, optionId);
      if (!option) return send(res, 400, { error: `Choose an option for "${decision.prompt}".` });

      let executionResult = { provider: 'orbit', saved: true, notificationsSent: false };
      if (decision.kind === 'time' && db.user?.googleCalendarConnected) {
        try {
          executionResult = await executeCoordinationCalendarAction(db, {
            title: coordination.goal,
            timezone: coordination.timezone,
            window: { date: option.date, start: option.start, end: option.end },
            attendees,
            coordinationId: coordination.id
          });
          anyTimeExecuted = true;
        } catch (error) {
          console.error('Coordination execution failed:', error.message);
          return send(res, 502, { error: `Orbit could not create the calendar event: ${error.message}` });
        }
      }
      decision.decision = {
        optionId: option.id,
        label: option.label,
        rationale: (input.optionId && targets.length === 1) ? 'Chosen by the host.' : convergence.rationale,
        decidedBy: userId,
        decidedAt: new Date().toISOString(),
        execution: executionResult
      };
      // Phase C: learn weekday/period from time decisions.
      if (decision.kind === 'time') await recordCoordinationRelations(coordination, option, { db }).catch(error => console.error('Relational memory update failed:', error.message));
    }

    const closed = allDecisionsClosed(coordination);
    if (closed) {
      const scheduled = anyTimeExecuted || coordinationDecisions(coordination).some(d => d.kind === 'time' && d.decision?.execution?.provider === 'google-calendar');
      coordination.status = scheduled ? 'scheduled' : 'decided';
      for (const participant of coordination.participants) {
        await sendCoordinationConfirmation(coordination, participant, ownerName).catch(() => null);
      }
    }
    await updateCoordinationRecord(coordination, { db });
    await writeAuditLog(userId, closed ? `coordination.${coordination.status}` : 'coordination.decision', 'coordination', coordination.id, { closed });
    return send(res, 200, ownerCoordinationView(coordination));
  }

  // POST /api/coordinations/:id/remind — nudge participants who have not responded.
  if (method === 'POST' && id && action === 'remind') {
    const coordination = await getCoordinationRecord(id, { db });
    if (!coordination || coordination.ownerUserId !== userId) return send(res, 404, { error: 'Coordination not found.' });
    const ownerName = db.user?.name || 'Your host';
    let nudged = 0;
    for (const participant of coordination.participants) {
      if (participant.respondedAt) continue;
      await sendCoordinationReminder(coordination, participant, ownerName).catch(() => null);
      participant.remindedAt = new Date().toISOString();
      nudged++;
    }
    await updateCoordinationRecord(coordination, { db });
    return send(res, 200, { nudged, coordination: ownerCoordinationView(coordination) });
  }

  // POST /api/coordinations/:id/cancel
  if (method === 'POST' && id && action === 'cancel') {
    const coordination = await getCoordinationRecord(id, { db });
    if (!coordination || coordination.ownerUserId !== userId) return send(res, 404, { error: 'Coordination not found.' });
    if (coordination.status === 'scheduled') return send(res, 409, { error: 'This coordination is already scheduled. Cancel the calendar event instead.' });
    coordination.status = 'cancelled';
    await updateCoordinationRecord(coordination, { db });
    await writeAuditLog(userId, 'coordination.cancelled', 'coordination', coordination.id, {});
    return send(res, 200, ownerCoordinationView(coordination));
  }

  return false;
}
