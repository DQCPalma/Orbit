import { normalizeSettings } from '../util.js';
import { appUrl, googleOAuthMode, googleCoordinationRedirectUri, databaseProvider } from '../config.js';
import { applyBookingEmailStatus, bookingManageToken, sendBookingUpdateEmails } from '../email.js';
import { readDb, writeDb, writeAuditLog } from '../data.js';
import { send, body, redirect } from '../http.js';
import { signedJsonToken, verifySignedJsonToken } from '../session.js';
import { zonedDateTimeToUtc } from '../time.js';
import { googleAuthUrl, exchangeGoogleCode, googleFreeBusyIntervals } from '../google.js';
import { availableSlots, createBooking, publicBookingState } from '../scheduling.js';
import {
  coordinationParticipantToken, participantCoordinationView, applyCalendarAvailability, coordinationDecisions,
  getCoordinationRecord, updateCoordinationRecord
} from '../coordinations.js';

const COORDINATION_FREEBUSY_SCOPE = 'https://www.googleapis.com/auth/calendar.freebusy';

function coordinationParticipantPageLink(id, participantId, extra = '') {
  const token = coordinationParticipantToken(id, participantId);
  return `${appUrl}/coordination.html?id=${id}&p=${participantId}&token=${token}${extra}`;
}

// Locate a coordination + participant from a tokenized public link, provider-aware.
// Returns { db, coordination, participant } or null. `db` is the JSON store to
// write back through (null in Supabase mode).
async function resolveCoordinationParticipant(url) {
  const id = url.pathname.split('/')[4];
  const participantId = url.searchParams.get('p');
  const token = url.searchParams.get('token');
  if (!id || !participantId || !token) return null;
  // JSON mode writes back through this db; Supabase mode operates on the row
  // directly, so avoid a full arbitrary-workspace load per public request.
  const store = databaseProvider === 'supabase' ? null : await readDb();
  const coordination = await getCoordinationRecord(id, { db: store });
  if (!coordination) return null;
  const participant = coordination.participants.find(p => p.id === participantId);
  if (!participant) return null;
  if (token !== coordinationParticipantToken(id, participantId)) return null;
  return { db: store, coordination, participant };
}

export async function publicRoutes(ctx) {
  const { req, res, url, method, db, userId, actorUserId } = ctx;
    // Phase B — participant connects Google Calendar (read-only free/busy) to
    // auto-fill availability. GET /api/public/coordination/:id/connect?p=&token=
    if (method === 'GET' && url.pathname.startsWith('/api/public/coordination/') && url.pathname.endsWith('/connect')) {
      const resolved = await resolveCoordinationParticipant(url);
      if (!resolved) return send(res, 404, { error: 'This coordination link is invalid or has expired.' });
      const { coordination, participant } = resolved;
      if (!coordinationDecisions(coordination).some(decision => decision.kind === 'time')) {
        return redirect(res, coordinationParticipantPageLink(coordination.id, participant.id));
      }
      const state = signedJsonToken({
        purpose: 'coordination-availability',
        coordinationId: coordination.id,
        participantId: participant.id,
        exp: Math.floor(Date.now() / 1000) + 10 * 60
      });
      if (googleOAuthMode === 'mock') {
        return redirect(res, `${appUrl}/api/public/coordination/google/callback?state=${encodeURIComponent(state)}&mock=1`);
      }
      return redirect(res, googleAuthUrl({
        redirectUri: googleCoordinationRedirectUri,
        scope: COORDINATION_FREEBUSY_SCOPE,
        state
      }));
    }

    // OAuth callback for the participant availability grant.
    if (method === 'GET' && url.pathname === '/api/public/coordination/google/callback') {
      const state = verifySignedJsonToken(url.searchParams.get('state'));
      if (!state || state.purpose !== 'coordination-availability') {
        return redirect(res, `${appUrl}/coordination.html?error=link`);
      }
      const store = databaseProvider === 'supabase' ? null : await readDb();
      const coordination = await getCoordinationRecord(state.coordinationId, { db: store });
      const participant = coordination?.participants.find(p => p.id === state.participantId);
      if (!coordination || !participant) return redirect(res, `${appUrl}/coordination.html?error=link`);
      const backLink = coordinationParticipantPageLink(coordination.id, participant.id, '&connected=1');
      try {
        const timeDecision = coordinationDecisions(coordination).find(decision => decision.kind === 'time');
        const timeOptions = timeDecision?.options || [];
        const optionStarts = timeOptions.map(o => zonedDateTimeToUtc(o.date, o.start, coordination.timezone).getTime());
        const optionEnds = timeOptions.map(o => zonedDateTimeToUtc(o.date, o.end, coordination.timezone).getTime());
        const timeMin = new Date(Math.min(...optionStarts)).toISOString();
        const timeMax = new Date(Math.max(...optionEnds)).toISOString();
        let busyIntervals;
        if (url.searchParams.get('mock') === '1' || googleOAuthMode === 'mock') {
          // Deterministic stand-in: the first option is busy, the rest are free.
          const first = timeOptions[0];
          busyIntervals = first
            ? [{ start: zonedDateTimeToUtc(first.date, first.start, coordination.timezone), end: zonedDateTimeToUtc(first.date, first.end, coordination.timezone) }]
            : [];
        } else {
          const code = url.searchParams.get('code');
          if (!code) throw new Error(url.searchParams.get('error') || 'Missing Google authorization code.');
          const { tokens } = await exchangeGoogleCode({ code, redirectUri: googleCoordinationRedirectUri });
          busyIntervals = await googleFreeBusyIntervals(tokens.access_token, { timeMin, timeMax, timeZone: coordination.timezone });
        }
        applyCalendarAvailability(coordination, participant, busyIntervals);
        await updateCoordinationRecord(coordination, { db: store });
        return redirect(res, backLink);
      } catch (error) {
        console.error('Coordination calendar connect failed:', error.message);
        return redirect(res, coordinationParticipantPageLink(coordination.id, participant.id, '&error=calendar'));
      }
    }

    // Public coordination participant view: GET /api/public/coordination/:id?p=&token=
    if (method === 'GET' && url.pathname.startsWith('/api/public/coordination/')) {
      const resolved = await resolveCoordinationParticipant(url);
      if (!resolved) return send(res, 404, { error: 'This coordination link is invalid or has expired.' });
      return send(res, 200, participantCoordinationView(resolved.coordination, resolved.participant));
    }

    // Participant responses: POST /api/public/coordination/:id/respond?p=&token=
    if (method === 'POST' && url.pathname.startsWith('/api/public/coordination/') && url.pathname.endsWith('/respond')) {
      const resolved = await resolveCoordinationParticipant(url);
      if (!resolved) return send(res, 404, { error: 'This coordination link is invalid or has expired.' });
      const { db: store, coordination, participant } = resolved;
      if (['scheduled', 'cancelled', 'expired'].includes(coordination.status)) {
        return send(res, 409, { error: 'This coordination is already closed.' });
      }
      const input = await body(req);
      const decisions = coordinationDecisions(coordination);
      // New multi shape { decisions: { decisionId: { optionId: answer } } }, or
      // legacy { responses: { optionId: answer } } applied to the first decision.
      const nextResponses = { ...(participant.responses || {}) };
      for (const decision of decisions) {
        const submitted = input.decisions?.[decision.id] || (decision === decisions[0] ? input.responses : null);
        if (!submitted) continue;
        const responses = {};
        for (const option of decision.options) {
          const answer = submitted[option.id];
          if (answer === 'yes' || answer === 'no') responses[option.id] = answer;
        }
        nextResponses[decision.id] = responses;
      }
      participant.responses = nextResponses;
      participant.note = String(input.note || '').slice(0, 500);
      participant.respondedAt = new Date().toISOString();
      await updateCoordinationRecord(coordination, { db: store });
      return send(res, 200, participantCoordinationView(coordination, participant));
    }

    if (method === 'GET' && url.pathname.startsWith('/api/public/')) {
      const [, , , slug, action] = url.pathname.split('/');
      const publicDb = await readDb({ slug });
      if (action === 'state') return send(res, 200, publicBookingState(publicDb));
      if (action === 'slots') {
        const eventTypeId = url.searchParams.get('eventTypeId');
        const date = url.searchParams.get('date');
        return send(res, 200, { slots: await availableSlots(publicDb, eventTypeId, date), calendarSyncError: publicDb.calendarSyncError || null });
      }
      if (action === 'bookings') {
        const id = url.pathname.split('/')[5];
        const booking = publicDb.bookings.find(b => b.id === id);
        if (!booking || url.searchParams.get('token') !== bookingManageToken(booking)) return send(res, 404, { error: 'Booking not found' });
        return send(res, 200, { booking, eventType: publicDb.eventTypes.find(e => e.id === booking.eventTypeId), settings: publicDb.settings });
      }
    }
  
    if (method === 'POST' && url.pathname.startsWith('/api/public/')) {
      const [, , , slug, action] = url.pathname.split('/');
      if (action === 'bookings') {
        const publicDb = await readDb({ slug });
        try {
          const result = await createBooking(publicDb, await body(req));
          return send(res, 201, { booking: result.booking, checkoutUrl: result.checkoutUrl, state: publicBookingState(result.state) });
        } catch (error) {
          return send(res, error.statusCode || 400, { error: error.message });
        }
      }
    }
  
    if (method === 'PATCH' && url.pathname.startsWith('/api/public/')) {
      const parts = url.pathname.split('/');
      const slug = parts[3];
      const action = parts[4];
      const id = parts[5];
      if (action === 'bookings') {
        const publicDb = await readDb({ slug });
        const booking = publicDb.bookings.find(b => b.id === id);
        if (!booking || url.searchParams.get('token') !== bookingManageToken(booking)) return send(res, 404, { error: 'Booking not found' });
        const input = await body(req);
        publicDb.settings = normalizeSettings(publicDb.settings);
        const prefs = publicDb.settings.preferences;
        if (input.action === 'cancel' && !prefs.allowGuestCancel) return send(res, 403, { error: 'Guest cancellation is disabled by the host.' });
        if (input.action === 'reschedule' && !prefs.allowGuestReschedule) return send(res, 403, { error: 'Guest rescheduling is disabled by the host.' });
        const ev = publicDb.eventTypes.find(e => e.id === booking.eventTypeId) || {};
        let emailAction = '';
        if (input.action === 'cancel') {
          booking.status = 'canceled';
          emailAction = 'cancel';
        }
        if (input.action === 'reschedule') {
          if (!(await availableSlots(publicDb, booking.eventTypeId, input.date)).includes(input.time)) return send(res, 409, { error: 'That time is no longer available' });
          booking.date = input.date;
          booking.time = input.time;
          booking.status = 'upcoming';
          booking.calendarSyncStatus = booking.googleCalendarEventId ? 'needs-update' : booking.calendarSyncStatus;
          emailAction = 'reschedule';
        }
        const savedState = await writeDb(publicDb);
        if (emailAction) {
        const savedBooking = savedState.bookings.find(b => b.id === booking.id) || booking;
        savedState.settings = normalizeSettings(savedState.settings);
        const emailResults = savedState.settings.preferences.emailConfirmations
          ? await sendBookingUpdateEmails(savedState, savedBooking, ev, emailAction).catch(error => ({ guest: { error: error.message }, host: { error: error.message } }))
          : { guest: { skipped: true }, host: { skipped: true } };
        applyBookingEmailStatus(savedBooking, emailAction, emailResults);
          const finalState = await writeDb(savedState);
          await writeAuditLog(finalState.user.id, `booking.${emailAction === 'cancel' ? 'canceled' : 'rescheduled'}`, 'booking', savedBooking.id, { actor: 'guest' });
          return send(res, 200, { booking: savedBooking, state: publicBookingState(finalState) });
        }
        return send(res, 200, { booking, state: publicBookingState(savedState) });
      }
    }
  
}
