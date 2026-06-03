import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const base = 'http://127.0.0.1:4173';
const stamp = Date.now();
const email = `dummy.booking.${stamp}@example.com`;
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

let failed = null;
try {
  await page.goto(`${base}/#guest`, { waitUntil: 'networkidle' });
  await page.locator('text=Select a date & time').waitFor({ state: 'visible', timeout: 8000 });

  const strategyEventId = await page.locator('#guestEvent option', { hasText: 'Strategy Session' }).first().getAttribute('value');
  await page.selectOption('#guestEvent', strategyEventId);
  await page.locator('input[name="inviteeName"]').fill('Dummy Booking');
  await page.locator('input[name="inviteeEmail"]').fill(email);
  await page.locator('select[name="focus"]').selectOption({ label: 'Project planning' });
  await page.locator('textarea[name="notes"]').fill('This is a browser automation test booking.');
  await page.locator('[data-meet="Google Meet"]').click();
  await page.locator('#bookingForm .lime').click();
  await page.getByRole('heading', { name: 'Booking confirmed' }).waitFor({ state: 'visible', timeout: 8000 });
  await page.locator('text=Done').click();

  await page.click('[data-nav="bookings"]');
  await page.locator('text=Dummy Booking').first().waitFor({ state: 'visible', timeout: 8000 });

  const apiState = await fetch(`${base}/api/state`).then(r => r.json());
  const booking = apiState.bookings.find(b => b.inviteeEmail === email && b.status === 'upcoming');
  assert.ok(booking, 'Dummy booking was not persisted as upcoming');

  console.log(`Dummy booking passed: ${booking.id} ${booking.date} ${booking.time}`);
} catch (error) {
  failed = error;
  console.error(error);
} finally {
  await browser.close();
  process.exit(failed ? 1 : 0);
}
