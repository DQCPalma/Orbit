import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const supportRequestsPath = path.join(__dirname, '..', 'data', 'support-requests.json');
process.env.GOOGLE_OAUTH_MODE = 'mock';
process.env.GOOGLE_CLIENT_SECRET = '';
process.env.INTEGRATION_OAUTH_MODE = 'mock';
process.env.DATABASE_PROVIDER = 'json';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.RESEND_API_KEY = '';
process.env.STRIPE_SECRET_KEY = '';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_orbit_e2e';
process.env.TOKEN_ENCRYPTION_KEY = 'orbit-e2e-token-encryption-key';
process.env.ORBIT_SESSION_SECRET = 'orbit-e2e-session-secret';
process.env.CRON_SECRET = 'orbit-e2e-cron-secret';
process.env.LIVEKIT_URL = 'wss://orbit-video.example.test';
process.env.LIVEKIT_API_KEY = 'orbit-e2e-key';
process.env.LIVEKIT_API_SECRET = 'orbit-e2e-secret';

const { encryptToken, decryptToken } = await import('../server.js');
const encryptedToken = encryptToken('google-refresh-token');
assert.match(encryptedToken, /^enc:v1:/);
assert.equal(decryptToken(encryptedToken), 'google-refresh-token');
await removeSupportTestEntries();

const base = 'http://localhost:4173';
for (let i = 0; i < 30; i++) {
  try {
    const res = await fetch(`${base}/api/state`);
    if (res.ok) break;
  } catch {}
  await new Promise(r => setTimeout(r, 200));
}

const chromeDefaults = {
  win32: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  linux: '/usr/bin/google-chrome'
};
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || chromeDefaults[process.platform]
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.addInitScript(() => localStorage.setItem('orbit_e2e_full_product', 'true'));

let failed = null;
try {
  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200);
  assert.ok(health.headers.get('x-request-id'));
  assert.match(health.headers.get('server-timing') || '', /^app;dur=/);
  assert.match(health.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  assert.equal((await health.json()).status, 'ok');
  const manifest = await fetch(`${base}/manifest.webmanifest`);
  assert.equal(manifest.status, 200);
  assert.match(manifest.headers.get('content-type') || '', /manifest\+json/);
  assert.equal((await manifest.json()).display, 'standalone');
  assert.equal((await fetch(`${base}/api/cron/reminders`)).status, 401);
  const cronRun = await fetch(`${base}/api/cron/reminders`, {
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` }
  });
  assert.equal(cronRun.status, 200);
  assert.equal(typeof (await cronRun.json()).checked, 'number');
  await fetch(`${base}/api/dev/reset`, { method: 'POST' });
  const anonymousState = await fetch(`${base}/api/state`);
  assert.equal(anonymousState.status, 401);
  const anonymousOrbitCore = await fetch(`${base}/api/orbit-core/coordinate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ intent: 'Plan a family holiday in August' })
  });
  assert.equal(anonymousOrbitCore.status, 401);
  const spoofedState = await fetch(`${base}/api/state`, {
    headers: { 'X-Orbit-User-Id': crypto.randomUUID() }
  });
  assert.equal(spoofedState.status, 401);
  const invalidWebhook = await fetch(`${base}/api/payments/stripe/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Stripe-Signature': 't=1,v1=invalid' },
    body: JSON.stringify({ id: 'evt_invalid' })
  });
  assert.equal(invalidWebhook.status, 400);
  const webhookPayload = JSON.stringify({
    id: 'evt_orbit_e2e',
    type: 'checkout.session.completed',
    data: { object: { id: 'cs_test', payment_status: 'paid', metadata: {} } }
  });
  const webhookTimestamp = Math.floor(Date.now() / 1000);
  const webhookSignature = crypto
    .createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET)
    .update(`${webhookTimestamp}.${webhookPayload}`)
    .digest('hex');
  const validWebhook = await fetch(`${base}/api/payments/stripe/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Stripe-Signature': `t=${webhookTimestamp},v1=${webhookSignature}`
    },
    body: webhookPayload
  });
  assert.equal(validWebhook.status, 200);
  await page.route('**/api/oauth/google/status', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      clientIdConfigured: true,
      clientSecretConfigured: false,
      mode: 'test',
      authRedirectUri: `${base}/api/auth/google/callback`,
      calendarRedirectUri: `${base}/api/integrations/google-calendar/callback`
    })
  }));
  await page.goto(`${base}/#home`, { waitUntil: 'networkidle' });
  await assertVisible('text=Sign in to manage your schedule');
  await page.click('text=Choose a sign-in method');
  await assertVisible('text=Log in to Orbit');
  await assertVisible('text=Continue with Google');
  assert.equal(await page.locator('[data-action="passkey-login"]').count(), 0, 'Passkey does not compete with Google on login');
  await page.click('[data-action="google-login"]');
  await assertVisible('text=Set up your workspace');

  await page.locator('[data-action="connect-calendar"]').first().click();
  await assertVisible('text=Google Client Secret needed for real calendar sync');

  await page.fill('#onboardingForm input[name="title"]', 'Principal Consultant');
  await page.fill('#onboardingForm input[name="slug"]', 'daniel-carter');
  const finishButtonBox = await page.locator('.onboarding-finish').boundingBox();
  assert.ok(finishButtonBox.width < 240 && finishButtonBox.height < 64);
  await page.click('text=Finish setup');
  await assertVisible('text=Workspace ready');
  await assertVisible('text=What would you like to coordinate today?');
  await assertVisible('text=Life, coordinated.');
  await assertVisible('text=Free today');
  await assertVisible('text=Focus time available');
  await page.click('[data-orbit-home-prompt="I want to organise dinner with friends next week"]');
  assert.equal(await page.locator('#orbitHomeIntent').inputValue(), 'I want to organise dinner with friends next week');
  await page.click('[data-orbit-home-submit]');
  await assertVisible('text=Which friends should be involved?');
  await assertVisible('text=Do you prefer a weekday evening or the weekend?');
  await page.fill('#orbitClarificationForm input[name="participants"]', 'Ana and Bruno');
  await page.fill('#orbitClarificationForm input[name="timePreference"]', 'weekday afternoon');
  await page.click('#orbitClarificationForm button[type="submit"]');
  await assertVisible("text=Orbit's understanding");
  await assertVisible('text=Social coordination');
  await assertVisible('text=Organise dinner');
  await assertVisible('text=Recommended plan');
  await assertVisible('text=I found a');
  await assertVisible('text=between');
  await assertVisible('text=How Orbit would coordinate this');
  await assertVisible('text=Check availability with participants');
  await assertVisible('text=Suggest two time windows');
  assert.equal(await page.getByText('Best shared evening', { exact: true }).count(), 0, 'Home avoids generic runtime plan titles');
  await assertVisible('text=Preview · no actions will be taken');
  await assertVisible('text=Other possible plans');
  await assertVisible('text=Review and confirm');
  await page.click('[data-review-execution]');
  await assertVisible('text=Confirm this action');
  await assertVisible('text=Nothing happens until you confirm.');
  await page.click('[data-confirm-execution]');
  await assertVisible('text=Coordinated');
  await assertVisible('text=Orbit will remember this outcome');
  assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('orbit_recent_coordinations') || '[]')))[0].intent, 'I want to organise dinner with friends next week');
  assert.equal(await page.locator('#orbitHomeResult').getAttribute('aria-busy'), null);
  assert.equal(await page.getByText('Confidence', { exact: false }).count(), 0, 'Home does not expose technical confidence scores');
  await page.click('[data-orbit-home-reset]');
  assert.equal(await page.locator('#orbitHomeResult').isVisible(), false);
  await page.click('[data-nav="scheduling"]');
  await assertVisible('text=Schedule command center');
  await assertVisible('text=Launch readiness');
  await assertVisible('text=core checks');
  const orbitCoreApi = await page.evaluate(async () => {
    const response = await fetch('/api/orbit-core/coordinate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intent: 'Organise dinner with Ana and Bruno next Tuesday afternoon' })
    });
    return { status: response.status, body: await response.json() };
  });
  assert.equal(orbitCoreApi.status, 200);
  assert.equal(orbitCoreApi.body.intent.category, 'social');
  assert.ok(['live', 'fallback', 'not-connected', 'unavailable'].includes(orbitCoreApi.body.context.calendar.liveStatus));
  assert.ok(orbitCoreApi.body.context.history.coordinations.length >= 1, 'coordination memory persists between requests');
  assert.ok(orbitCoreApi.body.options.length >= 1);
  assert.ok(orbitCoreApi.body.recommendedPlan.actions.length >= 1);
  assert.equal(orbitCoreApi.body.execution.requiresConfirmation, true);
  const executionApi = await page.evaluate(async executionToken => {
    const rejectedResponse = await fetch('/api/orbit-core/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ executionToken, confirmed: false }) });
    const confirmedResponse = await fetch('/api/orbit-core/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ executionToken, confirmed: true }) });
    const repeatedResponse = await fetch('/api/orbit-core/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ executionToken, confirmed: true }) });
    return { rejected: { status: rejectedResponse.status, body: await rejectedResponse.json() }, confirmed: { status: confirmedResponse.status, body: await confirmedResponse.json() }, repeated: { status: repeatedResponse.status, body: await repeatedResponse.json() } };
  }, orbitCoreApi.body.execution.token);
  assert.equal(executionApi.rejected.status, 400);
  assert.match(executionApi.rejected.body.error, /confirmation/i);
  assert.equal(executionApi.confirmed.status, 200);
  assert.equal(executionApi.confirmed.body.learned, true);
  assert.match(executionApi.confirmed.body.message, /Done|Saved/);
  assert.equal(executionApi.repeated.body.idempotent, true);
  const memoryInsightApi = await page.evaluate(async () => {
    const coordinate = intent => fetch('/api/orbit-core/coordinate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ intent }) }).then(response => response.json());
    const execute = token => fetch('/api/orbit-core/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ executionToken: token, confirmed: true }) }).then(response => response.json());
    const first = await coordinate('Find two hours of focus time next Monday morning');
    await execute(first.execution.token);
    const second = await coordinate('Find two hours of focus time next Monday morning');
    await execute(second.execution.token);
    return coordinate('Find two hours of focus time next Monday morning');
  });
  assert.ok(memoryInsightApi.memory.insights.some(insight => /usually schedule focus work in the morning/i.test(insight)));
  assert.ok(memoryInsightApi.memory.insights.some(insight => /typically protect 2-hour blocks/i.test(insight)));
  assert.ok(memoryInsightApi.memory.insights.some(insight => /Last focus session:/i.test(insight)));
  const clarificationApi = await page.evaluate(async () => {
    const first = await fetch('/api/orbit-core/coordinate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ intent: 'Book a pediatric appointment' }) }).then(response => response.json());
    const resolved = await fetch('/api/orbit-core/coordinate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ intent: 'Book a pediatric appointment', clarificationAnswers: { participants: 'my child', time: 'tomorrow morning' } }) }).then(response => response.json());
    return { first, resolved };
  });
  assert.equal(clarificationApi.first.status, 'needs-clarification');
  assert.ok(clarificationApi.first.clarification.questions.length >= 1);
  assert.equal(clarificationApi.resolved.status, 'planned');
  assert.equal(clarificationApi.resolved.clarification.required, false);

  // RFC-001 Phase A: group coordination flow (create -> invite -> respond -> converge -> decide).
  const coordinationCreated = await page.evaluate(async () => {
    const response = await fetch('/api/coordinations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        goal: 'Dinner with the team',
        category: 'social',
        durationMinutes: 60,
        participants: [
          { name: 'Ana', email: 'ana@example.com' },
          { name: 'Bruno', email: 'bruno@example.com' }
        ]
      })
    });
    return { status: response.status, body: await response.json() };
  });
  assert.equal(coordinationCreated.status, 201);
  assert.equal(coordinationCreated.body.status, 'collecting');
  assert.ok(coordinationCreated.body.options.length >= 1, 'coordination proposes at least one window');
  assert.equal(coordinationCreated.body.participantCount, 2);
  const coordinationId = coordinationCreated.body.id;
  const coordinationOptions = coordinationCreated.body.options;
  const coordinationParticipants = coordinationCreated.body.participants;
  const coordinationParticipantToken = participantId =>
    crypto.createHmac('sha256', process.env.ORBIT_SESSION_SECRET).update(`coordination:${coordinationId}:${participantId}`).digest('hex').slice(0, 32);

  // Participant view is reachable by tokenized link and must not leak other emails.
  const firstParticipant = coordinationParticipants[0];
  const participantView = await (await fetch(`${base}/api/public/coordination/${coordinationId}?p=${firstParticipant.id}&token=${coordinationParticipantToken(firstParticipant.id)}`)).json();
  assert.equal(participantView.options.length, coordinationOptions.length);
  assert.ok(!JSON.stringify(participantView).includes(coordinationParticipants[1].email), 'participant view must not leak other participant emails');
  assert.equal((await fetch(`${base}/api/public/coordination/${coordinationId}?p=${firstParticipant.id}&token=deadbeef`)).status, 404);

  // Phase B: participant connects Google Calendar (mock) to auto-fill availability.
  const connectResult = await fetch(`${base}/api/public/coordination/${coordinationId}/connect?p=${firstParticipant.id}&token=${coordinationParticipantToken(firstParticipant.id)}`);
  assert.equal(connectResult.status, 200);
  assert.match(connectResult.url, /coordination\.html/);
  const autoFilledView = await (await fetch(`${base}/api/public/coordination/${coordinationId}?p=${firstParticipant.id}&token=${coordinationParticipantToken(firstParticipant.id)}`)).json();
  assert.equal(autoFilledView.participant.autoFilled, true, 'calendar connect marks the participant auto-filled');
  assert.equal(autoFilledView.participant.calendarConnected, true);
  assert.equal(autoFilledView.participant.responses[coordinationOptions[0].id], 'no', 'mock calendar marks the first option busy');
  assert.ok(coordinationOptions.slice(1).every(option => autoFilledView.participant.responses[option.id] === 'yes'), 'mock calendar leaves later options free');
  assert.equal(autoFilledView.participant.respondedAt, null, 'auto-fill stays a draft until the participant sends');

  // Both participants accept the first option (manual send overwrites the draft).
  for (const participant of coordinationParticipants) {
    const respond = await fetch(`${base}/api/public/coordination/${coordinationId}/respond?p=${participant.id}&token=${coordinationParticipantToken(participant.id)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ responses: { [coordinationOptions[0].id]: 'yes' } })
    });
    assert.equal(respond.status, 200);
  }

  // Owner sees convergence: everyone agrees on option 0.
  const coordinationConverged = await page.evaluate(async id => (await fetch(`/api/coordinations/${id}`)).json(), coordinationId);
  assert.equal(coordinationConverged.respondedCount, 2);
  assert.equal(coordinationConverged.convergence.recommendedOptionId, coordinationOptions[0].id);
  assert.equal(coordinationConverged.convergence.allAgree, true);

  // Owner approves; Orbit schedules and records the decision.
  const coordinationDecided = await page.evaluate(async id => {
    const response = await fetch(`/api/coordinations/${id}/decide`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
    return { status: response.status, body: await response.json() };
  }, coordinationId);
  assert.equal(coordinationDecided.status, 200);
  assert.equal(coordinationDecided.body.status, 'scheduled');
  assert.equal(coordinationDecided.body.decision.optionId, coordinationOptions[0].id);

  // The scheduled coordination shows in the owner inbox.
  const coordinationInbox = await page.evaluate(async () => (await fetch('/api/coordinations')).json());
  assert.ok(coordinationInbox.coordinations.some(item => item.id === coordinationId && item.status === 'scheduled'), 'scheduled coordination appears in inbox');

  // Phase C: a second coordination with the same group carries a learned insight.
  const learnedWeekday = new Date(`${coordinationOptions[0].date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
  const secondCoordination = await page.evaluate(async () => (await fetch('/api/coordinations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ goal: 'Second dinner', category: 'social', durationMinutes: 60, participants: [{ name: 'Ana', email: 'ana@example.com' }, { name: 'Bruno', email: 'bruno@example.com' }] })
  })).json());
  assert.ok(typeof secondCoordination.relationInsight === 'string' && secondCoordination.relationInsight.length > 0, 'second coordination surfaces a relational insight');
  assert.match(secondCoordination.relationInsight, new RegExp(learnedWeekday), 'insight reflects the learned weekday');

  // RFC-002: the template registry is available and a 'choice' coordination works end to end.
  const templatesList = await page.evaluate(async () => (await fetch('/api/coordinations/templates')).json());
  assert.ok(templatesList.templates.some(t => t.id === 'trip-destination' && t.decisionKind === 'choice'), 'template registry exposes choice archetypes');
  assert.ok(templatesList.templates.some(t => t.id === 'dinner' && t.decisionKind === 'time'), 'template registry exposes time archetypes');

  const choiceCreated = await page.evaluate(async () => {
    const response = await fetch('/api/coordinations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ templateId: 'trip-destination', goal: 'Where should we go?', participants: [{ name: 'Ana', email: 'ana@example.com' }, { name: 'Bruno', email: 'bruno@example.com' }], options: [{ label: 'Lisbon' }, { label: 'Porto' }, { label: 'Madrid' }] })
    });
    return { status: response.status, body: await response.json() };
  });
  assert.equal(choiceCreated.status, 201);
  assert.equal(choiceCreated.body.decisionKind, 'choice');
  assert.equal(choiceCreated.body.options.length, 3);
  assert.ok(choiceCreated.body.options.every(o => o.label && !o.date), 'choice options are named, not calendar windows');
  const choiceId = choiceCreated.body.id;
  const choiceOptions = choiceCreated.body.options;
  const choiceParticipants = choiceCreated.body.participants;
  const choiceToken = participantId => crypto.createHmac('sha256', process.env.ORBIT_SESSION_SECRET).update(`coordination:${choiceId}:${participantId}`).digest('hex').slice(0, 32);

  // The participant page for a choice coordination offers no calendar connect.
  const choiceConnect = await fetch(`${base}/api/public/coordination/${choiceId}/connect?p=${choiceParticipants[0].id}&token=${choiceToken(choiceParticipants[0].id)}`);
  assert.match(choiceConnect.url, /coordination\.html/, 'choice connect redirects back without OAuth');

  // Everyone votes Lisbon.
  for (const participant of choiceParticipants) {
    const respond = await fetch(`${base}/api/public/coordination/${choiceId}/respond?p=${participant.id}&token=${choiceToken(participant.id)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ responses: { [choiceOptions[0].id]: 'yes' } })
    });
    assert.equal(respond.status, 200);
  }
  // Owner confirms; a choice closes as 'decided' with no calendar event.
  const choiceDecided = await page.evaluate(async id => (await fetch(`/api/coordinations/${id}/decide`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })).json(), choiceId);
  assert.equal(choiceDecided.status, 'decided');
  assert.equal(choiceDecided.decision.label, 'Lisbon');

  // RFC-003: a multi-decision trip (dates -> destination -> budget) end to end.
  assert.ok(templatesList.templates.some(t => t.id === 'trip' && t.multi && t.decisions.length === 3), 'trip is a multi-decision template');
  const tripCreated = await page.evaluate(async () => {
    const response = await fetch('/api/coordinations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        templateId: 'trip', goal: 'Team trip',
        participants: [{ name: 'Ana', email: 'ana@example.com' }, { name: 'Bruno', email: 'bruno@example.com' }],
        decisions: [
          { key: 'destination', options: [{ label: 'Lisbon' }, { label: 'Porto' }, { label: 'Madrid' }] },
          { key: 'budget', options: [{ label: 'Budget-friendly' }, { label: 'Mid-range' }, { label: 'Splurge' }] }
        ]
      })
    });
    return { status: response.status, body: await response.json() };
  });
  assert.equal(tripCreated.status, 201);
  assert.equal(tripCreated.body.multiDecision, true);
  assert.equal(tripCreated.body.decisions.length, 3, 'trip has three decisions');
  assert.equal(tripCreated.body.decisions[0].kind, 'time', 'first trip decision proposes dates');
  assert.equal(tripCreated.body.decisions[1].kind, 'choice');
  assert.ok(tripCreated.body.decisions[1].options.some(o => o.label === 'Lisbon'), 'destination options carried through');
  const tripId = tripCreated.body.id;
  const tripDecisions = tripCreated.body.decisions;
  const tripParticipants = tripCreated.body.participants;
  const tripToken = pid => crypto.createHmac('sha256', process.env.ORBIT_SESSION_SECRET).update(`coordination:${tripId}:${pid}`).digest('hex').slice(0, 32);

  // Both participants answer all three decisions in one submit (yes to option[0] of each).
  for (const participant of tripParticipants) {
    const responses = {};
    for (const decision of tripDecisions) responses[decision.id] = { [decision.options[0].id]: 'yes' };
    const respond = await fetch(`${base}/api/public/coordination/${tripId}/respond?p=${participant.id}&token=${tripToken(participant.id)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decisions: responses })
    });
    assert.equal(respond.status, 200);
  }

  // Owner sees per-decision convergence and closes the whole plan in one call.
  const tripConverged = await page.evaluate(async id => (await fetch(`/api/coordinations/${id}`)).json(), tripId);
  assert.equal(tripConverged.respondedCount, 2);
  assert.ok(tripConverged.decisions.every(d => d.convergence.recommendedOptionId === d.options[0].id), 'each decision recommends option[0]');
  const tripDecided = await page.evaluate(async id => (await fetch(`/api/coordinations/${id}/decide`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmAllRecommended: true }) })).json(), tripId);
  assert.equal(tripDecided.status, 'scheduled', 'a trip with a time decision closes as scheduled');
  assert.ok(tripDecided.decisions.every(d => d.decision), 'every decision is closed');
  assert.equal(tripDecided.decisions[1].decision.label, 'Lisbon');

  await page.goto(`${base}/#orbit-core`, { waitUntil: 'networkidle' });
  await assertVisible('text=Orbit Core Lab');
  await assertVisible('text=What would you like to coordinate?');
  assert.equal(await page.locator('[data-nav="orbit-core"]').count(), 0, 'Orbit Core stays out of main navigation');
  await page.click('[data-orbit-core-prompt="Find two hours for focus work"]');
  await page.click('[data-orbit-core-submit]');
  await assertVisible('text=Generated options');
  await assertVisible('text=Recommended plan');
  await assertVisible('text=Learning signal placeholder');
  assert.ok(await page.locator('.orbit-core-option').count() >= 1);
  await page.goto(`${base}/#home`, { waitUntil: 'networkidle' });
  const expandedSidebarWidth = await page.locator('.sidebar').evaluate(element => element.getBoundingClientRect().width);
  assert.ok(expandedSidebarWidth >= 200, 'sidebar starts expanded');
  await page.click('[data-sidebar-toggle]');
  await page.waitForTimeout(250);
  const collapsedSidebarWidth = await page.locator('.sidebar').evaluate(element => element.getBoundingClientRect().width);
  assert.ok(collapsedSidebarWidth < 100, 'sidebar collapses to icon navigation');
  assert.equal(await page.evaluate(() => localStorage.getItem('orbit_sidebar_collapsed')), 'true');
  await page.click('[data-sidebar-toggle]');
  await page.waitForTimeout(250);
  assert.ok(await page.locator('.sidebar').evaluate(element => element.getBoundingClientRect().width) >= 200, 'sidebar expands again');

  await page.click('[data-nav="profile"]');
  await assertVisible('text=Profile');
  await page.setInputFiles('[data-profile-photo-input]', {
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=', 'base64')
  });
  await page.fill('input[name="title"]', 'Principal Consultant');
  await page.fill('textarea[name="welcomeMessage"]', 'Welcome to my Orbit scheduling page.');
  await page.selectOption('select[name="country"]', { label: 'Portugal' });
  await page.selectOption('select[name="timeFormat"]', { label: '24h' });
  await page.fill('input[name="slug"]', 'daniel-carter');
  await page.click('text=Save profile');
  await assertVisible('text=Profile saved');
  await assert.equal(await page.locator('input[name="title"]').inputValue(), 'Principal Consultant');
  await assertVisible(`text=${base}/daniel-carter`);
  let profileState = await authenticatedState();
  assert.equal(profileState.user.welcomeMessage, 'Welcome to my Orbit scheduling page.');
  assert.match(profileState.user.picture, /^data:image\/png;base64,/);
  await page.goto(`${base}/daniel-carter`, { waitUntil: 'networkidle' });
  await assertVisible('text=Welcome to my Orbit scheduling page.');
  await page.goto(`${base}/#home`, { waitUntil: 'networkidle' });

  await page.click('[data-nav="settings"]');
  await assertVisible('text=Settings');
  await assertVisible('.settings-shell');
  await page.click('[data-account-menu]');
  await assertVisible('text=Log out');
  await page.click('[data-close-modal]');
  const readinessResponse = await page.request.get(`${base}/api/readiness`);
  assert.equal(readinessResponse.status(), 200);
  const readiness = await readinessResponse.json();
  assert.equal(typeof readiness.checks.database, 'boolean');
  assert.equal(typeof readiness.checks.databaseTables, 'boolean');
  assert.equal(typeof readiness.checks.email, 'boolean');
  assert.equal(typeof readiness.checks.stripe, 'boolean');
  assert.equal(typeof readiness.checks.stripeWebhook, 'boolean');
  assert.equal(typeof readiness.checks.reminders, 'boolean');
  assert.equal(typeof readiness.checks.encryption, 'boolean');
  assert.equal(typeof readiness.checks.googleSignup, 'boolean');
  assert.equal(typeof readiness.details.googleSignup, 'string');
  assert.equal(typeof readiness.details.databaseTables, 'string');
  assert.equal(readiness.schedule, '0 8 * * *');
  assert.equal(typeof readiness.tables, 'object');
  assert.ok(Object.keys(readiness.tables).length > 0);
  await assertVisible('#readinessChecks');
  const exportResponse = await page.request.get(`${base}/api/account/export`);
  assert.equal(exportResponse.status(), 200);
  const exportData = await exportResponse.json();
  const stateBeforeExport = await authenticatedState();
  assert.equal(exportData.product, 'Orbit');
  assert.equal(exportData.profile.email, stateBeforeExport.user.email);
  assert.equal('googleTokens' in exportData, false);
  const rejectedDeletion = await page.request.delete(`${base}/api/account`, {
    data: { confirmation: 'delete', email: exportData.profile.email }
  });
  assert.equal(rejectedDeletion.status(), 400);
  await assertVisible('[data-export-account]');
  await assertVisible('[data-delete-account]');
  await page.locator('input[name="accentColor"]').fill('#7dd3fc');
  await page.selectOption('select[name="theme"]', { label: 'Light minimal' });
  await page.selectOption('select[name="defaultMeetingMethod"]', { label: 'Zoom' });
  await page.fill('textarea[name="publicIntro"]', 'A calm branded booking page for Orbit guests.');
  await page.click('text=Save settings');
  await assertVisible('text=Settings saved');
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--lime').trim() === '#7dd3fc');
  assert.equal(await page.evaluate(() => document.body.dataset.theme), 'light');
  await page.selectOption('select[name="language"]', { label: 'Portuguese' });
  await assertVisible('text=Guardar definições');
  await assertVisible('text=Início');
  await assertVisible('text=Preferências do workspace');
  await assertVisible('text=Política de reservas');
  await assertVisible('text=Enviar confirmações por email');
  await page.click('[data-nav="profile"]');
  await assertVisible('text=Guardar perfil');
  await assertVisible('text=Detalhes da conta');
  await assertVisible('text=Mensagem de boas-vindas');
  await page.click('[data-nav="scheduling"]');
  await assertVisible('text=Centro de comando da agenda');
  await assertVisible('text=A tua página de reservas');
  await page.click('[data-nav="integrations"]');
  await assertVisible('text=Centro de comando de ligações');
  await page.click('[data-nav="team"]');
  await assertVisible('text=Routing de eventos');
  await page.click('[data-nav="ai"]');
  await assertVisible('text=AI Assistant');
  await assertVisible('text=Live Orbit AI');
  await assertVisible('text=ChatGPT / OpenAI');
  await assertVisible('text=Claude');
  await assertVisible('text=Orbit-managed AI');
  await assertVisible('text=0 / 25');
  await page.fill('#aiChatInput', 'Create a paid strategy session in Portuguese with Google Meet and reminders.');
  await page.click('[data-ai-send]');
  await assertVisible('text=Event type: create or update');
  await assertVisible('text=Messages: prepare confirmation');
  await assertVisible('text=1 / 25');
  await page.click('[data-ai-apply]');
  await assertVisible('text=Reviewed change');
  await page.click('.modal [data-ai-create-event]');
  await assertVisible('#eventForm');
  assert.equal(await page.locator('#eventForm input[name="name"]').inputValue(), 'Strategy Session');
  await page.click('[data-close-modal]');
  await page.fill('#aiChatInput', 'Book a call with Joao Pires tomorrow 1pm.');
  await page.click('[data-ai-send]');
  await assertVisible('text=Prepare booking draft');
  await page.click('[data-ai-create-booking]');
  await assertVisible('text=AI booking draft');
  await assertVisible('#aiBookingForm');
  assert.equal(await page.locator('#aiBookingForm input[name="inviteeName"]').inputValue(), 'Joao Pires');
  await page.click('[data-close-modal]');
  await page.click('[data-nav="team"]');
  await assertVisible('text=Routing de eventos');
  await assertVisible('text=Chamada de descoberta');
  await assertVisible('text=Sessão estratégica');
  await assertVisible('text=Chamada de implementação');
  await page.click('[data-nav="settings"]');
  await page.selectOption('select[name="language"]', { label: 'English' });
  await assertVisible('text=Save settings');

  await page.click('[data-nav="team"]');
  await assertVisible('text=Team members');
  await page.click('[data-invite-member]');
  await page.fill('#inviteMemberForm input[name="name"]', 'Alex Morgan');
  await page.fill('#inviteMemberForm input[name="email"]', 'alex@orbit.test');
  await page.click('#inviteMemberForm .lime-btn');
  await assertVisible('text=Teammate added');
  await assertVisible('text=alex@orbit.test');
  await assertVisible('text=Invited');
  const workspaceResponse = await page.request.get(`${base}/api/workspaces`);
  assert.equal(workspaceResponse.status(), 200);
  const workspaceData = await workspaceResponse.json();
  assert.equal(workspaceData.workspaces.length, 1);
  assert.equal(workspaceData.workspaces[0].role, 'Owner');
  const rejectedWorkspaceSwitch = await page.request.post(`${base}/api/workspaces/switch`, {
    data: { workspaceId: crypto.randomUUID() }
  });
  assert.equal(rejectedWorkspaceSwitch.status(), 403);

  await page.click('[data-nav="events"]');
  await assertVisible('.page-title:text-is("Event Types")');
  await page.click('text=New event type');
  await assertVisible('text=Start from a template');
  await assertVisible('.event-modal .event-template-card[data-event-template="custom"]');
  assert.ok(await page.locator('.event-template-card').count() >= 10, 'event template gallery is available');
  await page.fill('input[name="name"]', 'Paid Design Review');
  await page.fill('input[name="duration"]', '45');
  await page.fill('input[name="price"]', '95');
  await page.fill('textarea[name="description"]', 'Review a design and leave clear next steps.');
  await page.selectOption('select[name="eventFormat"]', 'round-robin');
  await page.selectOption('select[name="schedulingMode"]', 'round-robin');
  await page.click('#eventForm .lime');
  await assertVisible('text=Event type saved');
  await assertVisible('text=Paid Design Review');
  await assertVisible('.et-card:has-text("Paid Design Review") .et-meta:has-text("Round robin")');

  await page.click('[data-nav="scheduling"]');
  await assertVisible('text=Your booking page');
  assert.equal(await page.locator('.bp-row[data-open-public]').count(), 1);
  await page.locator('.bp-row', { hasText: 'Customize page' }).click();
  await assertVisible('text=Profile');
  await page.click('[data-nav="scheduling"]');
  await page.locator('.bp-row', { hasText: 'Booking form' }).click();
  await assertVisible('.page-title:text-is("Event Types")');
  await page.click('[data-nav="scheduling"]');
  await page.locator('.bp-row', { hasText: 'Notifications & reminders' }).click();
  await assertVisible('text=Settings');
  await assertVisible('text=Notifications');

  await page.click('[data-nav="availability"]');
  await assertVisible('.page-title:text-is("Availability")');
  await page.fill('#bufferBefore', '15');
  await page.fill('#bufferAfter', '15');
  await page.click('text=Save changes');
  await assertVisible('text=Availability saved');

  await page.click('[data-nav="integrations"]');
  await assertVisible('text=Integrations');
  await assertVisible('text=Connection command center');
  await assertVisible('text=During private beta, Google Calendar is required for real coordination. Other integrations are being prepared.');
  await assertVisible('[data-integration-id="google-calendar"]');
  await assertVisible('[data-integration-id="google-calendar"] >> text=Available now');
  await assertVisible('[data-integration-id="zoom"] >> text=Beta');
  await assertVisible('[data-integration-id="slack"] >> text=Coming soon');
  assert.equal(await page.locator('[data-integration-id="slack"] button:enabled').count(), 0, 'Coming-soon integrations cannot start broken flows');
  await assertVisible('text=Wispr Flow');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.locator('[data-connect-integration="zoom"]').click()
  ]);
  await assertVisible('text=Connected');
  await page.locator('[data-test-integration="zoom"]').click();
  await assertVisible('text=zoom mock connection is healthy.');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.locator('[data-connect-integration="linkedin"]').click()
  ]);
  await page.locator('[data-test-integration="linkedin"]').click();
  await assertVisible('text=linkedin mock connection is healthy.');
  await page.click('[data-nav="profile"]');
  await assertVisible('text=linkedin@orbit.test');
  await assertVisible('text=LinkedIn Test User');
  await page.click('[data-use-linkedin-profile]');
  await assertVisible('text=Complete your Orbit profile');
  await page.fill('#linkedinCompletionForm input[name="title"]', 'Product Consultant');
  await page.fill('#linkedinCompletionForm textarea[name="welcomeMessage"]', 'Welcome. Choose a time that works for you.');
  await page.click('#linkedinCompletionForm button[type="submit"]');
  await assertVisible('text=Profile completed');
  assert.equal(await page.locator('#profileForm input[name="name"]').inputValue(), 'LinkedIn Test User');
  await page.click('[data-nav="integrations"]');

  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.locator('[data-connect-integration="teams"]').click()
  ]);
  await page.click('[data-nav="calls"]');
  await assertVisible('text=Calls');
  await assertVisible('text=Google Meet');
  await assertVisible('text=Microsoft Teams');
  await assertVisible('text=Zoom');
  await assertVisible('text=Orbit Video');
  await page.locator('[data-create-test-call="orbit-video"]').click();
  await assertVisible('text=Orbit Video test room created');
  const orbitRoomUrl = await page.locator('.test-room-result a').first().getAttribute('href');
  const orbitRoom = new URL(orbitRoomUrl);
  assert.equal(orbitRoom.origin, base);
  const roomTokenResponse = await page.evaluate(async ({ room, invite }) => {
    const response = await fetch('/api/orbit-video/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room, invite, name: 'Orbit E2E Guest' })
    });
    return { status: response.status, body: await response.json() };
  }, { room: orbitRoom.searchParams.get('room'), invite: orbitRoom.searchParams.get('invite') });
  assert.equal(roomTokenResponse.status, 200);
  assert.equal(roomTokenResponse.body.serverUrl, process.env.LIVEKIT_URL);
  assert.equal(roomTokenResponse.body.token.split('.').length, 3);
  const invalidRoomTokenStatus = await page.evaluate(async room => {
    const response = await fetch('/api/orbit-video/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room, invite: 'invalid', name: 'Orbit E2E Guest' })
    });
    return response.status;
  }, orbitRoom.searchParams.get('room'));
  assert.equal(invalidRoomTokenStatus, 400);
  const anonymousRoomPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await anonymousRoomPage.goto(orbitRoomUrl, { waitUntil: 'domcontentloaded' });
  await anonymousRoomPage.fill('#displayName', 'Anonymous Orbit Guest');
  await anonymousRoomPage.waitForFunction(() => document.querySelector('#previewName')?.textContent === 'Anonymous Orbit Guest');
  assert.equal(await anonymousRoomPage.locator('#joinButton').isEnabled(), true);
  assert.equal(await anonymousRoomPage.locator('#roomError').textContent(), '');
  await anonymousRoomPage.close();
  await page.locator('[data-create-test-call="google-meet"]').click();
  await assertVisible('text=Google Meet test room created');
  await page.locator('[data-create-test-call="teams"]').click();
  await assertVisible('text=Microsoft Teams test room created');
  await page.locator('[data-create-test-call="zoom"]').click();
  await assertVisible('text=Zoom test room created');
  assert.equal(await page.locator('.test-room-result').count(), 4);
  assert.equal(await page.locator('.test-room-result a').count(), 4);

  await page.click('[data-nav="extensions"]');
  await assertVisible('text=Browser extensions');
  await assertVisible('text=Desktop apps');
  await assertVisible('text=Download for Windows');
  await assertVisible('text=Download for macOS');
  await assertVisible('text=Chrome extension');
  assert.equal(await page.locator('.extension-card').count(), 5);
  const quickActionButton = page.locator('.extension-card-actions .it-btn').first();
  const quickActionBox = await quickActionButton.boundingBox();
  assert.ok(quickActionBox && quickActionBox.height <= 46, 'extension quick action stays compact');

  assert.equal(await page.locator('.sidebar .nav-list [data-nav="guest"]').count(), 0);
  await page.click('.create-trigger');
  await assertVisible('.create-popover');
  await assertVisible('text=One-on-one');
  await assertVisible('text=Group');
  await assertVisible('text=Round robin');
  await assertVisible('text=Admin templates');
  await assertVisible('text=More ways to meet');
  await page.click('[data-create-option="one-on-one"]');
  await assertVisible('.create-event-drawer');
  assert.equal(await page.locator('#eventForm select[name="eventFormat"]').isDisabled(), true);
  assert.equal(await page.locator('#eventForm select[name="eventFormat"]').inputValue(), 'one-on-one');
  assert.ok((await page.locator('.event-template-card:not(:disabled)').count()) >= 4, 'one-on-one templates remain available');
  assert.ok((await page.locator('.event-template-card:disabled').count()) >= 6, 'other formats are visibly locked');
  await page.click('.create-event-drawer [data-close-modal]');
  await page.locator('.create-details summary', { hasText: 'More ways to meet' }).click();
  await page.click('[data-create-option="public-page"]');
  await assertVisible('text=Select a date & time');
  const guestPreviewState = await authenticatedState();
  assert.equal(await page.locator('#guestEvent option').count(), guestPreviewState.eventTypes.length);
  const teamEventId = await page.locator('#guestEvent option', { hasText: 'Paid Design Review' }).first().getAttribute('value');
  await page.selectOption('#guestEvent', teamEventId);
  await page.waitForLoadState('networkidle');
  const nextWeekday = await page.locator('[data-guest-date]').evaluateAll(buttons => {
    const button = buttons.find(item => {
      const day = new Date(`${item.dataset.guestDate}T00:00:00`).getDay();
      return day >= 1 && day <= 5;
    });
    return button?.dataset.guestDate || '';
  });
  await page.locator(`[data-guest-date="${nextWeekday}"]`).click();
  await page.locator('[data-guest-time]').first().click();
  await page.click('#bookingForm .lime');
  await assertVisible('text=Booking confirmed');
  await page.click('text=Done');
  const zoomBookingState = await authenticatedState();
  const zoomBooking = zoomBookingState.bookings.find(b => b.meetingMethod === 'Zoom' && b.externalMeetingProvider === 'zoom');
  assert.ok(zoomBooking?.meetingUrl, 'Zoom booking includes a join URL');
  assert.ok(zoomBooking?.assignedMemberId, 'round-robin booking has an assigned host');

  await page.click('[data-nav="bookings"]');
  await assertVisible('text=Bookings');
  await assertVisible('text=Alex Morgan');
  const bookingCallActions = page.locator('.book-call-links .booking-call-action');
  assert.ok((await bookingCallActions.count()) >= 2, 'booking call actions are available');
  const bookingCallBox = await bookingCallActions.first().boundingBox();
  assert.ok(bookingCallBox && bookingCallBox.height === 36 && bookingCallBox.width >= 108, 'booking call actions stay aligned and compact');
  await page.locator('[data-reschedule]').first().click();
  await assertVisible('text=Reschedule booking');
  await page.locator('[data-reschedule-time]').first().click();
  await page.click('text=Save new time');
  await assertVisible('text=Booking rescheduled');
  await page.locator('[data-cancel]').first().click();
  await assertVisible('text=Booking canceled');

  await page.goto(`${base}/daniel-carter`, { waitUntil: 'networkidle' });
  await assertVisible('text=Select a date & time');
  const publicWorkspace = await fetch(`${base}/api/public/daniel-carter/state`).then(response => response.json());
  assert.equal(publicWorkspace.team.invitations, undefined);
  assert.equal(publicWorkspace.user.email, undefined);
  assert.equal(publicWorkspace.access, null);
  assert.equal(publicWorkspace.workspaces, null);
  assert.deepEqual(publicWorkspace.contacts, []);
  assert.ok(publicWorkspace.team.members.every(member => member.email === undefined), 'public team data does not expose email addresses');
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--lime').trim() === '#7dd3fc');
  await assertVisible('text=A calm branded booking page for Orbit guests.');
  const publicStrategyEventId = await page.locator('#guestEvent option', { hasText: 'Strategy Session' }).first().getAttribute('value');
  await page.selectOption('#guestEvent', publicStrategyEventId);
  const publicWeekday = await page.locator('[data-guest-date]').evaluateAll(buttons => {
    const button = buttons.find(item => {
      const day = new Date(`${item.dataset.guestDate}T00:00:00`).getDay();
      return day >= 1 && day <= 5;
    });
    return button?.dataset.guestDate || '';
  });
  await page.locator(`[data-guest-date="${publicWeekday}"]`).click();
  await page.locator('[data-guest-time]').first().click();
  await page.locator('input[name="inviteeName"]').fill('Public Guest');
  await page.locator('input[name="inviteeEmail"]').fill('public.guest@example.com');
  await page.locator('input[name="linkedinUrl"]').fill('https://www.linkedin.com/in/public-guest');
  await page.click('#bookingForm .lime');
  await assertVisible('text=Booking confirmed');
  const hostState = await authenticatedState();
  const publicBooking = hostState.bookings.find(b => b.inviteeEmail === 'public.guest@example.com');
  assert.ok(publicBooking, 'public booking was persisted');
  await page.goto(`${base}/#contacts`, { waitUntil: 'networkidle' });
  await assertVisible('text=Contacts');
  await assertVisible('text=public.guest@example.com');
  await page.locator('[data-contact-select="public.guest@example.com"]').click();
  await assertVisible('text=Public Guest');
  assert.equal(await page.locator('input[name="linkedinUrl"]').inputValue(), 'https://www.linkedin.com/in/public-guest');
  await page.fill('textarea[name="notes"]', 'Prefers a concise agenda before the call.');
  await page.click('text=Save contact');
  await assertVisible('text=Contact saved');
  const contactExport = await page.request.get(`${base}/api/account/export`);
  assert.equal(contactExport.status(), 200);
  const contactExportData = await contactExport.json();
  assert.ok(contactExportData.contacts.some(contact => contact.email === 'public.guest@example.com' && contact.notes.includes('concise agenda') && contact.linkedinUrl.includes('linkedin.com/in/public-guest')));
  const importResponse = await page.request.post(`${base}/api/customers/import`, {
    data: { contacts: [{ name: 'Imported Contact', email: 'imported@example.com', phone: '+351 210 000 000', linkedinUrl: 'https://www.linkedin.com/in/imported-contact', notes: 'Imported from CSV test' }] }
  });
  assert.equal(importResponse.status(), 200);
  const importedPayload = await importResponse.json();
  assert.equal(importedPayload.imported, 1);
  assert.ok(importedPayload.state.contacts.some(contact => contact.email === 'imported@example.com' && contact.linkedinUrl.includes('linkedin.com/in/imported-contact')));
  const manageToken = bookingManageToken(publicBooking);
  await page.goto(`${base}/daniel-carter?booking=${publicBooking.id}&token=${manageToken}`, { waitUntil: 'networkidle' });
  await assertVisible('text=Manage booking');
  await page.locator('[data-manage-time]').first().click();
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.click('text=Reschedule booking')
  ]);
  const afterManage = await authenticatedState();
  const managedBooking = afterManage.bookings.find(b => b.id === publicBooking.id);
  assert.equal(managedBooking.status, 'upcoming');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/#home`, { waitUntil: 'networkidle' });
  await assertVisible('.mobile-app-header');
  await assertVisible('.mobile-create-button');
  await assertVisible('.mobile-bottom-nav');
  await assertVisible('.mobile-nav-item[data-nav="home"]');
  assert.equal(await page.locator('.sidebar').isVisible(), false);
  const appOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(appOverflow <= 1, `Orbit app overflows the mobile viewport by ${appOverflow}px`);
  await page.click('.mobile-create-button');
  await assertVisible('.mobile-app-header .create-popover');
  await page.click('.mobile-app-header .create-popover-head [data-close-create-menu]');
  await page.click('[data-mobile-more]');
  await assertVisible('.mobile-more-sheet .modal-head h2:text-is("More")');
  await assertVisible('.mobile-more-item[data-nav="settings"]');
  await page.click('.mobile-more-item[data-nav="settings"]');
  await assertVisible('.page-title:text-is("Settings")');
  await page.setViewportSize({ width: 1440, height: 1000 });

  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await assertVisible('text=Bookings that feel effortless.');
  await assertVisible('text=Sign up free');
  await assertVisible('text=Share your booking page');
  assert.equal(await page.locator('.booking-shot-downloads').count(), 0);
  await assertVisible('.product-screenshot video.product-video');
  await assertVisible('text=Connect Orbit to the tools you already use.');
  assert.equal(await page.locator('.tool-card').count(), 20);
  await assertVisible('text=Browser extensions');
  await page.goto(`${base}/downloads/windows`, { waitUntil: 'networkidle' });
  await assertVisible('text=Orbit for Windows');
  await page.goto(`${base}/downloads/macos`, { waitUntil: 'networkidle' });
  await assertVisible('text=Orbit for macOS');
  await page.goto(`${base}/integrations#sales-and-crm`, { waitUntil: 'networkidle' });
  await assertVisible('text=Connect Orbit, boost productivity');
  await assertVisible('text=Sales & CRM');
  await assertVisible('text=Salesforce');
  await page.goto(`${base}/integrations/claude`, { waitUntil: 'networkidle' });
  await assertVisible('text=Claude integration');
  await assertVisible('text=AI');
  await page.goto(`${base}/integrations/sales-crm`, { waitUntil: 'networkidle' });
  await assertVisible('text=Sales & CRM');
  await assertVisible('text=HubSpot');
  await page.goto(`${base}/features/browser-extensions`, { waitUntil: 'networkidle' });
  await assertVisible('text=Browser extensions');
  await assertVisible('text=Gmail, Outlook, LinkedIn and CRM workflows');
  await page.goto(`${base}/downloads/chrome-extension`, { waitUntil: 'networkidle' });
  await assertVisible('text=Chrome extension');
  await assertVisible('text=Launch package');
  await page.goto(`${base}/downloads/windows`, { waitUntil: 'networkidle' });
  await assertVisible('text=Orbit for Windows');
  await assertVisible('text=Standalone app window');
  await page.goto(`${base}/downloads/macos`, { waitUntil: 'networkidle' });
  await assertVisible('text=Orbit for macOS');
  await page.goto(`${base}/resources/help-center`, { waitUntil: 'networkidle' });
  await assertVisible('text=Help center');
  await page.goto(`${base}/company/about`, { waitUntil: 'networkidle' });
  await assertVisible('text=About us');
  await page.goto(`${base}/signup`, { waitUntil: 'networkidle' });
  await assertVisible('text=Create your free account');
  await assertVisible('[data-action="google-login"]');
  await assertVisible('[data-email-auth="signup"]');
  await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
  await assertVisible('text=Log in to Orbit');
  await assertVisible('text=New to Orbit?');
  await assertVisible('text=Email me a magic link instead');
  await page.goto(`${base}/forgot-password`, { waitUntil: 'networkidle' });
  await assertVisible('text=Forgot password');
  await assertVisible('[data-recovery-form="request"]');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await assertVisible('text=Bookings that feel effortless.');
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(mobileOverflow <= 1, `Landing page overflows the mobile viewport by ${mobileOverflow}px`);
  await page.goto(`${base}/signup`, { waitUntil: 'networkidle' });
  await assertVisible('text=Create your free account');
  const signupOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(signupOverflow <= 1, `Signup page overflows the mobile viewport by ${signupOverflow}px`);
  await page.setViewportSize({ width: 1440, height: 1000 });

  await page.goto(`${base}/pricing`, { waitUntil: 'networkidle' });
  await assertVisible('text=Simple pricing for every stage');
  await page.goto(`${base}/contact`, { waitUntil: 'networkidle' });
  await assertVisible('text=Talk to us');
  await page.fill('input[name="name"]', 'QA Visitor');
  await page.fill('input[name="email"]', 'qa@example.com');
  await page.selectOption('select[name="topic"]', { label: 'Product feedback' });
  await page.fill('textarea[name="message"]', 'Testing the support flow before launch.');
  await page.click('text=Submit request');
  await assertVisible('text=Request saved.');

  await page.goto(`${base}/#settings`, { waitUntil: 'networkidle' });
  const finalState = await authenticatedState();
  const deletedAccount = await page.request.delete(`${base}/api/account`, {
    data: { confirmation: 'DELETE', email: finalState.user.email }
  });
  assert.equal(deletedAccount.status(), 200);
  assert.equal((await deletedAccount.json()).deleted, true);
  assert.equal((await page.request.get(`${base}/api/state`)).status(), 401);
  assert.equal((await fetch(`${base}/api/health`)).status, 200);

  console.log('E2E passed: health, PWA manifest, auth, calendar, events, settings, data export/deletion, branding, availability, integrations, guest booking, rescheduling, payments, cancellation, responsive app and marketing, signup, login, and support.');
} catch (error) {
  failed = error;
  console.error(error);
} finally {
  await removeSupportTestEntries();
  await browser.close();
  process.exit(failed ? 1 : 0);
}

async function assertVisible(selector) {
  await page.locator(selector).first().waitFor({ state: 'visible', timeout: 8000 });
  assert.equal(await page.locator(selector).first().isVisible(), true);
}

async function authenticatedState() {
  const cookies = await page.context().cookies(base);
  const cookie = cookies.map(item => `${item.name}=${item.value}`).join('; ');
  const response = await fetch(`${base}/api/state`, { headers: { Cookie: cookie } });
  assert.equal(response.status, 200);
  return response.json();
}

function bookingManageToken(booking) {
  const secret = process.env.ORBIT_SESSION_SECRET || process.env.GOOGLE_CLIENT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'orbit-local-dev-secret';
  return crypto
    .createHmac('sha256', secret)
    .update(`${booking.id}:${booking.inviteeEmail}`)
    .digest('hex')
    .slice(0, 32);
}

async function removeSupportTestEntries() {
  if (!existsSync(supportRequestsPath)) return;
  const entries = JSON.parse(await readFile(supportRequestsPath, 'utf8'));
  const cleaned = entries.filter(entry => entry.email !== 'qa@example.com');
  if (cleaned.length !== entries.length) {
    await writeFile(supportRequestsPath, JSON.stringify(cleaned, null, 2));
  }
}
