const includes = (text, pattern) => pattern.test(String(text || ''));

const PLAYBOOKS = {
  family: {
    outcomes: ['everyone knows what is happening', 'care responsibilities remain covered', 'transitions and travel time are realistic'],
    guardrails: ['protect school, sleep, medical, and care commitments', 'do not assign responsibility without agreement'],
    impacts: ['dependants', 'care coverage', 'shared transport', 'family routines'],
    steps: ['Confirm every person and non-negotiable commitment', 'Map pickups, drop-offs, travel, and responsible adults', 'Protect transition buffers and family routines', 'Share one clear family plan', 'Watch for changes that break a handoff']
  },
  work: {
    outcomes: ['the priority has protected time', 'dependencies are visible', 'interruptions are reduced'],
    guardrails: ['protect existing commitments', 'preserve recovery and personal boundaries', 'do not create meetings when asynchronous work is sufficient'],
    impacts: ['focus', 'deadlines', 'dependencies', 'context switching'],
    steps: ['Identify the outcome that matters most', 'Protect the best working block', 'Sequence dependencies before the deadline', 'Reduce avoidable meetings and context switches', 'Prepare one concise update for affected people']
  },
  focus: {
    outcomes: ['one meaningful uninterrupted block exists', 'the block is defended from avoidable interruption'],
    guardrails: ['avoid fragmenting focus into unusable pieces', 'do not displace higher-priority commitments'],
    impacts: ['attention', 'energy', 'adjacent commitments'],
    steps: ['Find a genuinely uninterrupted block', 'Check the commitments immediately before and after it', 'Protect the time with a clear purpose', 'Keep lower-priority work outside the block']
  },
  travel: {
    outcomes: ['the full door-to-door journey is coherent', 'connections and transfers have workable buffers', 'every traveller can complete the plan'],
    guardrails: ['account for time zones and local arrival time', 'protect connection, transfer, check-in, and recovery buffers', 'keep disruption alternatives visible'],
    impacts: ['transport', 'accommodation', 'transfers', 'time zones', 'recovery'],
    steps: ['Confirm travellers, dates, documents, and non-negotiables', 'Build the door-to-door outbound journey', 'Align accommodation, transfers, and local time', 'Protect arrival and recovery buffers', 'Prepare a disruption path for delays or missed connections', 'Coordinate the return journey and home commitments']
  },
  health: {
    outcomes: ['the right person reaches the appointment prepared and on time', 'care and transport responsibilities are covered'],
    guardrails: ['do not infer clinical urgency', 'preserve guardian authority and privacy', 'add realistic travel and preparation time'],
    impacts: ['care', 'transport', 'privacy', 'follow-up'],
    steps: ['Confirm the patient, responsible adult, and appointment need', 'Find a suitable slot with travel time', 'Prepare required information and reminders', 'Coordinate follow-up without exposing private details']
  },
  workforce: {
    outcomes: ['the duty is operationally covered', 'qualification and availability constraints are respected', 'rest remains protected'],
    guardrails: ['treat published roster and operator systems as authoritative', 'never declare legal or operational fitness', 'flag fatigue, rest, standby, commute, positioning, and time-zone risk for human review'],
    impacts: ['duty', 'rest', 'fatigue', 'commute', 'standby', 'training', 'crew legality'],
    steps: ['Load the published roster and latest operational changes', 'Separate duty, standby, positioning, training, and personal commitments', 'Review qualifications, rest, cumulative duty, circadian and time-zone exposure', 'Coordinate commute, hotels, transport, and recovery', 'Escalate legality or fatigue uncertainty to the operator', 'Keep a change plan ready for delays and reassignment']
  },
  social: {
    outcomes: ['participants can agree with minimal back-and-forth', 'time and place work as one plan'],
    guardrails: ['do not commit other people without consent', 'keep the decision simple'],
    impacts: ['participants', 'travel', 'venue', 'shared preferences']
  },
  scheduling: {
    outcomes: ['the meeting has a clear purpose and a conflict-free time', 'participants know what is expected'],
    guardrails: ['prefer fewer meetings', 'protect preparation and travel buffers'],
    impacts: ['participants', 'focus', 'preparation', 'follow-up']
  },
  personal: {
    outcomes: ['the intended outcome has a realistic next action', 'the plan fits the rest of the person’s life'],
    guardrails: ['protect existing commitments and recovery', 'avoid adding administration'],
    impacts: ['time', 'energy', 'dependencies']
  },
  general: {
    outcomes: ['the intention becomes one clear and achievable plan'],
    guardrails: ['surface material uncertainty', 'confirm before consequential action'],
    impacts: ['time', 'people', 'dependencies']
  }
};

export function coordinationType(intent) {
  const text = intent.goal || '';
  if (includes(text, /\b(roster|standby|simulator|flight duty|crew|positioning)\b/i)) return 'aviation-operations';
  if (includes(text, /\b(school|pickup|pick up|drop[- ]?off|babysitter|grandparent|birthday|family routine)\b/i)) return 'family-logistics';
  if (includes(text, /\b(flight|hotel|layover|transfer|airport|trip|holiday|travel)\b/i)) return 'door-to-door-travel';
  if (includes(text, /\b(deadline|project|decision|deliverable|deep work|focus)\b/i)) return 'protected-work';
  if (includes(text, /\b(doctor|clinic|appointment|medical|pediatric|paediatric)\b/i)) return 'care-coordination';
  return `${intent.category || 'general'}-coordination`;
}

export function buildDomainIntelligence(intent, context = {}) {
  const domain = intent.category in PLAYBOOKS ? intent.category : intent.classification?.domain || 'general';
  const playbook = PLAYBOOKS[domain] || PLAYBOOKS.general;
  const text = intent.goal || '';
  const risks = [];
  if (context.calendar?.busyBlocks?.length && intent.temporal?.range) risks.push({ kind: 'calendar-pressure', severity: 'medium', message: 'Known commitments reduce the available room for this plan.' });
  if (domain === 'travel' && includes(text, /\b(layover|connection|transfer|delay)\b/i)) risks.push({ kind: 'connection-risk', severity: 'high', message: 'A disruption could affect downstream transport, accommodation, or arrival commitments.' });
  if (domain === 'workforce') {
    risks.push({ kind: 'operational-authority', severity: 'high', message: 'Roster legality and fitness must be confirmed against the operator’s authoritative system.' });
    if (includes(text, /\b(night|standby|last[- ]minute|delay|time zone|commut)\b/i)) risks.push({ kind: 'fatigue-review', severity: 'high', message: 'Rest, circadian disruption, commute, and cumulative duty require explicit review.' });
  }
  if (domain === 'family' && includes(text, /\b(child|children|school|babysitter|medical)\b/i)) risks.push({ kind: 'care-coverage', severity: 'high', message: 'A responsible adult and every handoff must be confirmed.' });
  return {
    type: coordinationType(intent),
    successCriteria: playbook.outcomes,
    impactsConsidered: playbook.impacts,
    planSteps: playbook.steps || [],
    guardrails: playbook.guardrails,
    risks,
    consequenceSummary: risks.length
      ? `Orbit found ${risks.length} consequence${risks.length === 1 ? '' : 's'} that should remain visible before commitment.`
      : 'No material downstream conflict is visible in the context Orbit currently has.',
    authority: risks.some(risk => risk.severity === 'high') ? 'explicit-human-confirmation' : 'standard-confirmation'
  };
}

export function completionMessage(execution) {
  const window = execution.window;
  const when = window ? `${window.date} from ${window.start} to ${window.end}` : 'the approved plan';
  if (execution.category === 'focus') return `Done — your focus time is protected on ${when}.`;
  if (execution.category === 'workforce') return `Saved — the approved roster coordination for ${when} is recorded. Operational legality still requires confirmation in the operator system.`;
  if (execution.category === 'travel') return `Saved — the approved travel coordination for ${when} is recorded, including its downstream dependencies.`;
  if (execution.category === 'family') return `Done — the approved family commitment for ${when} is coordinated.`;
  return `Done — ${execution.title} is coordinated for ${when}.`;
}
