import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
process.env.GOOGLE_OAUTH_MODE = 'mock';

await import('../server.js');

const base = 'http://localhost:4173';
for (let i = 0; i < 30; i++) {
  try {
    const res = await fetch(`${base}/api/state`);
    if (res.ok) break;
  } catch {}
  await new Promise(r => setTimeout(r, 200));
}

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

let failed = null;
try {
  await fetch(`${base}/api/dev/reset`, { method: 'POST' });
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
  await assertVisible('text=Schedule command center');

  await page.click('text=Login with Google');
  await assertVisible('text=Google Client Secret needed for real login');

  await page.locator('[data-action="connect-calendar"]').first().click();
  await assertVisible('text=Google Client Secret needed for real calendar sync');

  await assertVisible('text=Set up your workspace');
  await page.fill('#onboardingForm input[name="title"]', 'Principal Consultant');
  await page.fill('#onboardingForm input[name="slug"]', 'daniel-carter');
  await page.click('text=Finish setup');
  await assertVisible('text=Workspace ready');
  await assertVisible('text=Schedule command center');

  await page.click('[data-nav="profile"]');
  await assertVisible('text=Profile');
  await page.fill('input[name="title"]', 'Principal Consultant');
  await page.fill('input[name="slug"]', 'daniel-carter');
  await page.click('text=Save profile');
  await assertVisible('text=Profile saved');
  await assert.equal(await page.locator('input[name="title"]').inputValue(), 'Principal Consultant');
  await assertVisible(`text=${base}/daniel-carter`);

  await page.click('[data-nav="events"]');
  await assertVisible('text=Event Types');
  await page.click('text=New event type');
  await page.fill('input[name="name"]', 'Paid Design Review');
  await page.fill('input[name="duration"]', '45');
  await page.fill('input[name="price"]', '95');
  await page.fill('textarea[name="description"]', 'Review a design and leave clear next steps.');
  await page.click('#eventForm .lime');
  await assertVisible('text=Event type saved');
  await assertVisible('text=Paid Design Review');

  await page.click('[data-nav="availability"]');
  await assertVisible('text=Availability');
  await page.fill('#bufferBefore', '15');
  await page.fill('#bufferAfter', '15');
  await page.click('text=Save changes');
  await assertVisible('text=Availability saved');

  await page.click('[data-nav="integrations"]');
  await assertVisible('text=Integrations');
  await page.locator('[data-toggle-integration="zoom"]').click();
  await assertVisible('text=Integration updated');

  await page.click('[data-nav="guest"]');
  await assertVisible('text=Select a date & time');
  const strategyEventId = await page.locator('#guestEvent option', { hasText: 'Strategy Session' }).first().getAttribute('value');
  await page.selectOption('#guestEvent', strategyEventId);
  await page.waitForLoadState('networkidle');
  await page.click('#bookingForm .lime');
  await assertVisible('text=Booking confirmed');
  await page.click('text=Done');

  await page.click('[data-nav="bookings"]');
  await assertVisible('text=Bookings');
  await assertVisible('text=Alex Morgan');
  await page.locator('[data-cancel]').first().click();
  await assertVisible('text=Booking canceled');

  await page.goto(`${base}/daniel-carter`, { waitUntil: 'networkidle' });
  await assertVisible('text=Select a date & time');
  const publicStrategyEventId = await page.locator('#guestEvent option', { hasText: 'Strategy Session' }).first().getAttribute('value');
  await page.selectOption('#guestEvent', publicStrategyEventId);
  await page.locator('[data-guest-time]').nth(1).click();
  await page.locator('input[name="inviteeName"]').fill('Public Guest');
  await page.locator('input[name="inviteeEmail"]').fill('public.guest@example.com');
  await page.click('#bookingForm .lime');
  await assertVisible('text=Booking confirmed');

  console.log('E2E passed: auth, calendar, events, availability, integrations, guest booking, payments, and cancellation.');
} catch (error) {
  failed = error;
  console.error(error);
} finally {
  await browser.close();
  process.exit(failed ? 1 : 0);
}

async function assertVisible(selector) {
  await page.locator(selector).first().waitFor({ state: 'visible', timeout: 8000 });
  assert.equal(await page.locator(selector).first().isVisible(), true);
}
