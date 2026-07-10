import crypto from 'node:crypto';
import { appUrl, sessionSecret, databaseProvider } from './config.js';
import { minutes, hhmm, addDays, zonedDateTimeToUtc, formatBookingDateTime } from './time.js';
import { readDb, writeDb } from './data.js';
import { supabaseRequest, optionalSupabaseRequest } from './supabase.js';
import {
  escapeEmailHtml, emailLayout, emailSummary, emailActionLink, sendEmail
} from './email.js';

// A coordination moves through: collecting -> ready -> decided -> scheduled,
// or the terminal branches expired / cancelled. See RFC-001.
export const COORDINATION_STATES = ['collecting', 'ready', 'decided', 'scheduled', 'expired', 'cancelled'];
const DEFAULT_DEADLINE_DAYS = 5;
const PROPOSAL_HORIZON_DAYS = 14;

// A participant's tokenized link uses the same HMAC pattern as bookingManageToken:
// only someone holding the emailed link can view or respond, no account required.
export function coordinationParticipantToken(coordinationId, participantId) {
  return crypto
    .createHmac('sha256', sessionSecret)
    .update(`coordination:${coordinationId}:${participantId}`)
    .digest('hex')
    .slice(0, 32);
}

export function coordinationParticipantLink(coordination, participant) {
  const token = coordinationParticipantToken(coordination.id, participant.id);
  return `${appUrl}/coordination.html?id=${coordination.id}&p=${participant.id}&token=${token}`;
}

function timeLabel(date, start, end) {
  const day = new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  return `${day}, ${start}–${end}`;
}

export const PERIODS = ['morning', 'afternoon', 'evening'];
export function periodOfMinutes(t) {
  if (t < 12 * 60) return 'morning';
  if (t < 17 * 60) return 'afternoon';
  return 'evening';
}

// Deterministically propose concrete candidate windows from the owner's weekly
// availability minus existing bookings, over the coming days. Provider-agnostic:
// operates only on the db object, mirroring availableSlots' free-window logic.
// Phase C: optional weekday/period weights (from relational memory) bias which
// free days and times are surfaced, without ever proposing a busy slot.
export function proposeCandidateWindows(db, { durationMinutes = 60, count = 3, fromDate, weekdayWeights = {}, periodWeights = {} } = {}) {
  const weekly = db.availability?.weekly || [];
  const overrides = db.availability?.overrides || db.settings?.dateOverrides || [];
  const bufferBefore = Number(db.availability?.rules?.bufferBefore || 0);
  const bufferAfter = Number(db.availability?.rules?.bufferAfter || 0);
  const durationByType = new Map((db.eventTypes || []).map(ev => [ev.id, Number(ev.duration || 30)]));
  const startDate = fromDate || new Date().toISOString().slice(0, 10);
  const biased = Object.keys(weekdayWeights).length > 0 || Object.keys(periodWeights).length > 0;

  const dayCandidates = [];
  for (let offset = 1; offset <= PROPOSAL_HORIZON_DAYS; offset++) {
    const date = addDays(startDate, offset);
    const weekday = new Date(`${date}T00:00:00`).getDay();
    const override = overrides.find(o => o.date === date);
    const rule = override
      ? { enabled: override.enabled !== false, ranges: override.ranges || [] }
      : weekly.find(w => Number(w.day) === weekday);
    if (!rule?.enabled) continue;

    const busy = (db.bookings || [])
      .filter(b => b.date === date && b.status !== 'canceled')
      .map(b => {
        const start = minutes(b.time) - bufferBefore;
        const end = minutes(b.time) + (durationByType.get(b.eventTypeId) || 30) + bufferAfter;
        return [start, end];
      });

    const freeSlots = [];
    for (const [rangeStart, rangeEnd] of rule.ranges) {
      for (let t = minutes(rangeStart); t + durationMinutes <= minutes(rangeEnd); t += 30) {
        if (!busy.some(([a, b]) => t < b && t + durationMinutes > a)) freeSlots.push(t);
      }
    }
    if (!freeSlots.length) continue;

    // Representative slot for the day: prefer the period this group tends to like.
    const slot = freeSlots
      .map(t => ({ t, score: periodWeights[periodOfMinutes(t)] || 0 }))
      .sort((a, b) => b.score - a.score || a.t - b.t)[0];
    dayCandidates.push({
      date,
      start: hhmm(slot.t),
      end: hhmm(slot.t + durationMinutes),
      dayScore: (weekdayWeights[weekday] || 0) + (periodWeights[periodOfMinutes(slot.t)] || 0)
    });
    if (!biased && dayCandidates.length >= count) break;
  }

  const chosen = biased
    ? [...dayCandidates].sort((a, b) => b.dayScore - a.dayScore || a.date.localeCompare(b.date)).slice(0, count).sort((a, b) => a.date.localeCompare(b.date))
    : dayCandidates.slice(0, count);
  return chosen.map(c => ({ id: crypto.randomUUID(), date: c.date, start: c.start, end: c.end, label: timeLabel(c.date, c.start, c.end) }));
}

function normalizeParticipantsInput(list) {
  const seen = new Set();
  const participants = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const email = String(raw.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) continue;
    seen.add(email);
    participants.push({
      id: crypto.randomUUID(),
      name: String(raw.name || email.split('@')[0]).trim().slice(0, 120),
      email,
      invitedAt: null,
      respondedAt: null,
      responses: {},
      note: ''
    });
  }
  return participants;
}

// Named options for a 'choice' coordination (destinations, venues, restaurants).
export function normalizeChoiceOptions(list) {
  return (Array.isArray(list) ? list : [])
    .map(o => String(o.label ?? o).trim())
    .filter(Boolean)
    .slice(0, 8)
    .map(label => ({ id: crypto.randomUUID(), label: label.slice(0, 160) }));
}

function defaultDecisionPrompt(kind) {
  return kind === 'choice' ? 'Which one?' : 'When works?';
}

function buildDecisionOptions(kind, options) {
  return kind === 'choice'
    ? normalizeChoiceOptions(options)
    : (options || []).map(o => ({ id: o.id || crypto.randomUUID(), date: o.date, start: o.start, end: o.end, label: o.label || timeLabel(o.date, o.start, o.end) }));
}

function buildDecision(spec, order) {
  const kind = spec.kind === 'choice' ? 'choice' : 'time';
  return {
    id: crypto.randomUUID(),
    order,
    kind,
    prompt: String(spec.prompt || defaultDecisionPrompt(kind)).slice(0, 120),
    options: buildDecisionOptions(kind, spec.options),
    decision: null
  };
}

// A coordination is an ordered set of decisions (RFC-003). buildCoordination
// accepts either a `decisions` spec (multi) or a single `decisionKind`+`options`
// (RFC-002 / single), which it wraps into one decision.
export function buildCoordination({ ownerUserId, intentText, goal, category, timezone, durationMinutes, options, participants, deadlineDays, decisionKind = 'time', decisions }) {
  const now = new Date();
  const deadline = new Date(now.getTime() + (Number(deadlineDays) || DEFAULT_DEADLINE_DAYS) * 86400000);
  const specs = Array.isArray(decisions) && decisions.length ? decisions : [{ kind: decisionKind, options }];
  const builtDecisions = specs.map((spec, index) => buildDecision(spec, index));
  return {
    id: crypto.randomUUID(),
    ownerUserId,
    status: 'collecting',
    intentText: String(intentText || '').slice(0, 2000),
    goal: String(goal || '').slice(0, 200) || 'Group plan',
    category: category || 'social',
    timezone: timezone || 'UTC',
    durationMinutes: Number(durationMinutes) || 60,
    decisions: builtDecisions,
    participants: normalizeParticipantsInput(participants),
    bookingId: null,
    deadline: deadline.toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  };
}

// Legacy records (RFC-001/002) stored options/decisionKind/decision at the top
// level. Normalize any coordination to the canonical decisions[] shape in place.
export function normalizeCoordination(coordination) {
  if (!coordination) return coordination;
  if (!Array.isArray(coordination.decisions) || !coordination.decisions.length) {
    const kind = coordination.decisionKind === 'choice' ? 'choice' : 'time';
    const decision = { id: 'd0', order: 0, kind, prompt: defaultDecisionPrompt(kind), options: coordination.options || [], decision: coordination.decision || null };
    coordination.decisions = [decision];
    for (const participant of coordination.participants || []) {
      const responses = participant.responses || {};
      const alreadyNested = Object.values(responses).some(value => value && typeof value === 'object');
      if (!alreadyNested) participant.responses = Object.keys(responses).length ? { d0: responses } : {};
    }
  }
  return coordination;
}

export function coordinationDecisions(coordination) {
  return normalizeCoordination(coordination).decisions;
}

function decisionOptionOrder(decision, optionId) {
  const index = decision.options.findIndex(o => o.id === optionId);
  const option = decision.options[index];
  if (option && decision.kind === 'time' && option.date) return new Date(`${option.date}T${option.start}:00`).getTime();
  return index < 0 ? Infinity : index;
}

// Deterministic convergence for one decision (RFC-001 rules).
export function convergeDecision(participants, decision) {
  const tally = decision.options.map(option => {
    const yes = [];
    const no = [];
    for (const p of participants) {
      const answer = p.responses?.[decision.id]?.[option.id];
      if (answer === 'yes') yes.push(p.name);
      else if (answer === 'no') no.push(p.name);
    }
    return { optionId: option.id, label: option.label, yes, no, yesCount: yes.length, noCount: no.length };
  });
  const total = participants.length;
  const unanimous = tally
    .filter(t => t.yesCount === total && total > 0 && t.noCount === 0)
    .sort((a, b) => decisionOptionOrder(decision, a.optionId) - decisionOptionOrder(decision, b.optionId))[0];
  if (unanimous) {
    return { recommendedOptionId: unanimous.optionId, allAgree: true, rationale: `Everyone agrees on ${unanimous.label}.`, tally };
  }
  const best = [...tally].sort((a, b) => b.yesCount - a.yesCount || a.noCount - b.noCount || decisionOptionOrder(decision, a.optionId) - decisionOptionOrder(decision, b.optionId))[0];
  if (!best || best.yesCount === 0) {
    return { recommendedOptionId: null, allAgree: false, rationale: 'No option works for anyone yet.', tally };
  }
  const parts = [`${best.yesCount} of ${total} in`];
  if (best.no.length) parts.push(`not for ${best.no.join(', ')}`);
  return { recommendedOptionId: best.optionId, allAgree: false, rationale: `${best.label}: ${parts.join('; ')}.`, tally };
}

// Backward-compatible: convergence of the first decision.
export function convergeCoordination(coordination) {
  return convergeDecision(coordination.participants, coordinationDecisions(coordination)[0]);
}

export function allParticipantsResponded(coordination) {
  return coordination.participants.length > 0 && coordination.participants.every(p => p.respondedAt);
}

export function coordinationDeadlinePassed(coordination) {
  return coordination.deadline && new Date(coordination.deadline).getTime() <= Date.now();
}

export function allDecisionsClosed(coordination) {
  return coordinationDecisions(coordination).every(d => d.decision);
}

function decisionView(coordination, decision) {
  return {
    id: decision.id,
    order: decision.order,
    kind: decision.kind,
    prompt: decision.prompt,
    options: decision.options,
    decision: decision.decision,
    convergence: convergeDecision(coordination.participants, decision)
  };
}

// Owner-facing projection. decisions[] is canonical; decisions[0] is mirrored to
// the legacy top-level fields so single-decision UI and API consumers are unchanged.
export function ownerCoordinationView(coordination) {
  normalizeCoordination(coordination);
  const decisions = coordination.decisions.map(d => decisionView(coordination, d));
  const first = decisions[0];
  const responded = coordination.participants.filter(p => p.respondedAt).length;
  return {
    id: coordination.id,
    status: coordination.status,
    goal: coordination.goal,
    category: coordination.category,
    intentText: coordination.intentText,
    timezone: coordination.timezone,
    durationMinutes: coordination.durationMinutes,
    decisions,
    multiDecision: decisions.length > 1,
    participants: coordination.participants.map(p => ({
      id: p.id, name: p.name, email: p.email, respondedAt: p.respondedAt, invitedAt: p.invitedAt, note: p.note
    })),
    respondedCount: responded,
    participantCount: coordination.participants.length,
    deadline: coordination.deadline,
    createdAt: coordination.createdAt,
    updatedAt: coordination.updatedAt,
    // legacy mirrors of the first decision
    decisionKind: first.kind,
    options: first.options,
    convergence: first.convergence,
    decision: first.decision,
    bookingId: coordination.bookingId
  };
}

// Participant-facing projection: never leaks other participants' emails.
export function participantCoordinationView(coordination, participant) {
  normalizeCoordination(coordination);
  const decisions = coordination.decisions.map(d => ({
    id: d.id, order: d.order, kind: d.kind, prompt: d.prompt, options: d.options,
    decision: d.decision ? { optionId: d.decision.optionId, label: d.decision.label } : null,
    responses: participant.responses?.[d.id] || {}
  }));
  const first = decisions[0];
  return {
    id: coordination.id,
    status: coordination.status,
    goal: coordination.goal,
    ownerName: coordination.ownerName || 'Your host',
    timezone: coordination.timezone,
    durationMinutes: coordination.durationMinutes,
    decisions,
    multiDecision: decisions.length > 1,
    participant: {
      id: participant.id,
      name: participant.name,
      note: participant.note,
      respondedAt: participant.respondedAt,
      calendarConnected: Boolean(participant.calendarConnected),
      autoFilled: Boolean(participant.autoFilled),
      responses: participant.responses?.[first.id] || {}
    },
    othersResponded: coordination.participants.filter(p => p.id !== participant.id && p.respondedAt).length,
    othersTotal: coordination.participants.length - 1,
    deadline: coordination.deadline,
    // legacy mirrors of the first decision
    decisionKind: first.kind,
    options: first.options,
    decision: coordination.decisions[0].decision ? { optionId: coordination.decisions[0].decision.optionId, label: coordination.decisions[0].decision.label } : null
  };
}

// Phase B: from a participant's calendar busy intervals, auto-fill their answers
// for every 'time' decision's options (free → yes, busy → no). A reviewable
// draft — respondedAt is left untouched until they confirm.
export function applyCalendarAvailability(coordination, participant, busyIntervals) {
  participant.responses ||= {};
  for (const decision of coordinationDecisions(coordination)) {
    if (decision.kind !== 'time') continue;
    const responses = {};
    for (const option of decision.options) {
      const start = zonedDateTimeToUtc(option.date, option.start, coordination.timezone).getTime();
      const end = zonedDateTimeToUtc(option.date, option.end, coordination.timezone).getTime();
      const busy = busyIntervals.some(interval => start < interval.end.getTime() && end > interval.start.getTime());
      responses[option.id] = busy ? 'no' : 'yes';
    }
    participant.responses[decision.id] = responses;
  }
  participant.calendarConnected = true;
  participant.autoFilled = true;
  return participant.responses;
}

// ---- Provider-aware persistence ----

function rowToCoordination(row) {
  return normalizeCoordination({
    id: row.id,
    ownerUserId: row.owner_user_id,
    decisionKind: row.decision_kind || 'time',
    status: row.status,
    intentText: row.intent_text,
    goal: row.goal,
    category: row.category,
    timezone: row.timezone,
    durationMinutes: row.duration_minutes,
    decisions: Array.isArray(row.decisions) ? row.decisions : null,
    options: row.options || [],
    participants: row.participants || [],
    decision: row.decision || null,
    bookingId: row.booking_id || null,
    deadline: row.deadline,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

function coordinationToRow(c) {
  normalizeCoordination(c);
  const first = c.decisions[0];
  return {
    id: c.id,
    owner_user_id: c.ownerUserId,
    decision_kind: first.kind,
    status: c.status,
    intent_text: c.intentText,
    goal: c.goal,
    category: c.category,
    timezone: c.timezone,
    duration_minutes: c.durationMinutes,
    decisions: c.decisions,
    options: first.options,
    participants: c.participants,
    decision: first.decision,
    booking_id: c.bookingId,
    deadline: c.deadline,
    created_at: c.createdAt,
    updated_at: new Date().toISOString()
  };
}

export async function createCoordinationRecord(coordination, { db } = {}) {
  if (databaseProvider === 'supabase') {
    await supabaseRequest('coordinations', { method: 'POST', body: coordinationToRow(coordination) });
    return coordination;
  }
  db.coordinations ||= [];
  db.coordinations.push(coordination);
  db.coordinations = db.coordinations.slice(-500);
  await writeDb(db);
  return coordination;
}

export async function listCoordinationRecords(ownerUserId, { db } = {}) {
  if (databaseProvider === 'supabase') {
    const rows = await optionalSupabaseRequest('coordinations', { query: `?owner_user_id=eq.${ownerUserId}&select=*&order=created_at.desc&limit=100` }) || [];
    return rows.map(rowToCoordination);
  }
  return (db.coordinations || []).filter(c => c.ownerUserId === ownerUserId).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).map(normalizeCoordination);
}

export async function getCoordinationRecord(id, { db } = {}) {
  if (databaseProvider === 'supabase') {
    const rows = await optionalSupabaseRequest('coordinations', { query: `?id=eq.${encodeURIComponent(id)}&select=*&limit=1` }) || [];
    return rows[0] ? rowToCoordination(rows[0]) : null;
  }
  const found = (db.coordinations || []).find(c => c.id === id);
  return found ? normalizeCoordination(found) : null;
}

export async function updateCoordinationRecord(coordination, { db } = {}) {
  coordination.updatedAt = new Date().toISOString();
  if (databaseProvider === 'supabase') {
    await supabaseRequest('coordinations', { method: 'PATCH', query: `?id=eq.${encodeURIComponent(coordination.id)}`, body: coordinationToRow(coordination) });
    return coordination;
  }
  db.coordinations ||= [];
  const index = db.coordinations.findIndex(c => c.id === coordination.id);
  if (index >= 0) db.coordinations[index] = coordination;
  else db.coordinations.push(coordination);
  await writeDb(db);
  return coordination;
}

// ---- Relational memory (Phase C) ----

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

async function readRelations(ownerUserId, emails, { db } = {}) {
  const wanted = new Set(emails.map(e => String(e).toLowerCase()));
  if (databaseProvider === 'supabase') {
    if (!wanted.size) return [];
    const list = emails.map(e => `"${String(e).toLowerCase()}"`).join(',');
    const rows = await optionalSupabaseRequest('coordination_relations', {
      query: `?owner_user_id=eq.${ownerUserId}&participant_email=in.(${encodeURIComponent(list)})&select=*`
    }) || [];
    return rows.map(row => ({ email: row.participant_email, weekdayCounts: row.weekday_counts || {}, periodCounts: row.period_counts || {}, total: row.total || 0 }));
  }
  return (db.coordinationRelations || []).filter(r => r.ownerUserId === ownerUserId && wanted.has(r.email));
}

// Aggregate the participants' learned acceptance into weekday/period weights and
// a plain-language insight ("This group usually prefers Thursday evenings").
export async function groupPreferences(ownerUserId, emails, { db } = {}) {
  const relations = await readRelations(ownerUserId, emails, { db });
  const weekdayWeights = {};
  const periodWeights = {};
  let total = 0;
  for (const relation of relations) {
    for (const [day, count] of Object.entries(relation.weekdayCounts || {})) weekdayWeights[day] = (weekdayWeights[day] || 0) + count;
    for (const [period, count] of Object.entries(relation.periodCounts || {})) periodWeights[period] = (periodWeights[period] || 0) + count;
    total += relation.total || 0;
  }
  return { weekdayWeights, periodWeights, total, insight: relationInsight(weekdayWeights, periodWeights, total) };
}

function dominant(weights) {
  const entries = Object.entries(weights);
  if (!entries.length) return null;
  const sum = entries.reduce((acc, [, count]) => acc + count, 0);
  const [key, count] = entries.sort((a, b) => b[1] - a[1])[0];
  return sum > 0 && count / sum >= 0.5 ? key : null;
}

function relationInsight(weekdayWeights, periodWeights, total) {
  if (total < 2) return '';
  const weekday = dominant(weekdayWeights);
  const period = dominant(periodWeights);
  const dayName = weekday != null ? WEEKDAY_NAMES[Number(weekday)] : null;
  if (dayName && period) return `This group usually prefers ${dayName} ${period}s.`;
  if (dayName) return `This group usually meets on ${dayName}s.`;
  if (period) return `This group usually prefers the ${period}.`;
  return '';
}

// Learn from a decided coordination: every "yes" on a 'time' decision is a
// positive signal for that option's weekday and period; the confirmed option
// counts double. `chosenOption` is the winning option of the time decision.
export async function recordCoordinationRelations(coordination, chosenOption, { db } = {}) {
  const signals = new Map(); // email -> { weekday: {}, period: {}, total }
  const bump = (email, weekday, period, weight) => {
    const entry = signals.get(email) || { weekday: {}, period: {}, total: 0 };
    entry.weekday[weekday] = (entry.weekday[weekday] || 0) + weight;
    entry.period[period] = (entry.period[period] || 0) + weight;
    entry.total += weight;
    signals.set(email, entry);
  };
  for (const decision of coordinationDecisions(coordination)) {
    if (decision.kind !== 'time') continue;
    for (const participant of coordination.participants) {
      for (const option of decision.options) {
        if (participant.responses?.[decision.id]?.[option.id] !== 'yes') continue;
        const weekday = new Date(`${option.date}T00:00:00`).getDay();
        const period = periodOfMinutes(minutes(option.start));
        bump(participant.email, weekday, period, option.id === chosenOption?.id ? 2 : 1);
      }
    }
  }
  for (const [email, signal] of signals) {
    await upsertRelation(coordination.ownerUserId, email, signal, { db });
  }
}

async function upsertRelation(ownerUserId, email, signal, { db } = {}) {
  const merge = (base = {}, add = {}) => {
    const out = { ...base };
    for (const [key, value] of Object.entries(add)) out[key] = (out[key] || 0) + value;
    return out;
  };
  if (databaseProvider === 'supabase') {
    const existing = (await optionalSupabaseRequest('coordination_relations', {
      query: `?owner_user_id=eq.${ownerUserId}&participant_email=eq.${encodeURIComponent(email)}&select=*&limit=1`
    }) || [])[0];
    const row = {
      owner_user_id: ownerUserId,
      participant_email: email,
      weekday_counts: merge(existing?.weekday_counts, signal.weekday),
      period_counts: merge(existing?.period_counts, signal.period),
      total: (existing?.total || 0) + signal.total,
      updated_at: new Date().toISOString()
    };
    if (existing) await supabaseRequest('coordination_relations', { method: 'PATCH', query: `?id=eq.${existing.id}`, body: row });
    else await supabaseRequest('coordination_relations', { method: 'POST', body: row });
    return;
  }
  db.coordinationRelations ||= [];
  const current = db.coordinationRelations.find(r => r.ownerUserId === ownerUserId && r.email === email);
  if (current) {
    current.weekdayCounts = merge(current.weekdayCounts, signal.weekday);
    current.periodCounts = merge(current.periodCounts, signal.period);
    current.total += signal.total;
    current.updatedAt = new Date().toISOString();
  } else {
    db.coordinationRelations.push({ ownerUserId, email, weekdayCounts: { ...signal.weekday }, periodCounts: { ...signal.period }, total: signal.total, updatedAt: new Date().toISOString() });
  }
  db.coordinationRelations = db.coordinationRelations.slice(-2000);
  await writeDb(db);
}

// ---- Emails ----

export async function sendCoordinationInvite(coordination, participant, ownerName) {
  const link = coordinationParticipantLink(coordination, participant);
  const decisions = coordinationDecisions(coordination);
  const summaryRows = decisions.length > 1
    ? decisions.map(d => [d.prompt, `${d.options.length} option${d.options.length === 1 ? '' : 's'}`])
    : decisions[0].options.map(o => [o.label, '']);
  const ask = decisions.length > 1
    ? `has ${decisions.length} things to decide with the group`
    : 'is trying to find what works for everyone';
  return sendEmail({
    to: participant.email,
    subject: `${ownerName} wants your input: ${coordination.goal}`,
    html: emailLayout(`${escapeEmailHtml(ownerName)} is coordinating "${escapeEmailHtml(coordination.goal)}"`, `
      <p>Hi ${escapeEmailHtml(participant.name)},</p>
      <p>${escapeEmailHtml(ownerName)} ${ask}. Tap the link below and mark what works for you — no account needed.</p>
      ${emailSummary(summaryRows)}
      ${emailActionLink('Share what works for you', link)}
    `)
  });
}

export async function sendCoordinationReminder(coordination, participant, ownerName) {
  const link = coordinationParticipantLink(coordination, participant);
  return sendEmail({
    to: participant.email,
    subject: `Reminder: help ${ownerName} lock in "${coordination.goal}"`,
    html: emailLayout('Your response is still needed', `
      <p>Hi ${escapeEmailHtml(participant.name)},</p>
      <p>${escapeEmailHtml(ownerName)} is still waiting to hear which times work for you for "${escapeEmailHtml(coordination.goal)}".</p>
      ${emailActionLink('Mark your availability', link)}
    `)
  });
}

export async function sendCoordinationConfirmation(coordination, participant, ownerName) {
  const decisions = coordinationDecisions(coordination).filter(d => d.decision);
  const rows = decisions.map(d => [d.prompt, escapeEmailHtml(d.decision.label)]);
  return sendEmail({
    to: participant.email,
    subject: `Confirmed: ${coordination.goal}`,
    html: emailLayout('It is confirmed', `
      <p>Hi ${escapeEmailHtml(participant.name)},</p>
      <p>${escapeEmailHtml(ownerName)} closed the decisions for "${escapeEmailHtml(coordination.goal)}".</p>
      ${emailSummary(rows)}
      <p>Everything is set. See you there.</p>
    `)
  });
}

export function coordinationDecisionById(coordination, decisionId) {
  const decisions = coordinationDecisions(coordination);
  return decisions.find(d => d.id === decisionId) || decisions[0] || null;
}

export function decisionOptionById(decision, optionId) {
  return decision?.options.find(o => o.id === optionId) || null;
}

// Cron pass: nudge non-responders in collecting coordinations, and mark
// coordinations expired once their deadline passes without a decision.
export async function runCoordinationReminders() {
  const summary = { checked: 0, reminded: 0, expired: 0 };
  let coordinations = [];
  let db = null;

  if (databaseProvider === 'supabase') {
    const rows = await optionalSupabaseRequest('coordinations', { query: `?status=eq.collecting&select=*&limit=500` }) || [];
    coordinations = rows.map(rowToCoordination);
  } else {
    db = await readDb();
    coordinations = (db.coordinations || []).filter(c => c.status === 'collecting');
  }

  const ownerNameById = new Map();
  for (const coordination of coordinations) {
    summary.checked++;
    if (coordinationDeadlinePassed(coordination)) {
      coordination.status = allParticipantsResponded(coordination) ? 'ready' : 'expired';
      if (coordination.status === 'expired') summary.expired++;
      await updateCoordinationRecord(coordination, { db });
      continue;
    }
    let ownerName = ownerNameById.get(coordination.ownerUserId);
    if (ownerName === undefined) {
      ownerName = databaseProvider === 'supabase'
        ? ((await optionalSupabaseRequest('orbit_users', { query: `?id=eq.${coordination.ownerUserId}&select=name&limit=1` }) || [])[0]?.name || 'Your host')
        : (db?.user?.name || 'Your host');
      ownerNameById.set(coordination.ownerUserId, ownerName);
    }
    let changed = false;
    for (const participant of coordination.participants) {
      if (participant.respondedAt || participant.remindedAt) continue;
      const invitedAt = participant.invitedAt ? new Date(participant.invitedAt).getTime() : 0;
      if (invitedAt && Date.now() - invitedAt < 86400000) continue; // wait 24h before nudging
      await sendCoordinationReminder(coordination, participant, ownerName).catch(() => null);
      participant.remindedAt = new Date().toISOString();
      summary.reminded++;
      changed = true;
    }
    if (changed) await updateCoordinationRecord(coordination, { db });
  }
  return summary;
}

export { formatBookingDateTime };
