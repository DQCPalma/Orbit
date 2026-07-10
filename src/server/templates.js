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
  }
];

export function coordinationTemplate(id) {
  return COORDINATION_TEMPLATES.find(template => template.id === id) || null;
}

export function publicTemplates() {
  return COORDINATION_TEMPLATES.map(({ id, label, icon, decisionKind, category, defaultDurationMinutes, defaultDeadlineDays, optionPrompt, goalPlaceholder, description }) => ({
    id, label, icon, decisionKind, category, defaultDurationMinutes, defaultDeadlineDays, optionPrompt, goalPlaceholder, description
  }));
}
