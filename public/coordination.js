const root = document.getElementById('coordRoot');
const params = new URLSearchParams(location.search);
const id = params.get('id');
const participantId = params.get('p');
const token = params.get('token');

const esc = (value = '') => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const base = `/api/public/coordination/${encodeURIComponent(id)}`;
const query = `?p=${encodeURIComponent(participantId)}&token=${encodeURIComponent(token)}`;

const I_CAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" style="vertical-align:-3px"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>';
const growthCta = '<div class="coord-cta"><p>Coordinating your own plans?</p><a href="/signup">Create a free Orbit account →</a></div>';
const initials = (name = '') => name.trim().split(/\s+/).map(p => p[0] || '').join('').slice(0, 2).toUpperCase() || '?';

// answers[decisionId][optionId] = 'yes' | 'no' | null
const answers = {};

function statusScreen(icon, title, body, cta = '') {
  root.innerHTML = `<div class="coord-status"><div style="font-size:34px">${icon}</div><h2>${esc(title)}</h2><p class="coord-sub">${esc(body)}</p></div>${cta}`;
}

function decisionSection(decision) {
  const kind = decision.kind;
  const yesLabel = kind === 'time' ? 'Works' : "I'm in";
  const noLabel = kind === 'time' ? "Can't" : 'Pass';
  const answered = answers[decision.id] || {};
  return `
    <section class="coord-decision" data-decision="${decision.id}">
      <p class="coord-decision-prompt">${esc(decision.prompt)}</p>
      <div class="coord-decision-options">
        ${decision.options.map(option => `
          <div class="coord-option">
            <strong>${esc(option.label)}</strong>
            <span class="coord-choice">
              <button type="button" data-decision="${decision.id}" data-option="${option.id}" data-answer="yes" aria-pressed="${answered[option.id] === 'yes'}">${yesLabel}</button>
              <button type="button" data-decision="${decision.id}" data-option="${option.id}" data-answer="no" aria-pressed="${answered[option.id] === 'no'}">${noLabel}</button>
            </span>
          </div>`).join('')}
      </div>
    </section>`;
}

function render(view) {
  const decisions = view.decisions || [];
  if ((view.status === 'scheduled' || view.status === 'decided')) {
    const closed = decisions.filter(d => d.decision);
    const lines = closed.map(d => `${d.prompt} ${d.decision.label}`).join(' · ');
    const body = view.multiDecision
      ? `${view.ownerName} closed the plan for "${view.goal}": ${lines}.`
      : `${view.ownerName} ${view.status === 'scheduled' ? 'scheduled' : 'chose'} ${closed[0]?.decision.label || ''} for "${view.goal}".`;
    return statusScreen('✅', 'It is confirmed', body, growthCta);
  }
  if (['cancelled', 'expired'].includes(view.status)) {
    return statusScreen('—', 'This coordination is closed', `"${view.goal}" is no longer collecting responses.`);
  }

  const alreadyResponded = Boolean(view.participant.respondedAt);
  for (const decision of decisions) {
    answers[decision.id] = {};
    for (const option of decision.options) answers[decision.id][option.id] = decision.responses?.[option.id] || null;
  }

  const othersLine = view.othersTotal > 0
    ? `${view.othersResponded} of ${view.othersTotal} other guest${view.othersTotal === 1 ? '' : 's'} responded so far.`
    : 'You are the first to respond.';

  const hasTime = decisions.some(d => d.kind === 'time');
  const justConnected = params.get('connected') === '1';
  const calendarError = params.get('error') === 'calendar';
  const banner = !hasTime
    ? ''
    : view.participant.autoFilled
      ? `<div class="coord-banner coord-banner-ok">${justConnected ? '✓ We checked your calendar and filled the times in. Review and send.' : '✓ Filled from your calendar. Review and send.'}</div>`
      : calendarError
        ? `<div class="coord-banner coord-banner-warn">We couldn't read your calendar. Mark your times below instead.</div>`
        : `<button type="button" class="coord-connect" id="coordConnect">${I_CAL} Connect Google Calendar to fill the times in automatically</button>`;
  const intro = view.multiDecision
    ? `Hi ${esc(view.participant.name)}, help decide ${decisions.length} things for "${esc(view.goal)}".`
    : `Hi ${esc(view.participant.name)}, ${hasTime ? 'mark the times that work for you' : 'pick the options you like'}.`;

  root.innerHTML = `
    <div class="coord-host">
      <span class="coord-host-avatar">${esc(initials(view.ownerName))}</span>
      <div><p class="coord-eyebrow">${esc(view.ownerName)} is coordinating</p><h1 class="coord-title">${esc(view.goal)}</h1></div>
    </div>
    <p class="coord-sub">${intro}</p>
    <p class="coord-others">${esc(othersLine)}</p>
    ${banner}
    <div id="coordDecisions">${decisions.map(decisionSection).join('')}</div>
    <textarea class="coord-note" id="coordNote" rows="2" maxlength="500" placeholder="Add a note for ${esc(view.ownerName)} (optional)">${esc(view.participant.note || '')}</textarea>
    <button class="lime-btn coord-submit" id="coordSubmit">${alreadyResponded ? 'Update my response' : 'Send my response'}</button>
    <p class="coord-meta coord-error" id="coordFeedback" hidden></p>`;

  const connectButton = document.getElementById('coordConnect');
  if (connectButton) connectButton.onclick = () => { location.href = `${base}/connect${query}`; };

  root.querySelectorAll('.coord-choice button').forEach(button => {
    button.onclick = () => {
      const { decision: decisionId, option: optionId, answer } = button.dataset;
      answers[decisionId] ||= {};
      answers[decisionId][optionId] = answers[decisionId][optionId] === answer ? null : answer;
      root.querySelectorAll(`.coord-choice button[data-decision="${decisionId}"][data-option="${optionId}"]`).forEach(sibling => {
        sibling.setAttribute('aria-pressed', String(answers[decisionId][optionId] === sibling.dataset.answer));
      });
    };
  });

  document.getElementById('coordSubmit').onclick = submit;
}

async function submit() {
  const button = document.getElementById('coordSubmit');
  const feedback = document.getElementById('coordFeedback');
  const decisions = {};
  let total = 0;
  for (const [decisionId, options] of Object.entries(answers)) {
    const responses = {};
    for (const [optionId, answer] of Object.entries(options)) if (answer) { responses[optionId] = answer; total++; }
    if (Object.keys(responses).length) decisions[decisionId] = responses;
  }
  if (!total) {
    feedback.hidden = false;
    feedback.textContent = 'Mark at least one option before sending.';
    return;
  }
  button.disabled = true;
  button.textContent = 'Sending…';
  try {
    const res = await fetch(`${base}/respond${query}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decisions, note: document.getElementById('coordNote').value })
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not save your response.');
    statusScreen('🎉', 'Thank you', 'Your response is in. The host will close the decisions and let you know.', growthCta);
  } catch (error) {
    button.disabled = false;
    button.textContent = 'Send my response';
    feedback.hidden = false;
    feedback.textContent = error.message;
  }
}

async function load() {
  if (!id || !participantId || !token) {
    return statusScreen('⚠️', 'Invalid link', 'This coordination link is missing information. Please use the link from your email.');
  }
  try {
    const res = await fetch(`${base}${query}`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'This link is invalid or has expired.');
    render(await res.json());
  } catch (error) {
    statusScreen('⚠️', 'Link unavailable', error.message);
  }
}

load();
