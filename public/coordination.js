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

const answers = {};

function statusScreen(icon, title, body, cta = '') {
  root.innerHTML = `<div class="coord-status"><div style="font-size:34px">${icon}</div><h2>${esc(title)}</h2><p class="coord-sub">${esc(body)}</p></div>${cta}`;
}

function render(view) {
  if ((view.status === 'scheduled' || view.status === 'decided') && view.decision) {
    const body = view.status === 'scheduled'
      ? `${view.ownerName} scheduled "${view.goal}" for ${view.decision.label}. It is on the calendar.`
      : `${view.ownerName} chose ${view.decision.label} for "${view.goal}".`;
    return statusScreen('✅', 'It is confirmed', body, growthCta);
  }
  if (['cancelled', 'expired'].includes(view.status)) {
    return statusScreen('—', 'This coordination is closed', `"${view.goal}" is no longer collecting responses.`);
  }
  const alreadyResponded = Boolean(view.participant.respondedAt);
  for (const option of view.options) answers[option.id] = view.participant.responses?.[option.id] || null;

  const othersLine = view.othersTotal > 0
    ? `${view.othersResponded} of ${view.othersTotal} other guest${view.othersTotal === 1 ? '' : 's'} responded so far.`
    : 'You are the first to respond.';

  const isTime = (view.decisionKind || 'time') === 'time';
  const justConnected = params.get('connected') === '1';
  const calendarError = params.get('error') === 'calendar';
  const banner = !isTime
    ? ''
    : view.participant.autoFilled
      ? `<div class="coord-banner coord-banner-ok">${justConnected ? '✓ We checked your calendar and filled these in. Review and send.' : '✓ Filled from your calendar. Review and send.'}</div>`
      : calendarError
        ? `<div class="coord-banner coord-banner-warn">We couldn't read your calendar. Mark your times below instead.</div>`
        : `<button type="button" class="coord-connect" id="coordConnect">${I_CAL} Connect Google Calendar to fill this in automatically</button>`;
  const chooseVerb = isTime ? 'mark the times that work for you' : 'pick the options you like';

  root.innerHTML = `
    <div class="coord-host">
      <span class="coord-host-avatar">${esc(initials(view.ownerName))}</span>
      <div><p class="coord-eyebrow">${esc(view.ownerName)} is coordinating</p><h1 class="coord-title">${esc(view.goal)}</h1></div>
    </div>
    <p class="coord-sub">Hi ${esc(view.participant.name)}, ${chooseVerb}.</p>
    <p class="coord-others">${esc(othersLine)}</p>
    ${banner}
    <div id="coordOptions">
      ${view.options.map(option => `
        <div class="coord-option">
          <strong>${esc(option.label)}</strong>
          <span class="coord-choice">
            <button type="button" data-option="${option.id}" data-answer="yes" aria-pressed="${answers[option.id] === 'yes'}">${isTime ? 'Works' : "I'm in"}</button>
            <button type="button" data-option="${option.id}" data-answer="no" aria-pressed="${answers[option.id] === 'no'}">${isTime ? "Can't" : 'Pass'}</button>
          </span>
        </div>`).join('')}
    </div>
    <textarea class="coord-note" id="coordNote" rows="2" maxlength="500" placeholder="Add a note for ${esc(view.ownerName)} (optional)">${esc(view.participant.note || '')}</textarea>
    <button class="lime-btn coord-submit" id="coordSubmit">${alreadyResponded ? 'Update my response' : 'Send my response'}</button>
    <p class="coord-meta coord-error" id="coordFeedback" hidden></p>`;

  const connectButton = document.getElementById('coordConnect');
  if (connectButton) connectButton.onclick = () => { location.href = `${base}/connect${query}`; };

  root.querySelectorAll('.coord-choice button').forEach(button => {
    button.onclick = () => {
      const optionId = button.dataset.option;
      answers[optionId] = answers[optionId] === button.dataset.answer ? null : button.dataset.answer;
      root.querySelectorAll(`.coord-choice button[data-option="${optionId}"]`).forEach(sibling => {
        sibling.setAttribute('aria-pressed', String(answers[sibling.dataset.option] === sibling.dataset.answer));
      });
    };
  });

  document.getElementById('coordSubmit').onclick = submit;
}

async function submit() {
  const button = document.getElementById('coordSubmit');
  const feedback = document.getElementById('coordFeedback');
  const responses = {};
  for (const [optionId, answer] of Object.entries(answers)) if (answer) responses[optionId] = answer;
  if (!Object.keys(responses).length) {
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
      body: JSON.stringify({ responses, note: document.getElementById('coordNote').value })
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not save your response.');
    statusScreen('🎉', 'Thank you', 'Your response is in. The host will confirm a time and let you know.', growthCta);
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
