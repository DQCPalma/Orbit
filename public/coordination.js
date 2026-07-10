const root = document.getElementById('coordRoot');
const params = new URLSearchParams(location.search);
const id = params.get('id');
const participantId = params.get('p');
const token = params.get('token');

const esc = (value = '') => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const base = `/api/public/coordination/${encodeURIComponent(id)}`;
const query = `?p=${encodeURIComponent(participantId)}&token=${encodeURIComponent(token)}`;

const answers = {};

function statusScreen(icon, title, body) {
  root.innerHTML = `<div class="coord-status"><div style="font-size:34px">${icon}</div><h2>${esc(title)}</h2><p class="coord-sub">${esc(body)}</p></div>`;
}

function render(view) {
  if (view.status === 'scheduled' && view.decision) {
    return statusScreen('✅', 'It is confirmed', `${view.ownerName} scheduled "${view.goal}" for ${view.decision.label}. It is on the calendar.`);
  }
  if (['cancelled', 'expired'].includes(view.status)) {
    return statusScreen('—', 'This coordination is closed', `"${view.goal}" is no longer collecting responses.`);
  }
  const alreadyResponded = Boolean(view.participant.respondedAt);
  for (const option of view.options) answers[option.id] = view.participant.responses?.[option.id] || null;

  const othersLine = view.othersTotal > 0
    ? `${view.othersResponded} of ${view.othersTotal} other guest${view.othersTotal === 1 ? '' : 's'} responded so far.`
    : 'You are the first to respond.';

  root.innerHTML = `
    <p class="coord-eyebrow">${esc(view.ownerName)} is coordinating</p>
    <h1 class="coord-title">${esc(view.goal)}</h1>
    <p class="coord-sub">Hi ${esc(view.participant.name)}, mark the times that work for you.</p>
    <p class="coord-others">${esc(othersLine)}</p>
    <div id="coordOptions">
      ${view.options.map(option => `
        <div class="coord-option">
          <strong>${esc(option.label)}</strong>
          <span class="coord-choice">
            <button type="button" data-option="${option.id}" data-answer="yes" aria-pressed="${answers[option.id] === 'yes'}">Works</button>
            <button type="button" data-option="${option.id}" data-answer="no" aria-pressed="${answers[option.id] === 'no'}">Can't</button>
          </span>
        </div>`).join('')}
    </div>
    <textarea class="coord-note" id="coordNote" rows="2" maxlength="500" placeholder="Add a note for ${esc(view.ownerName)} (optional)">${esc(view.participant.note || '')}</textarea>
    <button class="lime-btn coord-submit" id="coordSubmit">${alreadyResponded ? 'Update my response' : 'Send my response'}</button>
    <p class="coord-meta coord-error" id="coordFeedback" hidden></p>`;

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
    statusScreen('🎉', 'Thank you', 'Your response is in. The host will confirm a time and let you know.');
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
