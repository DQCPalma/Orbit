import { googleClientId, googleClientSecret } from './config.js';
import { bookingResponseLines } from './email.js';
import { addDays, addMinutesToTime, dayMinutesFromDateTime, localCalendarPart } from './time.js';

export function ensureOAuthStore(db) {
  db.oauthStates ||= {};
  db.googleTokens ||= {};
}

export async function refreshGoogleAccessToken(db, kind = 'calendar') {
  ensureOAuthStore(db);
  const stored = db.googleTokens?.[kind];
  if (!stored?.accessToken) return null;
  if (stored.expiresAt && stored.expiresAt > Date.now() + 60_000) return stored.accessToken;
  if (!stored.refreshToken) return stored.accessToken;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: googleClientId,
      client_secret: googleClientSecret,
      refresh_token: stored.refreshToken,
      grant_type: 'refresh_token'
    })
  });
  const tokens = await tokenRes.json();
  if (!tokenRes.ok) throw new Error(tokens.error_description || tokens.error || 'Google token refresh failed.');

  stored.accessToken = tokens.access_token;
  stored.expiresAt = Date.now() + Number(tokens.expires_in || 0) * 1000;
  stored.scope = tokens.scope || stored.scope;
  return stored.accessToken;
}

export async function googleFreeBusyContext(db, temporal) {
  if (!db.user.googleCalendarConnected || !temporal?.range) return { status: 'not-connected', busyBlocks: [] };
  try {
    const accessToken = await refreshGoogleAccessToken(db, 'calendar');
    if (!accessToken) return { status: 'unavailable', busyBlocks: [] };
    const endExclusive = new Date(`${temporal.range.end}T00:00:00Z`);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const response = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ timeMin: `${temporal.range.start}T00:00:00Z`, timeMax: endExclusive.toISOString(), timeZone: temporal.timezone, items: [{ id: 'primary' }] }),
      signal: AbortSignal.timeout(5000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.message || `Google free/busy failed (${response.status}).`);
    const busyBlocks = (data.calendars?.primary?.busy || []).map(block => {
      const start = localCalendarPart(block.start, temporal.timezone);
      return { date: start.date, start: start.time, durationMinutes: Math.max(1, Math.round((new Date(block.end) - new Date(block.start)) / 60000)), source: 'google-calendar-live' };
    });
    return { status: 'live', busyBlocks };
  } catch (error) {
    console.error('Google free/busy context unavailable:', error.message);
    return { status: 'fallback', busyBlocks: [], error: 'Live calendar availability is temporarily unavailable.' };
  }
}

export async function googleCalendarRequest(db, pathName, options = {}) {
  const accessToken = await refreshGoogleAccessToken(db, 'calendar');
  if (!accessToken) throw new Error('Google Calendar is not connected.');
  const res = await fetch(`https://www.googleapis.com/calendar/v3${pathName}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.error?.errors?.map(error => [error.reason, error.message, error.location].filter(Boolean).join(': ')).filter(Boolean).join('; ');
    const status = [data.error?.status, data.error?.code || res.status].filter(Boolean).join(' ');
    throw new Error(detail || [data.error?.message || data.error_description || 'Google Calendar request failed.', status && `(${status})`].filter(Boolean).join(' '));
  }
  return data;
}

export async function googleBusyIntervals(db, date) {
  if (!db.user.googleCalendarConnected || !db.googleTokens?.calendar?.accessToken) return [];
  try {
    const data = await googleCalendarRequest(db, '/freeBusy', {
      method: 'POST',
      body: JSON.stringify({
        timeMin: `${date}T00:00:00Z`,
        timeMax: `${addDays(date, 1)}T00:00:00Z`,
        items: [{ id: 'primary' }]
      })
    });
    return (data.calendars?.primary?.busy || []).map(b => [dayMinutesFromDateTime(b.start), dayMinutesFromDateTime(b.end)]);
  } catch (error) {
    db.calendarSyncError = error.message;
    return [];
  }
}

export async function createGoogleCalendarEvent(db, booking, ev, options = {}) {
  if (!db.user.googleCalendarConnected || !db.googleTokens?.calendar?.accessToken) return null;
  const timeZone = db.availability.timezone || db.user.timezone || 'Europe/Lisbon';
  const startDateTime = `${booking.date}T${booking.time}:00`;
  const endDateTime = `${booking.date}T${addMinutesToTime(booking.time, ev.duration)}:00`;
  const event = {
    summary: `${ev.name} with ${booking.inviteeName}`,
    description: [
      ev.description,
      '',
      `Invitee: ${booking.inviteeName} <${booking.inviteeEmail}>`,
      ...bookingResponseLines(booking)
    ].filter(Boolean).join('\n'),
    start: { dateTime: startDateTime, timeZone },
    end: { dateTime: endDateTime, timeZone },
    reminders: { useDefault: true }
  };
  if (options.includeAttendee !== false && booking.inviteeEmail) {
    event.attendees = [{ email: booking.inviteeEmail, displayName: booking.inviteeName }];
  }
  if (booking.meetingMethod === 'Google Meet') {
    event.conferenceData = {
      createRequest: {
        requestId: booking.id,
        conferenceSolutionKey: { type: 'hangoutsMeet' }
      }
    };
  } else if (booking.meetingUrl) {
    event.location = booking.meetingUrl;
    event.description += `\n\nJoin ${booking.meetingMethod}: ${booking.meetingUrl}`;
  } else {
    event.location = booking.meetingMethod;
  }
  const sendUpdates = options.sendUpdates || 'all';
  return googleCalendarRequest(db, `/calendars/primary/events?conferenceDataVersion=1&sendUpdates=${encodeURIComponent(sendUpdates)}`, {
    method: 'POST',
    body: JSON.stringify(event)
  });
}

// Free/busy for a raw access token (no stored connection). Used by the public
// coordination flow, where a participant grants read-only availability without
// an Orbit account. Returns busy intervals as { start: Date, end: Date }.
export async function googleFreeBusyIntervals(accessToken, { timeMin, timeMax, timeZone = 'UTC' }) {
  const response = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ timeMin, timeMax, timeZone, items: [{ id: 'primary' }] }),
    signal: AbortSignal.timeout(6000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `Google free/busy failed (${response.status}).`);
  return (data.calendars?.primary?.busy || []).map(block => ({ start: new Date(block.start), end: new Date(block.end) }));
}

export function googleAuthUrl({ redirectUri, scope, state }) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', googleClientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', scope);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('state', state);
  return url.toString();
}

export async function exchangeGoogleCode({ code, redirectUri }) {
  if (!googleClientSecret) {
    throw new Error('GOOGLE_CLIENT_SECRET is not configured.');
  }
  const body = new URLSearchParams({
    code,
    client_id: googleClientId,
    client_secret: googleClientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code'
  });
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const tokens = await tokenRes.json();
  if (!tokenRes.ok) throw new Error(tokens.error_description || tokens.error || 'Google token exchange failed.');

  const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` }
  });
  const profile = await userRes.json();
  if (!userRes.ok) throw new Error(profile.error_description || profile.error || 'Google profile fetch failed.');
  return { tokens, profile };
}
