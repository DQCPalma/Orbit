function provider(id, collect) {
  return Object.freeze({ id, collect });
}

export const defaultContextProviders = Object.freeze([
  provider('time', ({ request }) => ({ now: request.context?.now || new Date().toISOString(), hints: request.context?.timeHints || [] })),
  provider('timezone', ({ request }) => ({ timezone: request.context?.timezone || request.timezone || 'UTC', source: request.context?.timezone ? 'supplied' : 'default' })),
  provider('calendar', ({ request }) => request.context?.calendar || ({ mode: 'mock', events: request.context?.calendarEvents || [], busyBlocks: request.context?.busyBlocks || [] })),
  provider('location', ({ request, intent }) => ({ current: request.context?.location || null, requested: intent.entities?.location || null, mode: 'mock' })),
  provider('history', ({ request }) => ({ coordinations: request.context?.history || [], patterns: request.context?.patterns || [] })),
  provider('preferences', ({ request, intent }) => ({ saved: request.context?.savedPreferences || [], expressed: intent.preferences || [] }))
]);

export function collectContext(providers, input) {
  return Object.fromEntries(providers.map(item => [item.id, item.collect(input)]));
}
