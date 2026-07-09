import crypto from 'node:crypto';
import { databaseProvider, stripeSecretKey } from './config.js';
import { cents, eventFormat, normalizeSettings } from './util.js';
import { supabaseRequest } from './supabase.js';
import { applyBookingEmailStatus, sendBookingEmails, sendBookingReminder } from './email.js';
import { minutes, hhmm, zonedDateTimeToUtc } from './time.js';
import { stripeCheckoutEnabled, stripeCurrency, createStripeCheckoutSession, recordStripeCheckout } from './stripe.js';
import {
  readDb, writeDb, normalizeContacts, decorateIntegrations, aiUsagePublic,
  normalizeTeam, writeAuditLog, cleanLinkedInUrl
} from './data.js';
import { googleBusyIntervals, createGoogleCalendarEvent } from './google.js';
import { createExternalMeeting } from './meetings.js';

export async function runBookingReminders() {
  const ownerIds = databaseProvider === 'supabase'
    ? (await supabaseRequest('orbit_users', { query: '?select=id' })).map(user => user.id)
    : [(await readDb()).user.id];
  const summary = { workspaces: ownerIds.length, checked: 0, sent: 0, failed: 0, skipped: 0 };
  for (const ownerId of ownerIds) {
    const db = await readDb({ userId: ownerId });
    db.settings = normalizeSettings(db.settings);
    if (!db.settings.preferences.emailReminders) continue;
    let changed = false;
    for (const booking of db.bookings) {
      summary.checked += 1;
      if (booking.status !== 'upcoming' || booking.answers?._email?.reminder?.at) continue;
      const eventType = db.eventTypes.find(event => event.id === booking.eventTypeId);
      if (!eventType) continue;
      const meetingAt = zonedDateTimeToUtc(
        booking.date,
        booking.time,
        db.availability.timezone || db.user.timezone || 'Europe/Lisbon'
      );
      const hoursUntil = (meetingAt.getTime() - Date.now()) / 3_600_000;
      if (hoursUntil <= 0 || hoursUntil > Number(db.settings.preferences.reminderHoursBefore || 24)) continue;
      const result = await sendBookingReminder(db, booking, eventType);
      changed = true;
      if (result?.error) summary.failed += 1;
      else if (result?.skipped) summary.skipped += 1;
      else summary.sent += 1;
    }
    if (changed) await writeDb(db);
  }
  return summary;
}

export async function availableSlots(db, eventTypeId, date) {
  const ev = db.eventTypes.find(e => e.id === eventTypeId && e.active);
  if (!ev) return [];
  db.team = normalizeTeam(db);
  const routing = db.team.eventRouting?.[ev.id] || { mode: 'individual', memberIds: [db.user.id] };
  const eligibleMembers = routing.mode === 'round-robin'
    ? db.team.members.filter(member => member.active && member.status === 'active' && routing.memberIds?.includes(member.id))
    : db.team.members.filter(member => member.id === db.user.id);
  if (!eligibleMembers.length) return [];
  db.settings = normalizeSettings(db.settings);
  const maxBookingsPerDay = Number(db.settings.preferences.maxBookingsPerDay || 0);
  if (maxBookingsPerDay && db.bookings.filter(b => b.date === date && b.status === 'upcoming').length >= maxBookingsPerDay) return [];
  const day = new Date(`${date}T00:00:00`).getDay();
  const override = (db.availability.overrides || db.settings.dateOverrides || []).find(o => o.date === date);
  const weekly = override
    ? { day, enabled: override.enabled !== false, ranges: override.ranges || [] }
    : db.availability.weekly.find(w => w.day === day);
  if (!weekly?.enabled) return [];
  const localBookings = db.bookings.filter(b => b.date === date && b.status === 'upcoming');
  const googleOccupied = await googleBusyIntervals(db, date);
  const slots = [];
  for (const [start, end] of weekly.ranges) {
    for (let t = minutes(start); t + ev.duration <= minutes(end); t += 30) {
      const slotEnd = t + ev.duration;
      const hasAvailableMember = eligibleMembers.some(member => {
        const occupied = localBookings
          .filter(booking => (booking.assignedMemberId || db.user.id) === member.id)
          .map(booking => {
            const other = db.eventTypes.find(eventType => eventType.id === booking.eventTypeId);
            return [
              minutes(booking.time) - db.availability.rules.bufferBefore,
              minutes(booking.time) + (other?.duration || 30) + db.availability.rules.bufferAfter
            ];
          });
        if (member.id === db.user.id) occupied.push(...googleOccupied);
        return !occupied.some(([a, b]) => t < b && slotEnd > a);
      });
      if (hasAvailableMember) slots.push(hhmm(t));
    }
  }
  return slots;
}

export function assignTeamMember(db, ev, date, time) {
  db.team = normalizeTeam(db);
  const routing = db.team.eventRouting?.[ev.id];
  if (routing?.mode !== 'round-robin') return db.team.members.find(member => member.id === db.user.id);
  const start = minutes(time);
  const eligible = db.team.members.filter(member =>
    member.active &&
    member.status === 'active' &&
    routing.memberIds?.includes(member.id) &&
    !db.bookings.some(booking => {
      if (booking.status !== 'upcoming' || booking.date !== date || (booking.assignedMemberId || db.user.id) !== member.id) return false;
      const other = db.eventTypes.find(eventType => eventType.id === booking.eventTypeId);
      const occupiedStart = minutes(booking.time) - db.availability.rules.bufferBefore;
      const occupiedEnd = minutes(booking.time) + (other?.duration || 30) + db.availability.rules.bufferAfter;
      return start < occupiedEnd && start + ev.duration > occupiedStart;
    })
  );
  return eligible
    .map((member, index) => ({
      member,
      index,
      count: db.bookings.filter(booking => booking.assignedMemberId === member.id && booking.status !== 'canceled').length
    }))
    .sort((a, b) => a.count - b.count || a.index - b.index)[0]?.member || null;
}

export async function createBooking(db, input) {
  const ev = db.eventTypes.find(e => e.id === input.eventTypeId && e.active);
  if (!ev) throw new Error('Event type is not available');
  if (!input.inviteeName || !input.inviteeEmail || !input.date || !input.time) throw new Error('Missing booking fields');
  if (!(await availableSlots(db, input.eventTypeId, input.date)).includes(input.time)) {
    const error = new Error('That time is no longer available');
    error.statusCode = 409;
    throw error;
  }
  const answers = { ...(input.answers || {}) };
  if (answers.linkedinUrl) answers.linkedinUrl = cleanLinkedInUrl(answers.linkedinUrl);
  const booking = {
    id: crypto.randomUUID(),
    eventTypeId: input.eventTypeId,
    date: input.date,
    time: input.time,
    inviteeName: input.inviteeName,
    inviteeEmail: input.inviteeEmail,
    meetingMethod: input.meetingMethod || ev.location,
    status: 'upcoming',
    paymentStatus: ev.price > 0 ? (stripeCheckoutEnabled(db) ? 'pending_payment' : 'paid') : 'free',
    answers,
    createdAt: new Date().toISOString()
  };
  const assignedMember = assignTeamMember(db, ev, booking.date, booking.time);
  if (!assignedMember) throw new Error('No team member is available for that time.');
  booking.assignedMemberId = assignedMember.id;
  booking.assignedMemberName = assignedMember.name;
  booking.assignedMemberEmail = assignedMember.email;
  booking.answers ||= {};
  booking.answers._assignment = {
    memberId: assignedMember.id,
    name: assignedMember.name,
    email: assignedMember.email
  };
  if (booking.meetingMethod === 'Google Meet' && !db.user.googleCalendarConnected) {
    throw new Error('Connect Google Calendar before using Google Meet.');
  }
  const externalMeeting = await createExternalMeeting(db, booking, ev);
  if (externalMeeting) {
    booking.meetingUrl = externalMeeting.url;
    booking.externalMeetingId = externalMeeting.id;
    booking.externalMeetingProvider = externalMeeting.provider;
    if (externalMeeting.hostUrl) {
      booking.answers ||= {};
      booking.answers._meetingHostUrl = externalMeeting.hostUrl;
    }
  }
  try {
    const googleEvent = await createGoogleCalendarEvent(db, booking, ev);
    if (googleEvent) {
      booking.googleCalendarEventId = googleEvent.id;
      booking.googleCalendarHtmlLink = googleEvent.htmlLink;
      booking.googleMeetLink = googleEvent.hangoutLink || googleEvent.conferenceData?.entryPoints?.find(p => p.entryPointType === 'video')?.uri;
      booking.calendarSyncStatus = 'synced';
    }
  } catch (error) {
    booking.calendarSyncStatus = 'failed';
    booking.calendarSyncError = error.message;
  }
  db.bookings.push(booking);
  const savedState = await writeDb(db);
  const savedBooking = savedState.bookings.find(b => b.id === booking.id) || booking;
  let checkoutUrl = '';
  if (Number(ev.price || 0) > 0 && stripeCheckoutEnabled(savedState)) {
    try {
      const checkout = await createStripeCheckoutSession(savedState, savedBooking, ev);
      await recordStripeCheckout(savedState, savedBooking, checkout, ev);
      savedBooking.answers ||= {};
      savedBooking.answers._payment = {
        provider: 'stripe',
        status: 'checkout_created',
        checkoutSessionId: checkout?.id || '',
        checkoutUrl: checkout?.url || '',
        amountCents: cents(ev.price),
        currency: stripeCurrency(savedState).toUpperCase(),
        createdAt: new Date().toISOString()
      };
      checkoutUrl = checkout?.url || '';
    } catch (error) {
      savedBooking.paymentStatus = 'payment_setup_failed';
      savedBooking.answers ||= {};
      savedBooking.answers._payment = {
        provider: 'stripe',
        status: 'checkout_failed',
        error: error.message,
        amountCents: cents(ev.price),
        currency: stripeCurrency(savedState).toUpperCase(),
        createdAt: new Date().toISOString()
      };
    }
  } else if (Number(ev.price || 0) > 0) {
    savedBooking.answers ||= {};
    savedBooking.answers._payment = {
      provider: 'mock',
      status: 'mock_paid',
      amountCents: cents(ev.price),
      currency: String(savedState.settings?.billing?.currency || 'USD').toUpperCase(),
      createdAt: new Date().toISOString()
    };
  }
  savedState.settings = normalizeSettings(savedState.settings);
  if (savedState.settings.preferences.emailConfirmations) {
    const emailResults = await sendBookingEmails(savedState, savedBooking, ev).catch(error => {
      console.error('Booking email task failed:', error.message);
      return { guest: { error: error.message }, host: { error: error.message } };
    });
    applyBookingEmailStatus(savedBooking, 'confirmation', emailResults);
  } else {
    applyBookingEmailStatus(savedBooking, 'confirmation', { guest: { skipped: true }, host: { skipped: true } });
  }
  const finalState = await writeDb(savedState);
  await writeAuditLog(finalState.user.id, 'booking.created', 'booking', savedBooking.id, {
    actor: 'guest',
    eventTypeId: savedBooking.eventTypeId,
    paymentStatus: savedBooking.paymentStatus
  });
  return { booking: savedBooking, checkoutUrl, state: publicState(finalState) };
}

export function publicState(db) {
  db.settings = normalizeSettings(db.settings);
  db.settings.billing.checkoutReady = Boolean(stripeSecretKey);
  db.availability.overrides ||= db.settings.dateOverrides || [];
  return {
    user: db.user,
    eventTypes: (db.eventTypes || []).map(event => ({
      ...event,
      eventFormat: eventFormat(event.eventFormat, db.team?.eventRouting?.[event.id]?.mode),
      capacity: Math.max(1, Number(event.capacity || 1))
    })),
    availability: db.availability,
    integrations: decorateIntegrations(db),
    team: normalizeTeam(db),
    settings: db.settings,
    aiUsage: aiUsagePublic(db),
    bookings: db.bookings,
    contacts: normalizeContacts(db),
    access: db.access || null,
    workspaces: db.workspaces || null
  };
}

export function publicBookingState(db) {
  const team = normalizeTeam(db);
  const state = publicState(db);
  return {
    ...state,
    user: {
      id: state.user.id,
      name: state.user.name,
      title: state.user.title,
      slug: state.user.slug,
      timezone: state.user.timezone,
      country: state.user.country,
      welcomeMessage: state.user.welcomeMessage,
      picture: state.user.picture,
      googleCalendarConnected: state.user.googleCalendarConnected
    },
    integrations: [],
    team: {
      name: team.name,
      members: team.members.filter(member => member.active).map(member => ({
        id: member.id,
        name: member.name,
        role: member.role,
        active: true
      })),
      eventRouting: team.eventRouting
    },
    bookings: [],
    contacts: [],
    access: null,
    workspaces: null
  };
}
