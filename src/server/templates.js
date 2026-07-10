// RFC-002 domain template registry. Adding an archetype is data here — the
// coordination machine (invites, responses, convergence, reminders, decide,
// emails, inbox) is untouched. Each template parameterizes one coordination:
// its decision kind ('time' proposes calendar windows; 'choice' votes among
// named options the owner supplies), category, and sensible defaults.
export const COORDINATION_TEMPLATES = [
  {
    id: 'dinner', label: 'Dinner', icon: 'utensils', decisionKind: 'time', category: 'social',
    defaultDurationMinutes: 120, defaultDeadlineDays: 5,
    goalPlaceholder: 'Dinner with the team', description: 'Find an evening that works for the group.'
  },
  {
    id: 'meeting', label: 'Meeting', icon: 'users', decisionKind: 'time', category: 'work',
    defaultDurationMinutes: 45, defaultDeadlineDays: 3,
    goalPlaceholder: 'Project kickoff', description: 'Land a meeting time across everyone.'
  },
  {
    id: 'call', label: 'Call', icon: 'video', decisionKind: 'time', category: 'work',
    defaultDurationMinutes: 30, defaultDeadlineDays: 2,
    goalPlaceholder: 'Quick sync', description: 'A short call that fits every calendar.'
  },
  {
    id: 'family-time', label: 'Family time', icon: 'home', decisionKind: 'time', category: 'family',
    defaultDurationMinutes: 180, defaultDeadlineDays: 7,
    goalPlaceholder: 'Sunday lunch with family', description: 'A block of time the whole family can make.'
  },
  {
    id: 'weekend-plan', label: 'Weekend plan', icon: 'cal', decisionKind: 'time', category: 'social',
    defaultDurationMinutes: 240, defaultDeadlineDays: 10,
    goalPlaceholder: 'Weekend hike', description: 'Pick the weekend window that suits everyone.'
  },
  {
    id: 'trip-destination', label: 'Trip destination', icon: 'globe', decisionKind: 'choice', category: 'travel',
    defaultDeadlineDays: 10, optionPrompt: 'Lisbon\nPorto\nMadrid',
    goalPlaceholder: 'Where should we go?', description: 'Vote on where the trip should be.'
  },
  {
    id: 'party-venue', label: 'Party venue', icon: 'spark', decisionKind: 'choice', category: 'celebration',
    defaultDeadlineDays: 7, optionPrompt: 'Rooftop bar\nBeach house\nDowntown loft',
    goalPlaceholder: 'Where should we celebrate?', description: 'Let the group pick the place.'
  },
  {
    id: 'restaurant-pick', label: 'Restaurant pick', icon: 'utensils', decisionKind: 'choice', category: 'social',
    defaultDeadlineDays: 3, optionPrompt: 'Italian on Main St\nThe sushi place\nThat new taqueria',
    goalPlaceholder: 'Where should we eat?', description: 'Vote among a few restaurants.'
  },
  {
    id: 'wedding-date', label: 'Wedding date shortlist', icon: 'heart', decisionKind: 'choice', category: 'celebration',
    defaultDeadlineDays: 21, optionPrompt: 'Saturday, June 6\nSaturday, June 20\nSaturday, July 4',
    goalPlaceholder: 'Which date works for the family?', description: 'Narrow the date with the people who matter.'
  },
  {
    id: 'gift-decision', label: 'Group gift', icon: 'spark', decisionKind: 'choice', category: 'social',
    defaultDeadlineDays: 5, optionPrompt: 'Concert tickets\nWeekend getaway\nCustom watch',
    goalPlaceholder: 'What should we get them?', description: 'Decide on a group gift together.'
  },
  // Multi-decision archetypes (RFC-003): one coordination, several decisions.
  {
    id: 'trip', label: 'Trip', icon: 'globe', category: 'travel', multi: true,
    defaultDurationMinutes: 240, defaultDeadlineDays: 14,
    goalPlaceholder: 'Team trip', description: 'Plan a trip: dates, destination, and budget together.',
    decisions: [
      { key: 'dates', kind: 'time', prompt: 'When should we go?' },
      { key: 'destination', kind: 'choice', prompt: 'Where to?', optionPrompt: 'Lisbon\nPorto\nMadrid', defaultOptions: ['Lisbon', 'Porto', 'Madrid'] },
      { key: 'budget', kind: 'choice', prompt: 'What budget?', optionPrompt: 'Budget-friendly\nMid-range\nSplurge', defaultOptions: ['Budget-friendly', 'Mid-range', 'Splurge'] }
    ]
  },
  {
    id: 'party', label: 'Party', icon: 'spark', category: 'celebration', multi: true,
    defaultDurationMinutes: 180, defaultDeadlineDays: 10,
    goalPlaceholder: 'Birthday party', description: 'Plan a party: pick a date and a venue.',
    decisions: [
      { key: 'date', kind: 'time', prompt: 'When?' },
      { key: 'venue', kind: 'choice', prompt: 'Where?', optionPrompt: 'Rooftop bar\nBeach house\nDowntown loft', defaultOptions: ['Rooftop bar', 'Beach house', 'Downtown loft'] }
    ]
  },
  {
    id: 'wedding', label: 'Wedding', icon: 'heart', category: 'celebration', multi: true,
    defaultDeadlineDays: 21,
    goalPlaceholder: 'Our wedding', description: 'Coordinate the big decisions with the family.',
    decisions: [
      { key: 'date', kind: 'choice', prompt: 'Which date?', optionPrompt: 'Saturday, June 6\nSaturday, June 20\nSaturday, July 4', defaultOptions: ['Saturday, June 6', 'Saturday, June 20', 'Saturday, July 4'] },
      { key: 'venue', kind: 'choice', prompt: 'Which venue?', optionPrompt: 'The vineyard\nThe beach club\nThe garden estate', defaultOptions: ['The vineyard', 'The beach club', 'The garden estate'] },
      { key: 'size', kind: 'choice', prompt: 'How big?', optionPrompt: 'Intimate (under 50)\nMedium (50-120)\nLarge (120+)', defaultOptions: ['Intimate (under 50)', 'Medium (50-120)', 'Large (120+)'] }
    ]
  },
  {
    id: 'offsite', label: 'Team offsite', icon: 'users', category: 'work', multi: true,
    defaultDurationMinutes: 480, defaultDeadlineDays: 14,
    goalPlaceholder: 'Q3 team offsite', description: 'Coordinate an offsite: dates and location.',
    decisions: [
      { key: 'dates', kind: 'time', prompt: 'Which days?' },
      { key: 'location', kind: 'choice', prompt: 'Where?', optionPrompt: 'The coast\nThe mountains\nThe city', defaultOptions: ['The coast', 'The mountains', 'The city'] }
    ]
  }
];

export function coordinationTemplate(id) {
  return COORDINATION_TEMPLATES.find(template => template.id === id) || null;
}

export function publicTemplates() {
  return COORDINATION_TEMPLATES.map(({ id, label, icon, decisionKind, category, defaultDurationMinutes, defaultDeadlineDays, optionPrompt, goalPlaceholder, description, multi, decisions }) => ({
    id, label, icon, decisionKind, category, defaultDurationMinutes, defaultDeadlineDays, optionPrompt, goalPlaceholder, description,
    multi: Boolean(multi),
    decisions: (decisions || []).map(d => ({ key: d.key, kind: d.kind, prompt: d.prompt, optionPrompt: d.optionPrompt }))
  }));
}
