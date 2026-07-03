function durationLabel(minutes) {
  if (!minutes) return 'usable';
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60}-hour`;
  return `${minutes}-minute`;
}

const DOMAIN_RESPONSES = {
  family: 'I built one family plan that keeps people, care responsibilities, travel, handoffs, and routines aligned.',
  work: 'I built a work plan that protects the priority, sequences dependencies, and reduces context switching.',
  travel: 'I built a door-to-door travel plan covering transport, transfers, local time, recovery, disruptions, and the return home.',
  workforce: 'I built an operational coordination plan around the roster, duty, standby, rest, fatigue, commute, training, and change risk.',
  health: 'I built an appointment plan that includes the responsible people, travel, preparation, reminders, and follow-up.',
  social: 'I found a low-friction way to align the people, time, place, and final confirmation.',
  scheduling: 'I found a practical time and prepared the coordination needed to make the meeting happen.',
  focus: 'I found a protected focus block that avoids the commitments Orbit currently knows about.',
  personal: 'I turned the intention into one clear plan with a realistic next action.',
  general: 'I turned the intention into one clear, coordinated plan.'
};

export function runResponseEngine(intent, context, decision) {
  if (intent.missingInformation?.length) {
    return {
      status: 'needs-clarification',
      answer: intent.missingInformation.length === 1 ? intent.missingInformation[0].question : 'I need a few details before I can coordinate this well.',
      why: 'The missing information could materially change the plan.',
      nextStep: 'Answer the clarification questions.'
    };
  }
  const domain = intent.classification?.domain || intent.category || 'general';
  const window = decision.selectedOption?.recommendedWindow;
  const answer = window
    ? `I found a ${durationLabel(window.durationMinutes)} window on ${window.date} from ${window.start} to ${window.end} that avoids known commitments.`
    : DOMAIN_RESPONSES[domain] || DOMAIN_RESPONSES.general;
  return {
    status: 'ready-for-confirmation',
    answer,
    why: context.intelligence?.consequenceSummary || decision.explanation,
    nextStep: decision.requiresHumanApproval ? 'Review and confirm the proposed actions.' : 'Orbit can continue with the plan.',
    evidence: decision.selectedOption?.evidence || [],
    consequences: context.intelligence?.risks || []
  };
}
