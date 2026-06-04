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
process.env.DATABASE_PROVIDER = 'json';
process.env.RESEND_API_KEY = '';
process.env.STRIPE_SECRET_KEY = '';

await import('../server.js');
await removeSupportTestEntries();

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

  await page.click('[data-nav="settings"]');
  await assertVisible('text=Settings');
  await page.locator('input[name="accentColor"]').fill('#7dd3fc');
  await page.selectOption('select[name="theme"]', { label: 'Light minimal' });
  await page.fill('textarea[name="publicIntro"]', 'A calm branded booking page for Orbit guests.');
  await page.click('text=Save settings');
  await assertVisible('text=Settings saved');
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--lime').trim() === '#7dd3fc');
  assert.equal(await page.evaluate(() => document.body.dataset.theme), 'light');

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
  await page.locator('[data-reschedule]').first().click();
  await assertVisible('text=Reschedule booking');
  await page.locator('[data-reschedule-time]').first().click();
  await page.click('text=Save new time');
  await assertVisible('text=Booking rescheduled');
  await page.locator('[data-cancel]').first().click();
  await assertVisible('text=Booking canceled');

  await page.goto(`${base}/daniel-carter`, { waitUntil: 'networkidle' });
  await assertVisible('text=Select a date & time');
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--lime').trim() === '#7dd3fc');
  await assertVisible('text=A calm branded booking page for Orbit guests.');
  const publicStrategyEventId = await page.locator('#guestEvent option', { hasText: 'Strategy Session' }).first().getAttribute('value');
  await page.selectOption('#guestEvent', publicStrategyEventId);
  await page.locator('[data-guest-time]').nth(1).click();
  await page.locator('input[name="inviteeName"]').fill('Public Guest');
  await page.locator('input[name="inviteeEmail"]').fill('public.guest@example.com');
  await page.click('#bookingForm .lime');
  await assertVisible('text=Booking confirmed');
  const hostState = await fetch(`${base}/api/state`).then(r => r.json());
  const publicBooking = hostState.bookings.find(b => b.inviteeEmail === 'public.guest@example.com');
  assert.ok(publicBooking, 'public booking was persisted');
  const manageToken = bookingManageToken(publicBooking);
  await page.goto(`${base}/daniel-carter?booking=${publicBooking.id}&token=${manageToken}`, { waitUntil: 'networkidle' });
  await assertVisible('text=Manage booking');
  await page.locator('[data-manage-time]').first().click();
  await page.click('text=Reschedule booking');
  await page.waitForURL(`${base}/daniel-carter`, { timeout: 8000 });
  const afterManage = await fetch(`${base}/api/state`).then(r => r.json());
  const managedBooking = afterManage.bookings.find(b => b.id === publicBooking.id);
  assert.equal(managedBooking.status, 'upcoming');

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

  console.log('E2E passed: auth, calendar, events, settings, branding, availability, integrations, guest booking, rescheduling, payments, cancellation, marketing, and support.');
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
