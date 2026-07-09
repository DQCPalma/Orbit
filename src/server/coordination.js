import crypto from 'node:crypto';
import { googleOAuthMode } from './config.js';
import { addMinutesToTime, localCalendarPart, clockMinutes, clockValue } from './time.js';
import { googleCalendarRequest } from './google.js';

export async function orbitTodayContext(db) {
  const timezone = db.availability?.timezone || db.user.timezone || 'UTC';
  const nowPart = localCalendarPart(new Date(), timezone);
  const today = nowPart.date;
  const nowMinute = clockMinutes(nowPart.time);
  const durationByType = new Map((db.eventTypes || []).map(item => [item.id, Number(item.duration || 30)]));
  const nameByType = new Map((db.eventTypes || []).map(item => [item.id, item.name]));
  let events = (db.bookings || [])
    .filter(item => item.status !== 'canceled' && item.date === today)
    .map(item => ({
      title: nameByType.get(item.eventTypeId) || 'Orbit commitment',
      start: item.time,
      end: addMinutesToTime(item.time, durationByType.get(item.eventTypeId) || 30),
      source: 'orbit'
    }));
  let liveStatus = db.user.googleCalendarConnected ? 'fallback' : 'not-connected';

  if (db.user.googleCalendarConnected && googleOAuthMode !== 'mock') {
    try {
      const nextDay = new Date(`${today}T00:00:00Z`);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      const query = new URLSearchParams({
        singleEvents: 'true', orderBy: 'startTime', maxResults: '25',
        timeMin: `${today}T00:00:00Z`, timeMax: nextDay.toISOString(), timeZone: timezone
      });
      const data = await googleCalendarRequest(db, `/calendars/primary/events?${query}`);
      events = (data.items || []).filter(item => item.status !== 'cancelled' && item.start?.dateTime).map(item => {
        const start = localCalendarPart(item.start.dateTime, timezone);
        const end = localCalendarPart(item.end.dateTime, timezone);
        return { title: item.summary || 'Busy', start: start.time, end: end.time, source: 'google-calendar' };
      }).filter(item => item.start && item.end);
      liveStatus = 'live';
    } catch (error) {
      console.error('Google today context unavailable:', error.message);
    }
  } else if (db.user.googleCalendarConnected && googleOAuthMode === 'mock') {
    liveStatus = 'live';
  }

  const busy = events.map(event => ({ start: clockMinutes(event.start), end: clockMinutes(event.end) })).sort((a, b) => a.start - b.start);
  const override = (db.availability?.overrides || []).find(item => item.date === today);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const rule = override || (db.availability?.weekly || []).find(item => Number(item.day) === weekday);
  const ranges = rule?.enabled === false ? [] : (rule?.ranges || []);
  const freeWindows = [];
  for (const range of ranges) {
    let cursor = Math.max(clockMinutes(range[0]), nowMinute);
    const rangeEnd = clockMinutes(range[1]);
    for (const block of busy) {
      if (block.end <= cursor || block.start >= rangeEnd) continue;
      if (block.start - cursor >= 30) freeWindows.push({ start: clockValue(cursor), end: clockValue(Math.min(block.start, rangeEnd)), durationMinutes: Math.min(block.start, rangeEnd) - cursor });
      cursor = Math.max(cursor, block.end);
    }
    if (rangeEnd - cursor >= 30) freeWindows.push({ start: clockValue(cursor), end: clockValue(rangeEnd), durationMinutes: rangeEnd - cursor });
  }
  const nextEvent = events.filter(event => clockMinutes(event.end) > nowMinute).sort((a, b) => clockMinutes(a.start) - clockMinutes(b.start))[0] || null;
  return {
    date: today,
    timezone,
    calendar: { connected: Boolean(db.user.googleCalendarConnected), status: liveStatus },
    nextEvent,
    freeWindow: freeWindows[0] || null,
    focusMinutes: freeWindows.reduce((total, window) => total + window.durationMinutes, 0),
    generatedAt: new Date().toISOString()
  };
}

export function memoryWindow(item) {
  const context = item.coordination_context || item.coordinationContext || {};
  const outcome = item.execution_result || item.executionResult || {};
  const window = outcome.window || context.window;
  if (window?.date && window?.start) return window;
  const match = String(item.selected_option || item.selectedOption || '').match(/(\d{4}-\d{2}-\d{2}) at (\d{2}:\d{2})/);
  return match ? { date: match[1], start: match[2], end: null } : null;
}

export function coordinationMemoryInsights(items, domain) {
  const successful = items.filter(item => (item.execution_status || item.executionStatus) === 'executed');
  const relevant = successful.filter(item => {
    const goal = String(item.goal || '').toLowerCase();
    if (domain === 'focus') return goal.includes('focus') || goal.includes('deep work');
    return item.category === domain || goal.includes(domain);
  });
  if (!relevant.length) return [];
  const windows = relevant.map(memoryWindow).filter(Boolean);
  const insights = [];
  if (['focus', 'work'].includes(domain) && windows.length >= 2) {
    const morning = windows.filter(window => clockMinutes(window.start) < 12 * 60).length;
    if (morning / windows.length >= 0.6) insights.push(domain === 'focus' ? 'You usually schedule focus work in the morning.' : 'You usually protect important work in the morning.');
    const durations = windows.map(window => window.end ? clockMinutes(window.end) - clockMinutes(window.start) : 0).filter(value => value > 0);
    if (durations.length >= 2) {
      const typical = Math.round(durations.reduce((total, value) => total + value, 0) / durations.length / 15) * 15;
      insights.push(`You typically protect ${typical >= 60 && typical % 60 === 0 ? `${typical / 60}-hour` : `${typical}-minute`} blocks.`);
    }
  }
  const last = windows[0];
  if (last) {
    const weekday = new Date(`${last.date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    insights.push(`${domain === 'focus' ? 'Last focus session' : 'Last similar coordination'}: ${weekday}.`);
  }
  return insights.slice(0, 3);
}

export function coordinationEventTitle(category, goal) {
  if (category === 'focus') return 'Focus time';
  if (category === 'health') return 'Appointment';
  if (category === 'social') return goal || 'Social plan';
  if (category === 'scheduling') return goal || 'Meeting';
  return goal || 'Coordinated plan';
}

export function coordinationAttendees(intent) {
  return [...new Set(String(intent || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [])].slice(0, 20);
}

export async function executeCoordinationCalendarAction(db, execution) {
  if (googleOAuthMode === 'mock') {
    return {
      provider: 'google-calendar',
      eventId: `mock_${crypto.randomUUID()}`,
      htmlLink: '',
      notificationsSent: execution.attendees.length > 0
    };
  }
  const event = {
    summary: execution.title,
    description: 'Coordinated by Orbit after explicit user confirmation.',
    start: { dateTime: `${execution.window.date}T${execution.window.start}:00`, timeZone: execution.timezone },
    end: { dateTime: `${execution.window.date}T${execution.window.end}:00`, timeZone: execution.timezone },
    visibility: 'private',
    transparency: 'opaque',
    reminders: { useDefault: true },
    extendedProperties: { private: { orbitCoordinationId: execution.coordinationId } }
  };
  if (execution.attendees.length) event.attendees = execution.attendees.map(email => ({ email }));
  const sendUpdates = execution.attendees.length ? 'all' : 'none';
  const created = await googleCalendarRequest(db, `/calendars/primary/events?sendUpdates=${sendUpdates}`, {
    method: 'POST',
    body: JSON.stringify(event),
    signal: AbortSignal.timeout(8000)
  });
  return {
    provider: 'google-calendar',
    eventId: created.id,
    htmlLink: created.htmlLink || '',
    notificationsSent: execution.attendees.length > 0
  };
}
