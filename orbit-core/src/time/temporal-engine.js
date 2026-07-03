const DAY = 86400000;
const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const isoDate = date => date.toISOString().slice(0, 10);
const startOfDay = date => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

function nextWeekday(now, target) {
  const delta = (target - now.getUTCDay() + 7) % 7 || 7;
  return new Date(now.getTime() + delta * DAY);
}

export function resolveTemporalIntent(text, { now = new Date().toISOString(), timezone = 'UTC' } = {}) {
  const base = startOfDay(new Date(now));
  const lower = String(text).toLowerCase();
  let start = null;
  let end = null;
  let precision = 'unspecified';

  if (/\btoday\b/.test(lower)) { start = base; end = base; precision = 'day'; }
  else if (/\btomorrow\b/.test(lower)) { start = new Date(base.getTime() + DAY); end = start; precision = 'day'; }
  else if (/\bnext week\b/.test(lower)) {
    const daysUntilMonday = (8 - base.getUTCDay()) % 7 || 7;
    start = new Date(base.getTime() + daysUntilMonday * DAY); end = new Date(start.getTime() + 6 * DAY); precision = 'week';
  } else {
    const weekday = weekdays.findIndex(day => new RegExp(`\\b(?:next\\s+)?${day}\\b`).test(lower));
    if (weekday >= 0) { start = nextWeekday(base, weekday); end = start; precision = 'day'; }
    const month = months.findIndex(name => new RegExp(`\\b${name}\\b`).test(lower));
    if (month >= 0) {
      const year = month < base.getUTCMonth() ? base.getUTCFullYear() + 1 : base.getUTCFullYear();
      start = new Date(Date.UTC(year, month, 1)); end = new Date(Date.UTC(year, month + 1, 0)); precision = 'month';
    }
  }

  const durationMatch = lower.match(/\b(\d+|one|two|three|four|five|six|seven|eight)\s*(minutes?|mins?|hours?|hrs?)\b/);
  const numberWords = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
  const durationValue = durationMatch ? (numberWords[durationMatch[1]] || Number(durationMatch[1])) : null;
  const durationMinutes = durationMatch ? durationValue * (/hour|hr/.test(durationMatch[2]) ? 60 : 1) : null;
  const period = /\bmorning\b/.test(lower) ? { label: 'morning', start: '08:00', end: '12:00' }
    : /\bafternoon\b/.test(lower) ? { label: 'afternoon', start: '12:00', end: '17:00' }
      : /\bevening|tonight\b/.test(lower) ? { label: 'evening', start: '17:00', end: '21:00' }
        : null;

  return {
    timezone,
    range: start ? { start: isoDate(start), end: isoDate(end) } : null,
    precision,
    durationMinutes,
    preferredPeriod: period,
    resolved: Boolean(start || durationMinutes || period),
    explanation: start ? `Interpreted the requested time as ${precision} ${isoDate(start)}${isoDate(end) !== isoDate(start) ? ` to ${isoDate(end)}` : ''} in ${timezone}.` : 'No concrete date range was inferred.'
  };
}

function minutes(value) { const [hour, minute] = String(value).split(':').map(Number); return hour * 60 + minute; }
function time(value) { return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`; }

export function findFeasibleWindows(temporal, calendar, { limit = 6 } = {}) {
  if (!temporal.range) return [];
  const duration = temporal.durationMinutes || 60;
  const weekly = calendar?.availability?.weekly || [];
  const busy = calendar?.busyBlocks || [];
  const windows = [];
  for (let cursor = new Date(`${temporal.range.start}T00:00:00Z`), end = new Date(`${temporal.range.end}T00:00:00Z`); cursor <= end && windows.length < limit; cursor = new Date(cursor.getTime() + DAY)) {
    const date = isoDate(cursor);
    const rule = weekly.find(item => Number(item.day) === cursor.getUTCDay());
    if (!rule?.enabled) continue;
    for (const range of rule.ranges || []) {
      let start = Math.max(minutes(range[0]), temporal.preferredPeriod ? minutes(temporal.preferredPeriod.start) : 0);
      const endMinute = Math.min(minutes(range[1]), temporal.preferredPeriod ? minutes(temporal.preferredPeriod.end) : 24 * 60);
      while (start + duration <= endMinute && windows.length < limit) {
        const conflict = busy.some(block => block.date === date && start < minutes(block.start) + Number(block.durationMinutes || 30) && start + duration > minutes(block.start));
        if (!conflict) windows.push({ date, start: time(start), end: time(start + duration), durationMinutes: duration, timezone: temporal.timezone });
        start += 30;
      }
    }
  }
  return windows;
}
