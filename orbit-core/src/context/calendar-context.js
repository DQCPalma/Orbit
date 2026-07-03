export function buildCalendarContext({ bookings = [], eventTypes = [], availability = {}, providers = [] } = {}) {
  const durationByType = new Map(eventTypes.map(item => [item.id, Number(item.duration || item.durationMinutes || 30)]));
  const events = bookings
    .filter(item => item.status !== 'canceled')
    .map(item => ({
      id: item.id,
      date: item.date,
      start: item.time,
      durationMinutes: durationByType.get(item.eventTypeId) || 30,
      status: item.status,
      source: item.googleCalendarEventId ? 'google-calendar' : item.externalMeetingProvider || 'orbit'
    }));
  return {
    mode: 'read-only',
    providers: [...new Set(providers)],
    timezone: availability.timezone || 'UTC',
    availability: { weekly: availability.weekly || [], rules: availability.rules || {}, overrides: availability.overrides || [] },
    events,
    busyBlocks: events.map(event => ({ date: event.date, start: event.start, durationMinutes: event.durationMinutes, source: event.source }))
  };
}
