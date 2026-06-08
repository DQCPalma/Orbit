import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, 'public');
const dataDir = path.join(__dirname, 'data');
const dbPath = path.join(dataDir, 'db.json');
const supportRequestsPath = path.join(dataDir, 'support-requests.json');

function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const [key, ...valueParts] = trimmed.split('=');
    const envKey = key.trim();
    if (process.env[envKey] === undefined) {
      process.env[envKey] = valueParts.join('=').trim().replace(/^["']|["']$/g, '');
    }
  }
}

loadDotEnv();

const port = Number(process.env.PORT || 4173);
const googleClientId = process.env.GOOGLE_CLIENT_ID || '912542276422-6rae315162q9jv937brood4q8b4bl9nq.apps.googleusercontent.com';
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
const googleAuthRedirectUri = process.env.GOOGLE_AUTH_REDIRECT_URI || `http://127.0.0.1:${port}/api/auth/google/callback`;
const googleCalendarRedirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI || `http://127.0.0.1:${port}/api/integrations/google-calendar/callback`;
const googleOAuthMode = process.env.GOOGLE_OAUTH_MODE || 'real';
const databaseProvider = process.env.DATABASE_PROVIDER || 'json';
const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const sessionSecret = process.env.ORBIT_SESSION_SECRET || googleClientSecret || supabaseServiceRoleKey || 'orbit-local-dev-secret';
const tokenEncryptionSecret = process.env.TOKEN_ENCRYPTION_KEY || sessionSecret;
const resendApiKey = process.env.RESEND_API_KEY || '';
const emailFrom = process.env.EMAIL_FROM || 'Orbit <onboarding@resend.dev>';
const supportEmail = process.env.SUPPORT_EMAIL || process.env.EMAIL_FROM || '';
const oauthStateStore = new Map();
const appUrl = (process.env.PUBLIC_APP_URL || process.env.APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : `http://127.0.0.1:${port}`)).replace(/\/$/, '');
const stripeSecretKey = process.env.STRIPE_SECRET_KEY || '';
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';

const defaultSettings = {
  preferences: {
    language: 'English',
    dateFormat: 'Month day, year',
    startOfWeek: 'Monday',
    defaultMeetingMethod: 'Google Meet',
    theme: 'Dark lime',
    bookingWindowDays: 28,
    maxBookingsPerDay: 8,
    allowGuestReschedule: true,
    allowGuestCancel: true,
    cancellationNoticeHours: 4,
    emailConfirmations: true,
    emailReminders: true,
    reminderHoursBefore: 24,
    showPricesOnPublicPage: true,
    collectPhoneNumber: false,
    requireApproval: false
  },
  branding: {
    accentColor: '#c5f53c',
    publicIntro: 'Pick a time that works for you. Orbit will keep calendars, reminders, and meeting links in sync.'
  },
  dateOverrides: [],
  billing: {
    provider: 'stripe',
    mode: 'auto',
    currency: 'USD',
    checkoutReady: false
  }
};

const seed = {
  user: {
    id: 'usr_daniel',
    name: 'Daniel Carter',
    email: 'daniel@orbit.local',
    title: 'Product Consultant',
    slug: 'daniel',
    timezone: 'Europe/Lisbon',
    googleLoggedIn: false,
    googleCalendarConnected: false
  },
  eventTypes: [
    { id: 'discovery', name: 'Discovery Call', slug: 'discovery', duration: 30, price: 0, active: true, location: 'Google Meet', color: '#c5f53c', description: 'A quick intro to understand your needs and see if we are a good fit.', questions: ['What should we cover?'] },
    { id: 'strategy', name: 'Strategy Session', slug: 'strategy', duration: 60, price: 150, active: true, location: 'Zoom', color: '#7dd3fc', description: 'A focused session to align on your goals and create a winning plan.', questions: ['What would you like to focus on?', 'Anything else we should know?'] },
    { id: 'implementation', name: 'Implementation Call', slug: 'implementation', duration: 90, price: 250, active: true, location: 'Microsoft Teams', color: '#f0abfc', description: 'Hands-on working session to get your project shipped.', questions: ['What are we implementing?'] }
  ],
  availability: {
    timezone: 'Europe/Lisbon',
    rules: { bufferBefore: 10, bufferAfter: 5, minimumNoticeHours: 24 },
    weekly: [
      { day: 0, enabled: false, ranges: [] },
      { day: 1, enabled: true, ranges: [['09:00', '17:00']] },
      { day: 2, enabled: true, ranges: [['09:00', '12:00'], ['13:00', '17:00']] },
      { day: 3, enabled: true, ranges: [['09:00', '17:00']] },
      { day: 4, enabled: true, ranges: [['10:00', '18:00']] },
      { day: 5, enabled: true, ranges: [['09:00', '15:00']] },
      { day: 6, enabled: false, ranges: [] }
    ]
  },
  integrations: [
    { id: 'google-calendar', name: 'Google Calendar', category: 'Calendar', connected: false, description: 'Two-way sync to avoid double bookings.' },
    { id: 'zoom', name: 'Zoom', category: 'Video', connected: true, description: 'Auto-generate Zoom links.' },
    { id: 'google-meet', name: 'Google Meet', category: 'Video', connected: true, description: 'Add Meet links to bookings.' },
    { id: 'teams', name: 'Microsoft Teams', category: 'Video', connected: true, description: 'Create Teams meetings automatically.' },
    { id: 'stripe', name: 'Stripe', category: 'Payments', connected: true, description: 'Collect deposits and paid appointments.' }
  ],
  settings: defaultSettings,
  bookings: [
    { id: 'bk_seed_1', eventTypeId: 'strategy', date: '2026-06-04', time: '10:00', inviteeName: 'Sarah Johnson', inviteeEmail: 'sarah@northwind.co', meetingMethod: 'Google Meet', status: 'upcoming', paymentStatus: 'paid', answers: { focus: 'Launch plan' }, createdAt: '2026-06-01T09:00:00.000Z' },
    { id: 'bk_seed_2', eventTypeId: 'discovery', date: '2026-06-05', time: '14:30', inviteeName: 'Marcus Lee', inviteeEmail: 'marcus@brightlabs.io', meetingMethod: 'Zoom', status: 'upcoming', paymentStatus: 'free', answers: { focus: 'Intro call' }, createdAt: '2026-06-01T10:00:00.000Z' }
  ]
};

async function ensureDb() {
  await mkdir(dataDir, { recursive: true });
  if (!existsSync(dbPath)) await writeFile(dbPath, JSON.stringify(seed, null, 2));
}

async function readDb(options = {}) {
  if (databaseProvider === 'supabase') return readSupabaseDb(options);
  await ensureDb();
  return JSON.parse(await readFile(dbPath, 'utf8'));
}

async function writeDb(db) {
  if (databaseProvider === 'supabase') return writeSupabaseDb(db);
  const serialized = JSON.stringify(db, null, 2);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await writeFile(dbPath, serialized);
      break;
    } catch (error) {
      if (error.code !== 'EBUSY' || attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 120 * (attempt + 1)));
    }
  }
  return db;
}

async function saveSupportRequest(entry) {
  await mkdir(dataDir, { recursive: true });
  let requests = [];
  if (existsSync(supportRequestsPath)) {
    requests = JSON.parse(await readFile(supportRequestsPath, 'utf8'));
  }
  requests.push(entry);
  await writeFile(supportRequestsPath, JSON.stringify(requests.slice(-250), null, 2));
}

function supabaseHeaders(extra = {}) {
  if (!supabaseUrl || !supabaseServiceRoleKey) throw new Error('Supabase is not configured.');
  return {
    apikey: supabaseServiceRoleKey,
    Authorization: `Bearer ${supabaseServiceRoleKey}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

async function supabaseRequest(table, { method = 'GET', query = '', body: payload, headers = {} } = {}) {
  const res = await fetch(`${supabaseUrl}/rest/v1/${table}${query}`, {
    method,
    headers: supabaseHeaders(method === 'POST' || method === 'PATCH' ? { Prefer: 'return=representation', ...headers } : headers),
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const error = new Error(data?.message || data?.error || `Supabase ${table} request failed with ${res.status}`);
    error.statusCode = res.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}

async function optionalSupabaseRequest(table, options = {}) {
  try {
    return await supabaseRequest(table, options);
  } catch (error) {
    if (error.statusCode === 404 || ['PGRST205', '42P01'].includes(error.code)) return null;
    throw error;
  }
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

function cents(price) {
  return Math.round(Number(price || 0) * 100);
}

function slugify(value, fallback = 'user') {
  const slug = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return slug || fallback;
}

function deepMerge(base, override = {}) {
  const output = Array.isArray(base) ? [...base] : { ...base };
  for (const [key, value] of Object.entries(override || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value) && base?.[key] && typeof base[key] === 'object' && !Array.isArray(base[key])) {
      output[key] = deepMerge(base[key], value);
    } else if (value !== undefined) {
      output[key] = value;
    }
  }
  return output;
}

function normalizeSettings(settings = {}) {
  return deepMerge(defaultSettings, settings);
}

async function readWorkspaceSettings(userId, legacyMetadata = {}) {
  const [rows, overrideRows] = await Promise.all([
    optionalSupabaseRequest('workspace_settings', { query: `?owner_user_id=eq.${userId}&select=*&limit=1` }),
    optionalSupabaseRequest('availability_overrides', { query: `?owner_user_id=eq.${userId}&select=*&order=override_date.asc` })
  ]);
  if (rows === null || overrideRows === null) return normalizeSettings(legacyMetadata);
  const row = rows[0] || {};
  return normalizeSettings({
    preferences: row.preferences || legacyMetadata.preferences || {},
    branding: row.branding || legacyMetadata.branding || {},
    billing: row.billing || legacyMetadata.billing || {},
    dateOverrides: overrideRows.map(override => ({
      date: override.override_date,
      enabled: override.available,
      ranges: override.ranges || [],
      note: override.note || ''
    }))
  });
}

async function writeWorkspaceSettings(userId, settings, overrides = []) {
  const normalized = normalizeSettings({ ...settings, dateOverrides: overrides });
  const existing = await optionalSupabaseRequest('workspace_settings', {
    query: `?owner_user_id=eq.${userId}&select=id&limit=1`
  });
  if (existing === null) return false;
  const row = {
    owner_user_id: userId,
    preferences: normalized.preferences,
    branding: normalized.branding,
    billing: normalized.billing,
    updated_at: new Date().toISOString()
  };
  if (existing.length) {
    await supabaseRequest('workspace_settings', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: row });
  } else {
    await supabaseRequest('workspace_settings', { method: 'POST', body: row });
  }

  const existingOverrides = await optionalSupabaseRequest('availability_overrides', {
    query: `?owner_user_id=eq.${userId}&select=id&limit=1`
  });
  if (existingOverrides !== null) {
    await supabaseRequest('availability_overrides', { method: 'DELETE', query: `?owner_user_id=eq.${userId}` });
    if (overrides.length) {
      await supabaseRequest('availability_overrides', {
        method: 'POST',
        body: overrides.filter(override => override.date).map(override => ({
          owner_user_id: userId,
          override_date: override.date,
          available: override.enabled !== false,
          ranges: override.ranges || [],
          note: override.note || ''
        }))
      });
    }
  }
  return true;
}

async function writeLegacySettingsMirror(userId, settings) {
  const existing = await supabaseRequest('integrations', {
    query: `?owner_user_id=eq.${userId}&provider=eq.settings&select=id&limit=1`
  });
  const body = {
    owner_user_id: userId,
    provider: 'settings',
    name: 'Settings',
    category: 'System',
    connected: true,
    description: 'Stores workspace preferences, branding, and booking policies.',
    metadata: settings,
    updated_at: new Date().toISOString()
  };
  if (existing.length) {
    await supabaseRequest('integrations', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body });
  } else {
    await supabaseRequest('integrations', { method: 'POST', body });
  }
}

async function writeAuditLog(ownerUserId, action, entityType, entityId = null, metadata = {}) {
  if (databaseProvider !== 'supabase' || !isUuid(ownerUserId)) return;
  const actorUserId = metadata.actor === 'guest' ? null : ownerUserId;
  await optionalSupabaseRequest('audit_logs', {
    method: 'POST',
    body: {
      owner_user_id: ownerUserId,
      actor_user_id: actorUserId,
      action,
      entity_type: entityType,
      entity_id: entityId ? String(entityId) : null,
      metadata: { ...metadata, actor: undefined }
    }
  }).catch(error => console.error('Audit log failed:', error.message));
}

function parseCookies(req) {
  return Object.fromEntries(String(req.headers.cookie || '')
    .split(';')
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const index = part.indexOf('=');
      return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
    }));
}

function signValue(value) {
  return crypto.createHmac('sha256', sessionSecret).update(value).digest('base64url');
}

export function encryptToken(value) {
  if (!value || String(value).startsWith('enc:v1:')) return value;
  const key = crypto.scryptSync(tokenEncryptionSecret, 'orbit-oauth-token-v1', 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptToken(value) {
  if (!value || !String(value).startsWith('enc:v1:')) return value;
  const [, version, ivValue, tagValue, encryptedValue] = String(value).split(':');
  if (version !== 'v1' || !ivValue || !tagValue || !encryptedValue) throw new Error('Invalid encrypted OAuth token.');
  const key = crypto.scryptSync(tokenEncryptionSecret, 'orbit-oauth-token-v1', 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivValue, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, 'base64url')),
    decipher.final()
  ]).toString('utf8');
}

function packCookie(value) {
  return `${value}.${signValue(value)}`;
}

function unpackCookie(value) {
  const [payload, signature] = String(value || '').split('.');
  if (!payload || !signature) return null;
  const expected = signValue(payload);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  return payload;
}

function sessionUserId(req) {
  return unpackCookie(parseCookies(req).orbit_session);
}

function requestUserId(req) {
  return sessionUserId(req);
}

function setCookie(res, name, value, options = {}) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${options.maxAge ?? 60 * 60 * 24 * 90}`
  ];
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function setSession(res, userId) {
  setCookie(res, 'orbit_session', packCookie(userId));
}

function clearSession(res) {
  setCookie(res, 'orbit_session', '', { maxAge: 0 });
}

function setOAuthState(res, stateId, flow, context = '') {
  setCookie(res, 'orbit_oauth_state', packCookie(`${stateId}:${flow}:${context}`), { maxAge: 600 });
}

function hasOAuthState(req, stateId, flow) {
  const value = unpackCookie(parseCookies(req).orbit_oauth_state);
  return value === `${stateId}:${flow}` || value?.startsWith(`${stateId}:${flow}:`);
}

function oauthStateContext(req, stateId, flow) {
  const value = unpackCookie(parseCookies(req).orbit_oauth_state);
  if (!value?.startsWith(`${stateId}:${flow}:`)) return '';
  return value.slice(`${stateId}:${flow}:`.length);
}

async function resetSupabaseSeed() {
  await supabaseRequest('payments', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('bookings', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('google_calendar_connections', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('integrations', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('availability_rules', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('event_types', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('customers', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('orbit_users', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  return seedSupabase();
}

async function seedSupabase() {
  const [user] = await supabaseRequest('orbit_users', {
    method: 'POST',
    query: '?select=*',
    body: {
      email: seed.user.email,
      name: seed.user.name,
      title: seed.user.title,
      slug: seed.user.slug,
      timezone: seed.user.timezone,
      google_logged_in: seed.user.googleLoggedIn,
      google_calendar_connected: seed.user.googleCalendarConnected
    }
  });

  const eventRows = await supabaseRequest('event_types', {
    method: 'POST',
    query: '?select=*',
    body: seed.eventTypes.map(e => ({
      owner_user_id: user.id,
      name: e.name,
      slug: e.slug,
      duration_minutes: e.duration,
      price_cents: cents(e.price),
      active: e.active,
      location: e.location,
      color: e.color,
      description: e.description,
      questions: e.questions || []
    }))
  });
  const eventIdBySeedId = Object.fromEntries(seed.eventTypes.map((e, i) => [e.id, eventRows[i].id]));

  await supabaseRequest('availability_rules', {
    method: 'POST',
    body: {
      owner_user_id: user.id,
      timezone: seed.availability.timezone,
      buffer_before_minutes: seed.availability.rules.bufferBefore,
      buffer_after_minutes: seed.availability.rules.bufferAfter,
      minimum_notice_hours: seed.availability.rules.minimumNoticeHours,
      weekly: seed.availability.weekly
    }
  });

  await supabaseRequest('integrations', {
    method: 'POST',
    body: seed.integrations.map(i => ({
      owner_user_id: user.id,
      provider: i.id,
      name: i.name,
      category: i.category,
      connected: i.connected,
      description: i.description
    }))
  });

  const customerRows = [];
  for (const booking of seed.bookings) {
    const existing = customerRows.find(c => c.email === booking.inviteeEmail);
    if (existing) continue;
    const [customer] = await supabaseRequest('customers', {
      method: 'POST',
      query: '?select=*',
      body: { owner_user_id: user.id, name: booking.inviteeName, email: booking.inviteeEmail }
    });
    customerRows.push(customer);
  }

  await supabaseRequest('bookings', {
    method: 'POST',
    body: seed.bookings.map(b => ({
      owner_user_id: user.id,
      customer_id: customerRows.find(c => c.email === b.inviteeEmail)?.id,
      event_type_id: eventIdBySeedId[b.eventTypeId],
      booking_date: b.date,
      booking_time: b.time,
      invitee_name: b.inviteeName,
      invitee_email: b.inviteeEmail,
      meeting_method: b.meetingMethod,
      status: b.status,
      payment_status: b.paymentStatus,
      answers: b.answers || {}
    }))
  });

  return readSupabaseDb({ userId: user.id });
}

async function uniqueUserSlug(base) {
  const root = slugify(base, 'user');
  for (let i = 0; i < 50; i++) {
    const slug = i ? `${root}-${i + 1}` : root;
    const existing = await supabaseRequest('orbit_users', { query: `?slug=eq.${encodeURIComponent(slug)}&select=id&limit=1` });
    if (!existing.length) return slug;
  }
  return `${root}-${crypto.randomUUID().slice(0, 8)}`;
}

async function validateUserSlug(slug, userId) {
  const clean = slugify(slug, 'user');
  if (clean.length < 3) {
    const error = new Error('Booking link must be at least 3 characters.');
    error.statusCode = 400;
    throw error;
  }
  const existing = await supabaseRequest('orbit_users', { query: `?slug=eq.${encodeURIComponent(clean)}&select=id&limit=1` });
  if (existing.length && String(existing[0].id) !== String(userId)) {
    const error = new Error('That booking link is already taken.');
    error.statusCode = 409;
    throw error;
  }
  return clean;
}

async function updateSupabaseProfile(db, input) {
  const slug = await validateUserSlug(input.slug || db.user.slug, db.user.id);
  const name = String(input.name || '').trim();
  if (!name) {
    const error = new Error('Name is required.');
    error.statusCode = 400;
    throw error;
  }
  const timezone = String(input.timezone || db.user.timezone || seed.availability.timezone).trim();
  const [user] = await supabaseRequest('orbit_users', {
    method: 'PATCH',
    query: `?id=eq.${db.user.id}&select=*`,
    body: {
      name,
      title: String(input.title || '').trim(),
      slug,
      timezone,
      updated_at: new Date().toISOString()
    }
  });
  db.user = {
    ...db.user,
    name: user.name,
    title: user.title,
    slug: user.slug,
    timezone: user.timezone
  };
  db.availability.timezone = timezone;
  return writeDb(db);
}

async function saveOnboarding(db, input) {
  const profile = input.profile || {};
  const availability = input.availability || {};
  const selectedEvents = new Set(input.eventTypes || []);
  const nextDb = databaseProvider === 'supabase'
    ? await updateSupabaseProfile(db, {
      name: profile.name,
      title: profile.title,
      slug: profile.slug,
      timezone: profile.timezone
    })
    : await writeDb({
      ...db,
      user: {
        ...db.user,
        name: String(profile.name || db.user.name).trim(),
        title: String(profile.title || db.user.title || '').trim(),
        slug: slugify(profile.slug || db.user.slug, db.user.slug),
        timezone: profile.timezone || db.user.timezone
      },
      availability: {
        ...db.availability,
        timezone: profile.timezone || db.availability.timezone
      }
    });

  const start = availability.start || '09:00';
  const end = availability.end || '17:00';
  const days = new Set((availability.days || [1, 2, 3, 4, 5]).map(Number));
  nextDb.availability = {
    ...nextDb.availability,
    timezone: profile.timezone || nextDb.availability.timezone,
    rules: {
      ...nextDb.availability.rules,
      bufferBefore: Number(availability.bufferBefore ?? nextDb.availability.rules.bufferBefore ?? 10),
      bufferAfter: Number(availability.bufferAfter ?? nextDb.availability.rules.bufferAfter ?? 5),
      minimumNoticeHours: Number(availability.minimumNoticeHours ?? nextDb.availability.rules.minimumNoticeHours ?? 24)
    },
    weekly: nextDb.availability.weekly.map(w => ({
      day: w.day,
      enabled: days.has(Number(w.day)),
      ranges: days.has(Number(w.day)) ? [[start, end]] : []
    }))
  };

  if (selectedEvents.size) {
    nextDb.eventTypes = nextDb.eventTypes.map(e => ({ ...e, active: selectedEvents.has(e.slug) }));
  }

  const savedDb = await writeDb(nextDb);

  if (databaseProvider === 'supabase') {
    const existing = await supabaseRequest('integrations', { query: `?owner_user_id=eq.${savedDb.user.id}&provider=eq.onboarding&select=id&limit=1` });
    const payload = {
      owner_user_id: savedDb.user.id,
      provider: 'onboarding',
      name: 'Onboarding',
      category: 'System',
      connected: true,
      description: 'Tracks first-run workspace setup.',
      metadata: {
        completed: true,
        completed_at: new Date().toISOString(),
        selected_events: [...selectedEvents]
      },
      updated_at: new Date().toISOString()
    };
    if (existing.length) await supabaseRequest('integrations', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: payload });
    else await supabaseRequest('integrations', { method: 'POST', body: payload });
    return readSupabaseDb({ userId: savedDb.user.id });
  }

  savedDb.user.onboardingCompleted = true;
  return writeDb(savedDb);
}

async function findOrCreateSupabaseGoogleUser(profile, { tokens, calendar = false, createIfMissing = true } = {}) {
  const email = String(profile.email || '').toLowerCase();
  if (!email) throw new Error('Google did not return an email address.');
  let user = (await supabaseRequest('orbit_users', { query: `?email=eq.${encodeURIComponent(email)}&select=*&limit=1` }))[0];
  if (!user && !createIfMissing) {
    const error = new Error('No Orbit account exists for this Google address. Sign up first.');
    error.code = 'account_not_found';
    throw error;
  }
  if (!user) {
    const [created] = await supabaseRequest('orbit_users', {
      method: 'POST',
      query: '?select=*',
      body: {
        email,
        name: profile.name || email.split('@')[0],
        title: 'Scheduling host',
        slug: await uniqueUserSlug(profile.name || email.split('@')[0]),
        timezone: seed.availability.timezone,
        picture_url: profile.picture,
        google_logged_in: true,
        google_calendar_connected: calendar
      }
    });
    user = created;
  } else {
    [user] = await supabaseRequest('orbit_users', {
      method: 'PATCH',
      query: `?id=eq.${user.id}&select=*`,
      body: {
        name: user.name || profile.name,
        picture_url: user.picture_url || profile.picture,
        google_logged_in: true,
        google_calendar_connected: calendar ? true : user.google_calendar_connected,
        updated_at: new Date().toISOString()
      }
    });
  }

  await ensureSupabaseUserResources(user.id);

  if (calendar && tokens) {
    const existing = await supabaseRequest('google_calendar_connections', { query: `?owner_user_id=eq.${user.id}&select=id,refresh_token&limit=1` });
    const tokenBody = {
      owner_user_id: user.id,
      google_email: email,
      access_token: encryptToken(tokens.access_token),
      refresh_token: tokens.refresh_token
        ? encryptToken(tokens.refresh_token)
        : encryptToken(decryptToken(existing[0]?.refresh_token)),
      expires_at: Date.now() + Number(tokens.expires_in || 0) * 1000,
      scope: tokens.scope,
      updated_at: new Date().toISOString()
    };
    if (existing.length) await supabaseRequest('google_calendar_connections', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: tokenBody });
    else await supabaseRequest('google_calendar_connections', { method: 'POST', body: tokenBody });
    const googleIntegration = (await supabaseRequest('integrations', { query: `?owner_user_id=eq.${user.id}&provider=eq.google-calendar&select=id&limit=1` }))[0];
    if (googleIntegration) {
      await supabaseRequest('integrations', { method: 'PATCH', query: `?id=eq.${googleIntegration.id}`, body: { connected: true, updated_at: new Date().toISOString() } });
    }
  }

  return readSupabaseDb({ userId: user.id });
}

async function ensureSupabaseSeed() {
  const users = await supabaseRequest('orbit_users', { query: '?select=*&limit=1' });
  if (!users.length) {
    await seedSupabase();
  }
}

async function ensureSupabaseUserResources(userId) {
  const [eventTypes, availabilityRows, integrations] = await Promise.all([
    supabaseRequest('event_types', { query: `?owner_user_id=eq.${userId}&select=id&limit=1` }),
    supabaseRequest('availability_rules', { query: `?owner_user_id=eq.${userId}&select=id&limit=1` }),
    supabaseRequest('integrations', { query: `?owner_user_id=eq.${userId}&select=id&limit=1` })
  ]);

  if (!eventTypes.length) {
    await supabaseRequest('event_types', {
      method: 'POST',
      body: seed.eventTypes.map(e => ({
        owner_user_id: userId,
        name: e.name,
        slug: e.slug,
        duration_minutes: e.duration,
        price_cents: cents(e.price),
        active: e.active,
        location: e.location,
        color: e.color,
        description: e.description,
        questions: e.questions || []
      }))
    });
  }

  if (!availabilityRows.length) {
    await supabaseRequest('availability_rules', {
      method: 'POST',
      body: {
        owner_user_id: userId,
        timezone: seed.availability.timezone,
        buffer_before_minutes: seed.availability.rules.bufferBefore,
        buffer_after_minutes: seed.availability.rules.bufferAfter,
        minimum_notice_hours: seed.availability.rules.minimumNoticeHours,
        weekly: seed.availability.weekly
      }
    });
  }

  if (!integrations.length) {
    await supabaseRequest('integrations', {
      method: 'POST',
      body: seed.integrations.map(i => ({
        owner_user_id: userId,
        provider: i.id,
        name: i.name,
        category: i.category,
        connected: false,
        description: i.description
      }))
    });
  }

  const settings = await supabaseRequest('integrations', { query: `?owner_user_id=eq.${userId}&provider=eq.settings&select=id&limit=1` });
  if (!settings.length) {
    await supabaseRequest('integrations', {
      method: 'POST',
      body: {
        owner_user_id: userId,
        provider: 'settings',
        name: 'Settings',
        category: 'System',
        connected: true,
        description: 'Stores workspace preferences, branding, and booking policies.',
        metadata: defaultSettings
      }
    });
  }

  const workspaceSettings = await optionalSupabaseRequest('workspace_settings', {
    query: `?owner_user_id=eq.${userId}&select=id&limit=1`
  });
  if (workspaceSettings && !workspaceSettings.length) {
    await writeWorkspaceSettings(userId, defaultSettings, []);
  }
}

async function readSupabaseDb({ userId, slug } = {}) {
  await ensureSupabaseSeed();
  let users = userId
    ? await supabaseRequest('orbit_users', { query: `?id=eq.${userId}&select=*&limit=1` })
    : slug
      ? await supabaseRequest('orbit_users', { query: `?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1` })
      : await supabaseRequest('orbit_users', { query: '?email=neq.daniel%40orbit.local&select=*&order=updated_at.desc&limit=1' });
  if (!users.length && !userId && !slug) {
    users = await supabaseRequest('orbit_users', { query: '?select=*&order=updated_at.desc&limit=1' });
  }
  const userRow = users[0];
  if (!userRow) return readSupabaseDb();
  await ensureSupabaseUserResources(userRow.id);
  const [eventTypes, availabilityRows, integrations, bookings, calendarConnections] = await Promise.all([
    supabaseRequest('event_types', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=created_at.asc` }),
    supabaseRequest('availability_rules', { query: `?owner_user_id=eq.${userRow.id}&select=*&limit=1` }),
    supabaseRequest('integrations', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=created_at.asc` }),
    supabaseRequest('bookings', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=created_at.asc` }),
    supabaseRequest('google_calendar_connections', { query: `?owner_user_id=eq.${userRow.id}&select=*&limit=1` })
  ]);
  const availability = availabilityRows[0] || {};
  const calendar = calendarConnections[0];
  const onboarding = integrations.find(i => i.provider === 'onboarding');
  const settings = await readWorkspaceSettings(userRow.id, integrations.find(i => i.provider === 'settings')?.metadata || {});
  return {
    user: {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      title: userRow.title,
      slug: userRow.slug,
      timezone: userRow.timezone,
      picture: userRow.picture_url,
      googleLoggedIn: userRow.google_logged_in,
      googleCalendarConnected: userRow.google_calendar_connected,
      onboardingCompleted: Boolean(onboarding?.metadata?.completed)
    },
    eventTypes: eventTypes.map(e => ({
      id: e.id,
      name: e.name,
      slug: e.slug,
      duration: e.duration_minutes,
      price: Number(e.price_cents || 0) / 100,
      active: e.active,
      location: e.location,
      color: e.color,
      description: e.description,
      questions: e.questions || []
    })),
    availability: {
      timezone: availability.timezone || seed.availability.timezone,
      rules: {
        bufferBefore: availability.buffer_before_minutes ?? seed.availability.rules.bufferBefore,
        bufferAfter: availability.buffer_after_minutes ?? seed.availability.rules.bufferAfter,
        minimumNoticeHours: availability.minimum_notice_hours ?? seed.availability.rules.minimumNoticeHours
      },
      weekly: availability.weekly || seed.availability.weekly,
      overrides: settings.dateOverrides || []
    },
    settings,
    integrations: integrations.filter(i => !['onboarding', 'settings'].includes(i.provider)).map(i => ({
      id: i.provider,
      name: i.name,
      category: i.category,
      connected: i.connected,
      description: i.description
    })),
    bookings: bookings.map(b => ({
      id: b.id,
      eventTypeId: b.event_type_id,
      date: b.booking_date,
      time: String(b.booking_time).slice(0, 5),
      inviteeName: b.invitee_name,
      inviteeEmail: b.invitee_email,
      meetingMethod: b.meeting_method,
      status: b.status,
      paymentStatus: b.payment_status,
      answers: b.answers || {},
      googleCalendarEventId: b.google_calendar_event_id,
      googleCalendarHtmlLink: b.google_calendar_html_link,
      googleMeetLink: b.google_meet_link,
      calendarSyncStatus: b.calendar_sync_status,
      calendarSyncError: b.calendar_sync_error,
      createdAt: b.created_at
    })),
    googleTokens: calendar ? {
      calendar: {
        accessToken: decryptToken(calendar.access_token),
        refreshToken: decryptToken(calendar.refresh_token),
        expiresAt: calendar.expires_at,
        scope: calendar.scope,
        email: calendar.google_email
      }
    } : {},
    oauthStates: Object.fromEntries(oauthStateStore)
  };
}

async function writeSupabaseDb(db) {
  if (!isUuid(db.user?.id)) return resetSupabaseSeed();
  await supabaseRequest('orbit_users', {
    method: 'PATCH',
    query: `?id=eq.${db.user.id}`,
    body: {
      email: db.user.email,
      name: db.user.name,
      title: db.user.title,
      slug: db.user.slug,
      timezone: db.user.timezone,
      picture_url: db.user.picture,
      google_logged_in: db.user.googleLoggedIn,
      google_calendar_connected: db.user.googleCalendarConnected,
      updated_at: new Date().toISOString()
    }
  });

  for (const e of db.eventTypes) {
    const row = {
      owner_user_id: db.user.id,
      name: e.name,
      slug: e.slug,
      duration_minutes: e.duration,
      price_cents: cents(e.price),
      active: e.active,
      location: e.location,
      color: e.color,
      description: e.description,
      questions: e.questions || [],
      updated_at: new Date().toISOString()
    };
    if (isUuid(e.id)) {
      const existing = await supabaseRequest('event_types', { query: `?id=eq.${e.id}&select=id&limit=1` });
      if (existing.length) await supabaseRequest('event_types', { method: 'PATCH', query: `?id=eq.${e.id}`, body: row });
      else await supabaseRequest('event_types', { method: 'POST', body: { id: e.id, ...row } });
    } else {
      const [inserted] = await supabaseRequest('event_types', { method: 'POST', query: '?select=*', body: row });
      e.id = inserted.id;
    }
  }

  await supabaseRequest('availability_rules', {
    method: 'PATCH',
    query: `?owner_user_id=eq.${db.user.id}`,
    body: {
      timezone: db.availability.timezone,
      buffer_before_minutes: db.availability.rules.bufferBefore,
      buffer_after_minutes: db.availability.rules.bufferAfter,
      minimum_notice_hours: db.availability.rules.minimumNoticeHours,
      weekly: db.availability.weekly,
      updated_at: new Date().toISOString()
    }
  });

  for (const i of db.integrations) {
    const existing = await supabaseRequest('integrations', { query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(i.id)}&select=id&limit=1` });
    const body = { owner_user_id: db.user.id, provider: i.id, connected: i.connected, name: i.name, category: i.category, description: i.description, updated_at: new Date().toISOString() };
    if (existing.length) await supabaseRequest('integrations', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body });
    else await supabaseRequest('integrations', { method: 'POST', body });
  }

  if (db.googleTokens?.calendar) {
    const existing = await supabaseRequest('google_calendar_connections', { query: `?owner_user_id=eq.${db.user.id}&select=id&limit=1` });
    const body = {
      owner_user_id: db.user.id,
      google_email: db.googleTokens.calendar.email,
      access_token: encryptToken(db.googleTokens.calendar.accessToken),
      refresh_token: encryptToken(db.googleTokens.calendar.refreshToken),
      expires_at: db.googleTokens.calendar.expiresAt,
      scope: db.googleTokens.calendar.scope,
      updated_at: new Date().toISOString()
    };
    if (existing.length) await supabaseRequest('google_calendar_connections', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body });
    else await supabaseRequest('google_calendar_connections', { method: 'POST', body });
  }

  if (db.settings) {
    const settings = normalizeSettings({
      ...db.settings,
      dateOverrides: db.availability?.overrides || db.settings.dateOverrides || []
    });
    await writeWorkspaceSettings(db.user.id, settings, settings.dateOverrides || []);
    // Keep the legacy metadata mirror during the migration window.
    await writeLegacySettingsMirror(db.user.id, settings);
  }

  for (const b of db.bookings) {
    let customer = (await supabaseRequest('customers', { query: `?owner_user_id=eq.${db.user.id}&email=eq.${encodeURIComponent(b.inviteeEmail)}&select=id&limit=1` }))[0];
    if (!customer) {
      [customer] = await supabaseRequest('customers', {
        method: 'POST',
        query: '?select=*',
        body: { owner_user_id: db.user.id, name: b.inviteeName, email: b.inviteeEmail }
      });
    }
    const row = {
      owner_user_id: db.user.id,
      customer_id: customer.id,
      event_type_id: b.eventTypeId,
      booking_date: b.date,
      booking_time: b.time,
      invitee_name: b.inviteeName,
      invitee_email: b.inviteeEmail,
      meeting_method: b.meetingMethod,
      status: b.status,
      payment_status: b.paymentStatus,
      answers: b.answers || {},
      google_calendar_event_id: b.googleCalendarEventId,
      google_calendar_html_link: b.googleCalendarHtmlLink,
      google_meet_link: b.googleMeetLink,
      calendar_sync_status: b.calendarSyncStatus,
      calendar_sync_error: b.calendarSyncError,
      updated_at: new Date().toISOString()
    };
    if (isUuid(b.id)) {
      const existing = await supabaseRequest('bookings', { query: `?id=eq.${b.id}&select=id&limit=1` });
      if (existing.length) await supabaseRequest('bookings', { method: 'PATCH', query: `?id=eq.${b.id}`, body: row });
      else await supabaseRequest('bookings', { method: 'POST', body: { id: b.id, ...row } });
    }
    else {
      const [inserted] = await supabaseRequest('bookings', { method: 'POST', query: '?select=*', body: row });
      b.id = inserted.id;
    }
  }
  return readSupabaseDb({ userId: db.user.id });
}

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function appRedirect(hash, params = {}) {
  const qs = new URLSearchParams(params);
  return `/${hash ? `#${hash}` : ''}${qs.size ? `?${qs}` : ''}`;
}

function workspaceRedirect(_userId, hash = 'home') {
  return `/#${hash}`;
}

async function rawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function body(req) {
  const raw = await rawBody(req);
  return raw ? JSON.parse(raw) : {};
}

function verifyStripeSignature(raw, signatureHeader) {
  if (!stripeWebhookSecret) throw new Error('STRIPE_WEBHOOK_SECRET is not configured.');
  const parts = String(signatureHeader || '').split(',').map(part => part.trim().split('='));
  const timestamp = Number(parts.find(([key]) => key === 't')?.[1]);
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value);
  if (!timestamp || !signatures.length || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) {
    throw new Error('Invalid or expired Stripe signature.');
  }
  const expected = crypto.createHmac('sha256', stripeWebhookSecret).update(`${timestamp}.${raw}`).digest('hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  const matches = signatures.some(signature => {
    const actualBuffer = Buffer.from(signature, 'hex');
    return actualBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
  });
  if (!matches) {
    throw new Error('Invalid Stripe signature.');
  }
}

function minutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function hhmm(total) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function addMinutesToTime(time, mins) {
  return hhmm(minutes(time) + mins);
}

function dayMinutesFromDateTime(value) {
  const d = new Date(value);
  return d.getHours() * 60 + d.getMinutes();
}

function formatBookingDateTime(booking, db) {
  const timeZone = db.availability.timezone || db.user.timezone || 'Europe/Lisbon';
  const date = new Date(`${booking.date}T${booking.time}:00`);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone
  }).format(date);
}

function escapeEmailHtml(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
}

function emailLayout(title, body) {
  return `
    <div style="font-family:Inter,Arial,sans-serif;background:#0b0d0e;color:#f7f8f8;padding:32px">
      <div style="max-width:620px;margin:0 auto;background:#111315;border:1px solid #25282b;border-radius:16px;padding:28px">
        <div style="font-size:18px;font-weight:700;color:#c5f53c;margin-bottom:24px">Orbit</div>
        <h1 style="font-size:24px;line-height:1.2;margin:0 0 16px">${escapeEmailHtml(title)}</h1>
        <div style="font-size:15px;line-height:1.65;color:#d7dbdf">${body}</div>
      </div>
    </div>`;
}

function emailSummary(rows) {
  return `
    <div style="background:#0b0d0e;border:1px solid #25282b;border-radius:12px;margin:18px 0;padding:16px">
      ${rows.map(([label, value]) => `
        <div style="display:flex;gap:16px;justify-content:space-between;border-bottom:1px solid #202326;padding:10px 0">
          <span style="color:#8f969e">${escapeEmailHtml(label)}</span>
          <strong style="color:#f7f8f8;text-align:right">${value}</strong>
        </div>
      `).join('')}
    </div>`;
}

function emailActionLink(label, href) {
  if (!href) return '';
  return `<p style="margin-top:22px"><a href="${escapeEmailHtml(href)}" style="display:inline-block;background:#c5f53c;color:#111315;text-decoration:none;font-weight:700;border-radius:10px;padding:12px 16px">${escapeEmailHtml(label)}</a></p>`;
}

function emailDeliveryState(result) {
  if (result?.skipped) return 'skipped';
  if (result?.error) return 'failed';
  return 'sent';
}

function applyBookingEmailStatus(booking, type, results = {}) {
  booking.answers ||= {};
  booking.answers._email ||= {};
  booking.answers._email[type] = {
    guest: emailDeliveryState(results.guest),
    host: emailDeliveryState(results.host),
    guestError: results.guest?.error || '',
    hostError: results.host?.error || '',
    at: new Date().toISOString()
  };
}

function bookingManageToken(booking) {
  return crypto
    .createHmac('sha256', sessionSecret)
    .update(`${booking.id}:${booking.inviteeEmail}`)
    .digest('hex')
    .slice(0, 32);
}

function publicBookingManageLink(db, booking) {
  return `${appUrl}/${db.user.slug}?booking=${encodeURIComponent(booking.id)}&token=${bookingManageToken(booking)}`;
}

function bookingResponseLines(booking) {
  if (Array.isArray(booking.answers?.responses)) {
    return booking.answers.responses
      .filter(r => r?.answer)
      .map(r => `${r.question}: ${r.answer}`);
  }
  return [
    booking.answers?.focus ? `Focus: ${booking.answers.focus}` : '',
    booking.answers?.notes ? `Notes: ${booking.answers.notes}` : ''
  ].filter(Boolean);
}

function stripeCheckoutEnabled(db) {
  db.settings = normalizeSettings(db.settings);
  return Boolean(stripeSecretKey && db.settings.billing.provider === 'stripe' && db.settings.billing.mode !== 'mock');
}

function stripeCurrency(db) {
  return String(db.settings?.billing?.currency || 'USD').toLowerCase();
}

async function createStripeCheckoutSession(db, booking, ev) {
  if (!stripeCheckoutEnabled(db) || Number(ev.price || 0) <= 0) return null;
  const token = bookingManageToken(booking);
  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('success_url', `${appUrl}/api/payments/stripe/success?slug=${encodeURIComponent(db.user.slug)}&booking=${encodeURIComponent(booking.id)}&token=${token}&session_id={CHECKOUT_SESSION_ID}`);
  params.set('cancel_url', publicBookingManageLink(db, booking));
  params.set('customer_email', booking.inviteeEmail);
  params.set('client_reference_id', booking.id);
  params.set('line_items[0][quantity]', '1');
  params.set('line_items[0][price_data][currency]', stripeCurrency(db));
  params.set('line_items[0][price_data][unit_amount]', String(cents(ev.price)));
  params.set('line_items[0][price_data][product_data][name]', ev.name);
  params.set('line_items[0][price_data][product_data][description]', `${ev.duration} minute booking with ${db.user.name}`);
  params.set('metadata[booking_id]', booking.id);
  params.set('metadata[host_user_id]', db.user.id);

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeSecretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `Stripe checkout failed with ${res.status}`);
  return data;
}

async function recordStripeCheckout(db, booking, checkout, ev) {
  if (databaseProvider !== 'supabase' || !checkout?.id) return;
  const existing = await optionalSupabaseRequest('stripe_checkout_sessions', {
    query: `?stripe_session_id=eq.${encodeURIComponent(checkout.id)}&select=id&limit=1`
  });
  if (existing === null) return;
  const row = {
    owner_user_id: db.user.id,
    booking_id: booking.id,
    stripe_session_id: checkout.id,
    checkout_url: checkout.url || '',
    amount_cents: checkout.amount_total || cents(ev.price),
    currency: checkout.currency || stripeCurrency(db),
    status: checkout.status || 'created',
    payment_status: checkout.payment_status || 'unpaid',
    raw: checkout,
    updated_at: new Date().toISOString()
  };
  if (existing.length) {
    await supabaseRequest('stripe_checkout_sessions', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: row });
  } else {
    await supabaseRequest('stripe_checkout_sessions', { method: 'POST', body: row });
  }
}

async function recordStripePayment(db, booking, session, paid) {
  if (databaseProvider !== 'supabase') return;
  const paymentIntentId = session.payment_intent || null;
  const query = paymentIntentId
    ? `?provider=eq.stripe&provider_payment_id=eq.${encodeURIComponent(paymentIntentId)}&select=id&limit=1`
    : `?provider=eq.stripe&booking_id=eq.${booking.id}&select=id&limit=1`;
  const existing = await optionalSupabaseRequest('payments', { query });
  if (existing === null) return;
  const row = {
    owner_user_id: db.user.id,
    booking_id: booking.id,
    provider: 'stripe',
    amount_cents: session.amount_total || booking.answers?._payment?.amountCents || 0,
    currency: session.currency || 'usd',
    status: paid ? 'paid' : 'failed',
    provider_payment_id: paymentIntentId
  };
  if (existing.length) {
    await supabaseRequest('payments', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: row });
  } else {
    await supabaseRequest('payments', { method: 'POST', body: row });
  }
}

async function sendEmail({ to, subject, html }) {
  if (!resendApiKey || !to) return { skipped: true };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ from: emailFrom, to, subject, html })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || data?.error || `Resend failed with ${res.status}`);
    return data;
  } catch (error) {
    console.error('Email send failed:', error.message);
    return { error: error.message };
  }
}

async function sendBookingEmails(db, booking, ev) {
  const when = formatBookingDateTime(booking, db);
  const eventName = escapeEmailHtml(ev.name);
  const hostName = escapeEmailHtml(db.user.name);
  const inviteeName = escapeEmailHtml(booking.inviteeName);
  const method = escapeEmailHtml(booking.meetingMethod);
  const meetingLink = booking.googleMeetLink || booking.googleCalendarHtmlLink || '';
  const manageLink = publicBookingManageLink(db, booking);
  const responses = bookingResponseLines(booking);
  const [guest, host] = await Promise.all([
    sendEmail({
      to: booking.inviteeEmail,
      subject: `Confirmed: ${ev.name} with ${db.user.name}`,
      html: emailLayout('Booking confirmed', `
        <p>Hi ${inviteeName},</p>
        <p>Your meeting with ${hostName} is confirmed. We saved the details below so everything is easy to find.</p>
        ${emailSummary([
          ['Event', eventName],
          ['Time', escapeEmailHtml(when)],
          ['Meeting method', method]
        ])}
        ${emailActionLink(booking.googleMeetLink ? 'Join Google Meet' : 'Open calendar event', meetingLink)}
        <p style="margin-top:18px;color:#a7afb7">Need to make a change? <a href="${escapeEmailHtml(manageLink)}" style="color:#c5f53c">Reschedule or cancel this booking</a>.</p>
      `)
    }),
    sendEmail({
      to: db.user.email,
      subject: `New booking: ${ev.name} with ${booking.inviteeName}`,
      html: emailLayout('New booking received', `
        <p>${inviteeName} booked time with you.</p>
        ${emailSummary([
          ['Event', eventName],
          ['Time', escapeEmailHtml(when)],
          ['Invitee', `${inviteeName}<br><span style="font-weight:400;color:#a7afb7">${escapeEmailHtml(booking.inviteeEmail)}</span>`],
          ['Meeting method', method]
        ])}
        ${responses.length ? `<div style="margin-top:18px"><strong>Invitee answers</strong><ul>${responses.map(line => `<li>${escapeEmailHtml(line)}</li>`).join('')}</ul></div>` : ''}
        ${emailActionLink('Open calendar event', booking.googleCalendarHtmlLink)}
      `)
    })
  ]);
  return { guest, host };
}

async function sendBookingUpdateEmails(db, booking, ev, action) {
  const when = formatBookingDateTime(booking, db);
  const actionText = action === 'cancel' ? 'canceled' : 'rescheduled';
  const title = action === 'cancel' ? 'Booking canceled' : 'Booking rescheduled';
  const subject = action === 'cancel'
    ? `Canceled: ${ev.name} with ${db.user.name}`
    : `Rescheduled: ${ev.name} with ${db.user.name}`;
  const [guest, host] = await Promise.all([
    sendEmail({
      to: booking.inviteeEmail,
      subject,
      html: emailLayout(title, `
        <p>Hi ${escapeEmailHtml(booking.inviteeName)},</p>
        <p>Your ${escapeEmailHtml(ev.name)} with ${escapeEmailHtml(db.user.name)} was ${actionText}.</p>
        ${emailSummary([
          ['Event', escapeEmailHtml(ev.name)],
          ['Status', escapeEmailHtml(actionText)],
          ...(action === 'reschedule' ? [['New time', escapeEmailHtml(when)]] : [])
        ])}
        ${action === 'reschedule' ? emailActionLink(booking.googleMeetLink ? 'Join Google Meet' : 'Open calendar event', booking.googleMeetLink || booking.googleCalendarHtmlLink) : ''}
      `)
    }),
    sendEmail({
      to: db.user.email,
      subject: `${title}: ${ev.name}`,
      html: emailLayout(title, `
        <p>The booking with ${escapeEmailHtml(booking.inviteeName)} was ${actionText}.</p>
        ${emailSummary([
          ['Event', escapeEmailHtml(ev.name)],
          ['Invitee', `${escapeEmailHtml(booking.inviteeName)}<br><span style="font-weight:400;color:#a7afb7">${escapeEmailHtml(booking.inviteeEmail)}</span>`],
          ['Status', escapeEmailHtml(actionText)],
          ...(action === 'reschedule' ? [['New time', escapeEmailHtml(when)]] : [])
        ])}
        ${emailActionLink('Open calendar event', booking.googleCalendarHtmlLink)}
      `)
    })
  ]);
  return { guest, host };
}

async function refreshGoogleAccessToken(db, kind = 'calendar') {
  ensureOAuthStore(db);
  const stored = db.googleTokens?.[kind];
  if (!stored?.accessToken) return null;
  if (stored.expiresAt && stored.expiresAt > Date.now() + 60_000) return stored.accessToken;
  if (!stored.refreshToken) return stored.accessToken;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: googleClientId,
      client_secret: googleClientSecret,
      refresh_token: stored.refreshToken,
      grant_type: 'refresh_token'
    })
  });
  const tokens = await tokenRes.json();
  if (!tokenRes.ok) throw new Error(tokens.error_description || tokens.error || 'Google token refresh failed.');

  stored.accessToken = tokens.access_token;
  stored.expiresAt = Date.now() + Number(tokens.expires_in || 0) * 1000;
  stored.scope = tokens.scope || stored.scope;
  return stored.accessToken;
}

async function googleCalendarRequest(db, pathName, options = {}) {
  const accessToken = await refreshGoogleAccessToken(db, 'calendar');
  if (!accessToken) throw new Error('Google Calendar is not connected.');
  const res = await fetch(`https://www.googleapis.com/calendar/v3${pathName}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || data.error_description || 'Google Calendar request failed.');
  return data;
}

async function googleBusyIntervals(db, date) {
  if (!db.user.googleCalendarConnected || !db.googleTokens?.calendar?.accessToken) return [];
  try {
    const data = await googleCalendarRequest(db, '/freeBusy', {
      method: 'POST',
      body: JSON.stringify({
        timeMin: `${date}T00:00:00Z`,
        timeMax: `${addDays(date, 1)}T00:00:00Z`,
        items: [{ id: 'primary' }]
      })
    });
    return (data.calendars?.primary?.busy || []).map(b => [dayMinutesFromDateTime(b.start), dayMinutesFromDateTime(b.end)]);
  } catch (error) {
    db.calendarSyncError = error.message;
    return [];
  }
}

async function createGoogleCalendarEvent(db, booking, ev) {
  if (!db.user.googleCalendarConnected || !db.googleTokens?.calendar?.accessToken) return null;
  const timeZone = db.availability.timezone || db.user.timezone || 'Europe/Lisbon';
  const startDateTime = `${booking.date}T${booking.time}:00`;
  const endDateTime = `${booking.date}T${addMinutesToTime(booking.time, ev.duration)}:00`;
  const event = {
    summary: `${ev.name} with ${booking.inviteeName}`,
    description: [
      ev.description,
      '',
      `Invitee: ${booking.inviteeName} <${booking.inviteeEmail}>`,
      ...bookingResponseLines(booking)
    ].filter(Boolean).join('\n'),
    start: { dateTime: startDateTime, timeZone },
    end: { dateTime: endDateTime, timeZone },
    attendees: [{ email: booking.inviteeEmail, displayName: booking.inviteeName }],
    reminders: { useDefault: true }
  };
  if (booking.meetingMethod === 'Google Meet') {
    event.conferenceData = {
      createRequest: {
        requestId: booking.id,
        conferenceSolutionKey: { type: 'hangoutsMeet' }
      }
    };
  } else {
    event.location = booking.meetingMethod;
  }
  return googleCalendarRequest(db, '/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all', {
    method: 'POST',
    body: JSON.stringify(event)
  });
}

async function availableSlots(db, eventTypeId, date) {
  const ev = db.eventTypes.find(e => e.id === eventTypeId && e.active);
  if (!ev) return [];
  db.settings = normalizeSettings(db.settings);
  const maxBookingsPerDay = Number(db.settings.preferences.maxBookingsPerDay || 0);
  if (maxBookingsPerDay && db.bookings.filter(b => b.date === date && b.status === 'upcoming').length >= maxBookingsPerDay) return [];
  const day = new Date(`${date}T00:00:00`).getDay();
  const override = (db.availability.overrides || db.settings.dateOverrides || []).find(o => o.date === date);
  const weekly = override
    ? { day, enabled: override.enabled !== false, ranges: override.ranges || [] }
    : db.availability.weekly.find(w => w.day === day);
  if (!weekly?.enabled) return [];
  const localOccupied = db.bookings
    .filter(b => b.date === date && b.status === 'upcoming')
    .map(b => {
      const other = db.eventTypes.find(e => e.id === b.eventTypeId);
      return [minutes(b.time) - db.availability.rules.bufferBefore, minutes(b.time) + (other?.duration || 30) + db.availability.rules.bufferAfter];
    });
  const googleOccupied = await googleBusyIntervals(db, date);
  const occupied = [...localOccupied, ...googleOccupied];
  const slots = [];
  for (const [start, end] of weekly.ranges) {
    for (let t = minutes(start); t + ev.duration <= minutes(end); t += 30) {
      const slotEnd = t + ev.duration;
      if (!occupied.some(([a, b]) => t < b && slotEnd > a)) slots.push(hhmm(t));
    }
  }
  return slots;
}

async function createBooking(db, input) {
  const ev = db.eventTypes.find(e => e.id === input.eventTypeId && e.active);
  if (!ev) throw new Error('Event type is not available');
  if (!input.inviteeName || !input.inviteeEmail || !input.date || !input.time) throw new Error('Missing booking fields');
  if (!(await availableSlots(db, input.eventTypeId, input.date)).includes(input.time)) {
    const error = new Error('That time is no longer available');
    error.statusCode = 409;
    throw error;
  }
  const booking = {
    id: crypto.randomUUID(),
    eventTypeId: input.eventTypeId,
    date: input.date,
    time: input.time,
    inviteeName: input.inviteeName,
    inviteeEmail: input.inviteeEmail,
    meetingMethod: input.meetingMethod || ev.location,
    status: 'upcoming',
    paymentStatus: ev.price > 0 ? (stripeCheckoutEnabled(db) ? 'pending_payment' : 'paid') : 'free',
    answers: input.answers || {},
    createdAt: new Date().toISOString()
  };
  try {
    const googleEvent = await createGoogleCalendarEvent(db, booking, ev);
    if (googleEvent) {
      booking.googleCalendarEventId = googleEvent.id;
      booking.googleCalendarHtmlLink = googleEvent.htmlLink;
      booking.googleMeetLink = googleEvent.hangoutLink || googleEvent.conferenceData?.entryPoints?.find(p => p.entryPointType === 'video')?.uri;
      booking.calendarSyncStatus = 'synced';
    }
  } catch (error) {
    booking.calendarSyncStatus = 'failed';
    booking.calendarSyncError = error.message;
  }
  db.bookings.push(booking);
  const savedState = await writeDb(db);
  const savedBooking = savedState.bookings.find(b => b.id === booking.id) || booking;
  let checkoutUrl = '';
  if (Number(ev.price || 0) > 0 && stripeCheckoutEnabled(savedState)) {
    try {
      const checkout = await createStripeCheckoutSession(savedState, savedBooking, ev);
      await recordStripeCheckout(savedState, savedBooking, checkout, ev);
      savedBooking.answers ||= {};
      savedBooking.answers._payment = {
        provider: 'stripe',
        status: 'checkout_created',
        checkoutSessionId: checkout?.id || '',
        checkoutUrl: checkout?.url || '',
        amountCents: cents(ev.price),
        currency: stripeCurrency(savedState).toUpperCase(),
        createdAt: new Date().toISOString()
      };
      checkoutUrl = checkout?.url || '';
    } catch (error) {
      savedBooking.paymentStatus = 'payment_setup_failed';
      savedBooking.answers ||= {};
      savedBooking.answers._payment = {
        provider: 'stripe',
        status: 'checkout_failed',
        error: error.message,
        amountCents: cents(ev.price),
        currency: stripeCurrency(savedState).toUpperCase(),
        createdAt: new Date().toISOString()
      };
    }
  } else if (Number(ev.price || 0) > 0) {
    savedBooking.answers ||= {};
    savedBooking.answers._payment = {
      provider: 'mock',
      status: 'mock_paid',
      amountCents: cents(ev.price),
      currency: String(savedState.settings?.billing?.currency || 'USD').toUpperCase(),
      createdAt: new Date().toISOString()
    };
  }
  savedState.settings = normalizeSettings(savedState.settings);
  if (savedState.settings.preferences.emailConfirmations) {
    const emailResults = await sendBookingEmails(savedState, savedBooking, ev).catch(error => {
      console.error('Booking email task failed:', error.message);
      return { guest: { error: error.message }, host: { error: error.message } };
    });
    applyBookingEmailStatus(savedBooking, 'confirmation', emailResults);
  } else {
    applyBookingEmailStatus(savedBooking, 'confirmation', { guest: { skipped: true }, host: { skipped: true } });
  }
  const finalState = await writeDb(savedState);
  await writeAuditLog(finalState.user.id, 'booking.created', 'booking', savedBooking.id, {
    actor: 'guest',
    eventTypeId: savedBooking.eventTypeId,
    paymentStatus: savedBooking.paymentStatus
  });
  return { booking: savedBooking, checkoutUrl, state: publicState(finalState) };
}

function publicState(db) {
  db.settings = normalizeSettings(db.settings);
  db.settings.billing.checkoutReady = Boolean(stripeSecretKey);
  db.availability.overrides ||= db.settings.dateOverrides || [];
  return {
    user: db.user,
    eventTypes: db.eventTypes,
    availability: db.availability,
    integrations: db.integrations,
    settings: db.settings,
    bookings: db.bookings
  };
}

function publicBookingState(db) {
  return {
    ...publicState(db),
    bookings: []
  };
}

function googleAuthUrl({ redirectUri, scope, state }) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', googleClientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', scope);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('state', state);
  return url.toString();
}

async function exchangeGoogleCode({ code, redirectUri }) {
  if (!googleClientSecret) {
    throw new Error('GOOGLE_CLIENT_SECRET is not configured.');
  }
  const body = new URLSearchParams({
    code,
    client_id: googleClientId,
    client_secret: googleClientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code'
  });
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const tokens = await tokenRes.json();
  if (!tokenRes.ok) throw new Error(tokens.error_description || tokens.error || 'Google token exchange failed.');

  const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` }
  });
  const profile = await userRes.json();
  if (!userRes.ok) throw new Error(profile.error_description || profile.error || 'Google profile fetch failed.');
  return { tokens, profile };
}

function ensureOAuthStore(db) {
  db.oauthStates ||= {};
  db.googleTokens ||= {};
}

async function api(req, res, url) {
  const method = req.method;
  const userId = requestUserId(req);
  const publicWithoutSession =
    url.pathname.startsWith('/api/public/') ||
    url.pathname === '/api/support/contact' ||
    url.pathname === '/api/oauth/google/status' ||
    url.pathname === '/api/auth/google' ||
    url.pathname === '/api/auth/google/callback' ||
    url.pathname === '/api/payments/stripe/success' ||
    url.pathname === '/api/payments/stripe/webhook' ||
    (url.pathname === '/api/dev/reset' && !process.env.VERCEL && process.env.NODE_ENV !== 'production');

  if (!userId && !publicWithoutSession) {
    return send(res, 401, { error: 'Sign in to access this workspace.' });
  }

  const skipsDefaultWorkspace =
    url.pathname.startsWith('/api/public/') ||
    url.pathname === '/api/support/contact' ||
    url.pathname === '/api/oauth/google/status' ||
    url.pathname === '/api/payments/stripe/success' ||
    url.pathname === '/api/payments/stripe/webhook';
  const db = skipsDefaultWorkspace ? null : await readDb(userId ? { userId } : {});

  if (method === 'POST' && url.pathname === '/api/payments/stripe/webhook') {
    let event;
    try {
      const raw = await rawBody(req);
      verifyStripeSignature(raw, req.headers['stripe-signature']);
      event = JSON.parse(raw);
      if (!event?.id || !event?.type || !event?.data?.object) throw new Error('Malformed Stripe event.');

      const existingEvents = await optionalSupabaseRequest('stripe_webhook_events', {
        query: `?stripe_event_id=eq.${encodeURIComponent(event.id)}&select=id,processed&limit=1`
      });
      if (existingEvents?.[0]?.processed) return send(res, 200, { received: true, duplicate: true });

      const session = event.data.object;
      const hostUserId = session.metadata?.host_user_id;
      const bookingId = session.client_reference_id || session.metadata?.booking_id;
      if (isUuid(hostUserId) && bookingId && [
        'checkout.session.completed',
        'checkout.session.async_payment_succeeded',
        'checkout.session.async_payment_failed'
      ].includes(event.type)) {
        const paymentDb = await readDb({ userId: hostUserId });
        const booking = paymentDb.bookings.find(item => item.id === bookingId);
        if (!booking) throw new Error('Stripe booking was not found.');
        const paid = event.type !== 'checkout.session.async_payment_failed' && session.payment_status === 'paid';
        booking.paymentStatus = paid ? 'paid' : 'payment_failed';
        booking.answers ||= {};
        booking.answers._payment = {
          ...(booking.answers._payment || {}),
          provider: 'stripe',
          status: paid ? 'paid' : 'failed',
          checkoutSessionId: session.id,
          paymentIntentId: session.payment_intent || '',
          amountCents: session.amount_total || booking.answers._payment?.amountCents || 0,
          currency: String(session.currency || booking.answers._payment?.currency || 'usd').toUpperCase(),
          updatedAt: new Date().toISOString()
        };
        const saved = await writeDb(paymentDb);
        await recordStripePayment(saved, booking, session, paid);
        await optionalSupabaseRequest('stripe_checkout_sessions', {
          method: 'PATCH',
          query: `?stripe_session_id=eq.${encodeURIComponent(session.id)}`,
          body: {
            status: session.status || 'complete',
            payment_status: session.payment_status || (paid ? 'paid' : 'unpaid'),
            raw: session,
            updated_at: new Date().toISOString()
          }
        });
        await writeAuditLog(saved.user.id, paid ? 'payment.succeeded' : 'payment.failed', 'booking', booking.id, {
          stripeEventId: event.id,
          checkoutSessionId: session.id
        });
      }

      if (existingEvents !== null) {
        const eventRow = {
          stripe_event_id: event.id,
          event_type: event.type,
          processed: true,
          payload: event,
          error: null
        };
        if (existingEvents.length) {
          await supabaseRequest('stripe_webhook_events', { method: 'PATCH', query: `?id=eq.${existingEvents[0].id}`, body: eventRow });
        } else {
          await supabaseRequest('stripe_webhook_events', { method: 'POST', body: eventRow });
        }
      }
      return send(res, 200, { received: true });
    } catch (error) {
      if (event?.id) {
        await optionalSupabaseRequest('stripe_webhook_events', {
          method: 'POST',
          body: {
            stripe_event_id: event.id,
            event_type: event.type || 'unknown',
            processed: false,
            payload: event,
            error: error.message
          }
        }).catch(() => null);
      }
      return send(res, 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/dev/reset') {
    if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
      return send(res, 403, { error: 'Dev reset is disabled in production.' });
    }
    return send(res, 200, publicState(await writeDb(JSON.parse(JSON.stringify(seed)))));
  }

  if (method === 'GET' && url.pathname === '/api/payments/stripe/success') {
    try {
      const slug = url.searchParams.get('slug');
      const bookingId = url.searchParams.get('booking');
      const token = url.searchParams.get('token');
      const sessionId = url.searchParams.get('session_id') || '';
      const paymentDb = await readDb({ slug });
      const booking = paymentDb.bookings.find(b => b.id === bookingId);
      if (!booking || token !== bookingManageToken(booking)) throw new Error('Invalid payment return link.');
      if (stripeSecretKey && sessionId) {
        const stripeRes = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
          headers: { Authorization: `Bearer ${stripeSecretKey}` }
        });
        const stripeSession = await stripeRes.json().catch(() => ({}));
        if (!stripeRes.ok) throw new Error(stripeSession.error?.message || 'Could not verify Stripe payment.');
        if (stripeSession.client_reference_id !== booking.id || stripeSession.payment_status !== 'paid') {
          throw new Error('Stripe payment has not been completed.');
        }
      }
      booking.paymentStatus = 'paid';
      booking.answers ||= {};
      booking.answers._payment = {
        ...(booking.answers._payment || {}),
        provider: 'stripe',
        status: 'paid',
        checkoutSessionId: sessionId,
        paidAt: new Date().toISOString()
      };
      const saved = await writeDb(paymentDb);
      const savedBooking = saved.bookings.find(b => b.id === booking.id) || booking;
      return redirect(res, `${publicBookingManageLink(saved, savedBooking)}&payment=success`);
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  if (method === 'GET' && url.pathname.startsWith('/api/public/')) {
    const [, , , slug, action] = url.pathname.split('/');
    const publicDb = await readDb({ slug });
    if (action === 'state') return send(res, 200, publicBookingState(publicDb));
    if (action === 'slots') {
      const eventTypeId = url.searchParams.get('eventTypeId');
      const date = url.searchParams.get('date');
      return send(res, 200, { slots: await availableSlots(publicDb, eventTypeId, date), calendarSyncError: publicDb.calendarSyncError || null });
    }
    if (action === 'bookings') {
      const id = url.pathname.split('/')[5];
      const booking = publicDb.bookings.find(b => b.id === id);
      if (!booking || url.searchParams.get('token') !== bookingManageToken(booking)) return send(res, 404, { error: 'Booking not found' });
      return send(res, 200, { booking, eventType: publicDb.eventTypes.find(e => e.id === booking.eventTypeId), settings: publicDb.settings });
    }
  }

  if (method === 'POST' && url.pathname.startsWith('/api/public/')) {
    const [, , , slug, action] = url.pathname.split('/');
    if (action === 'bookings') {
      const publicDb = await readDb({ slug });
      try {
        const result = await createBooking(publicDb, await body(req));
        return send(res, 201, { booking: result.booking, checkoutUrl: result.checkoutUrl, state: publicBookingState(result.state) });
      } catch (error) {
        return send(res, error.statusCode || 400, { error: error.message });
      }
    }
  }

  if (method === 'PATCH' && url.pathname.startsWith('/api/public/')) {
    const parts = url.pathname.split('/');
    const slug = parts[3];
    const action = parts[4];
    const id = parts[5];
    if (action === 'bookings') {
      const publicDb = await readDb({ slug });
      const booking = publicDb.bookings.find(b => b.id === id);
      if (!booking || url.searchParams.get('token') !== bookingManageToken(booking)) return send(res, 404, { error: 'Booking not found' });
      const input = await body(req);
      publicDb.settings = normalizeSettings(publicDb.settings);
      const prefs = publicDb.settings.preferences;
      if (input.action === 'cancel' && !prefs.allowGuestCancel) return send(res, 403, { error: 'Guest cancellation is disabled by the host.' });
      if (input.action === 'reschedule' && !prefs.allowGuestReschedule) return send(res, 403, { error: 'Guest rescheduling is disabled by the host.' });
      const ev = publicDb.eventTypes.find(e => e.id === booking.eventTypeId) || {};
      let emailAction = '';
      if (input.action === 'cancel') {
        booking.status = 'canceled';
        emailAction = 'cancel';
      }
      if (input.action === 'reschedule') {
        if (!(await availableSlots(publicDb, booking.eventTypeId, input.date)).includes(input.time)) return send(res, 409, { error: 'That time is no longer available' });
        booking.date = input.date;
        booking.time = input.time;
        booking.status = 'upcoming';
        booking.calendarSyncStatus = booking.googleCalendarEventId ? 'needs-update' : booking.calendarSyncStatus;
        emailAction = 'reschedule';
      }
      const savedState = await writeDb(publicDb);
      if (emailAction) {
      const savedBooking = savedState.bookings.find(b => b.id === booking.id) || booking;
      savedState.settings = normalizeSettings(savedState.settings);
      const emailResults = savedState.settings.preferences.emailConfirmations
        ? await sendBookingUpdateEmails(savedState, savedBooking, ev, emailAction).catch(error => ({ guest: { error: error.message }, host: { error: error.message } }))
        : { guest: { skipped: true }, host: { skipped: true } };
      applyBookingEmailStatus(savedBooking, emailAction, emailResults);
        const finalState = await writeDb(savedState);
        await writeAuditLog(finalState.user.id, `booking.${emailAction === 'cancel' ? 'canceled' : 'rescheduled'}`, 'booking', savedBooking.id, { actor: 'guest' });
        return send(res, 200, { booking: savedBooking, state: publicBookingState(finalState) });
      }
      return send(res, 200, { booking, state: publicBookingState(savedState) });
    }
  }

  if (method === 'GET' && url.pathname === '/api/state') return send(res, 200, publicState(db));

  if (method === 'PATCH' && url.pathname === '/api/profile') {
    try {
      const input = await body(req);
      if (databaseProvider === 'supabase') {
        const nextDb = await updateSupabaseProfile(db, input);
        setSession(res, nextDb.user.id);
        await writeAuditLog(nextDb.user.id, 'profile.updated', 'workspace', nextDb.user.id);
        return send(res, 200, publicState(nextDb));
      }
      db.user.name = String(input.name || db.user.name).trim();
      db.user.title = String(input.title || '').trim();
      db.user.slug = slugify(input.slug || db.user.slug, db.user.slug);
      db.user.timezone = String(input.timezone || db.user.timezone || seed.availability.timezone).trim();
      db.availability.timezone = db.user.timezone;
      const nextDb = await writeDb(db);
      setSession(res, nextDb.user.id);
      await writeAuditLog(nextDb.user.id, 'profile.updated', 'workspace', nextDb.user.id);
      return send(res, 200, publicState(nextDb));
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/onboarding') {
    try {
      const nextDb = await saveOnboarding(db, await body(req));
      setSession(res, nextDb.user.id);
      await writeAuditLog(nextDb.user.id, 'onboarding.completed', 'workspace', nextDb.user.id);
      return send(res, 200, publicState(nextDb));
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'PUT' && url.pathname === '/api/settings') {
    try {
      const input = await body(req);
      db.settings = normalizeSettings(input);
      db.availability.overrides = db.settings.dateOverrides || [];
      let nextDb;
      if (databaseProvider === 'supabase') {
        await writeWorkspaceSettings(db.user.id, db.settings, db.availability.overrides);
        await writeLegacySettingsMirror(db.user.id, db.settings);
        nextDb = await readSupabaseDb({ userId: db.user.id });
      } else {
        nextDb = await writeDb(db);
      }
      await writeAuditLog(nextDb.user.id, 'settings.updated', 'workspace_settings', nextDb.user.id);
      return send(res, 200, publicState(nextDb));
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'GET' && url.pathname === '/api/oauth/google/status') {
    return send(res, 200, {
      clientIdConfigured: Boolean(googleClientId),
      clientSecretConfigured: Boolean(googleClientSecret),
      mode: googleOAuthMode,
      authRedirectUri: googleAuthRedirectUri,
      calendarRedirectUri: googleCalendarRedirectUri
    });
  }

  if (method === 'POST' && url.pathname === '/api/auth/logout') {
    clearSession(res);
    return send(res, 200, { ok: true });
  }

  if (method === 'POST' && url.pathname === '/api/support/contact') {
    try {
      const input = await body(req);
      const name = String(input.name || '').trim();
      const email = String(input.email || '').trim().toLowerCase();
      const topic = String(input.topic || 'Support').trim();
      const message = String(input.message || '').trim();
      if (!name || !email || !message) return send(res, 400, { error: 'Name, email, and message are required.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'Enter a valid email address.' });
      const entry = {
        id: crypto.randomUUID(),
        name,
        email,
        topic,
        message,
        source: 'marketing_contact',
        createdAt: new Date().toISOString()
      };
      await saveSupportRequest(entry);
      const emailResult = await sendEmail({
        to: supportEmail,
        subject: `Orbit contact: ${topic} from ${name}`,
        html: emailLayout('New Orbit contact request', `
          ${emailSummary([
            ['Name', escapeEmailHtml(name)],
            ['Email', escapeEmailHtml(email)],
            ['Topic', escapeEmailHtml(topic)]
          ])}
          <p style="white-space:pre-line">${escapeEmailHtml(message)}</p>
        `)
      });
      return send(res, 200, {
        ok: true,
        delivery: emailDeliveryState(emailResult),
        message: emailResult?.skipped ? 'Request saved. Configure SUPPORT_EMAIL and RESEND_API_KEY to send it by email.' : 'Request sent.'
      });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  if (method === 'GET' && url.pathname === '/api/auth/google') {
    const intent = url.searchParams.get('intent') === 'signup' ? 'signup' : 'login';
    if (googleOAuthMode === 'mock') {
      db.user.googleLoggedIn = true;
      setSession(res, db.user.id);
      return redirect(res, workspaceRedirect(db.user.id));
    }
    const stateId = crypto.randomUUID();
    oauthStateStore.set(stateId, { flow: 'login', intent, createdAt: new Date().toISOString() });
    setOAuthState(res, stateId, 'login', intent);
    return redirect(res, googleAuthUrl({
      redirectUri: googleAuthRedirectUri,
      scope: 'openid email profile',
      state: stateId
    }));
  }

  if (method === 'GET' && url.pathname === '/api/auth/google/callback') {
    try {
      const stateId = url.searchParams.get('state');
      const code = url.searchParams.get('code');
      const memoryState = oauthStateStore.get(stateId);
      if (!stateId || !(hasOAuthState(req, stateId, 'login') || memoryState?.flow === 'login')) throw new Error('Invalid OAuth state.');
      if (!code) throw new Error(url.searchParams.get('error') || 'Missing Google authorization code.');
      const intent = oauthStateContext(req, stateId, 'login') || memoryState?.intent || 'login';
      oauthStateStore.delete(stateId);
      const { tokens, profile } = await exchangeGoogleCode({ code, redirectUri: googleAuthRedirectUri });
      const nextDb = databaseProvider === 'supabase'
        ? await findOrCreateSupabaseGoogleUser(profile, { tokens, createIfMissing: intent === 'signup' })
        : await writeDb({
          ...db,
          user: {
            ...db.user,
            googleLoggedIn: true,
            name: profile.name || db.user.name,
            email: profile.email || db.user.email,
            picture: profile.picture || db.user.picture
          },
          googleTokens: {
            ...(db.googleTokens || {}),
            login: {
              accessToken: tokens.access_token,
              refreshToken: tokens.refresh_token || db.googleTokens?.login?.refreshToken,
              expiresAt: Date.now() + Number(tokens.expires_in || 0) * 1000,
              scope: tokens.scope,
              email: profile.email
            }
          }
        });
      setSession(res, nextDb.user.id);
      return redirect(res, workspaceRedirect(nextDb.user.id));
    } catch (error) {
      if (error.code === 'account_not_found') return redirect(res, '/signup?error=account_not_found');
      return send(res, 500, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/google') {
    db.user.googleLoggedIn = true;
    setSession(res, db.user.id);
    return send(res, 200, publicState(await writeDb(db)));
  }

  if (method === 'POST' && url.pathname === '/api/integrations/google-calendar/connect') {
    db.user.googleCalendarConnected = true;
    const g = db.integrations.find(i => i.id === 'google-calendar');
    if (g) g.connected = true;
    return send(res, 200, publicState(await writeDb(db)));
  }

  if (method === 'GET' && url.pathname === '/api/integrations/google-calendar') {
    if (googleOAuthMode === 'mock') {
      db.user.googleLoggedIn = true;
      db.user.googleCalendarConnected = true;
      const g = db.integrations.find(i => i.id === 'google-calendar');
      if (g) g.connected = true;
      const nextDb = await writeDb(db);
      setSession(res, nextDb.user.id);
      return redirect(res, workspaceRedirect(nextDb.user.id));
    }
    const stateId = crypto.randomUUID();
    oauthStateStore.set(stateId, { flow: 'calendar', userId: db.user.id, createdAt: new Date().toISOString() });
    setOAuthState(res, stateId, 'calendar');
    return redirect(res, googleAuthUrl({
      redirectUri: googleCalendarRedirectUri,
      scope: [
        'openid',
        'email',
        'profile',
        'https://www.googleapis.com/auth/calendar.events',
        'https://www.googleapis.com/auth/calendar.freebusy'
      ].join(' '),
      state: stateId
    }));
  }

  if (method === 'GET' && url.pathname === '/api/integrations/google-calendar/callback') {
    try {
      const stateId = url.searchParams.get('state');
      const code = url.searchParams.get('code');
      const memoryState = oauthStateStore.get(stateId);
      if (!stateId || !(hasOAuthState(req, stateId, 'calendar') || memoryState?.flow === 'calendar')) throw new Error('Invalid OAuth state.');
      if (!code) throw new Error(url.searchParams.get('error') || 'Missing Google authorization code.');
      oauthStateStore.delete(stateId);
      const { tokens, profile } = await exchangeGoogleCode({ code, redirectUri: googleCalendarRedirectUri });
      const nextDb = databaseProvider === 'supabase'
        ? await findOrCreateSupabaseGoogleUser(profile, { tokens, calendar: true })
        : await writeDb({
          ...db,
          user: {
            ...db.user,
            googleLoggedIn: true,
            googleCalendarConnected: true,
            name: profile.name || db.user.name,
            email: profile.email || db.user.email,
            picture: profile.picture || db.user.picture
          },
          integrations: db.integrations.map(i => i.id === 'google-calendar' ? { ...i, connected: true } : i),
          googleTokens: {
            ...(db.googleTokens || {}),
            calendar: {
              accessToken: tokens.access_token,
              refreshToken: tokens.refresh_token || db.googleTokens?.calendar?.refreshToken,
              expiresAt: Date.now() + Number(tokens.expires_in || 0) * 1000,
              scope: tokens.scope,
              email: profile.email
            }
          }
        });
      setSession(res, nextDb.user.id);
      return redirect(res, workspaceRedirect(nextDb.user.id));
    } catch (error) {
      return send(res, 500, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/integrations/toggle') {
    const { id } = await body(req);
    const integration = db.integrations.find(i => i.id === id);
    if (!integration) return send(res, 404, { error: 'Integration not found' });
    integration.connected = !integration.connected;
    let nextDb;
    if (databaseProvider === 'supabase') {
      await supabaseRequest('integrations', {
        method: 'PATCH',
        query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(id)}`,
        body: { connected: integration.connected, updated_at: new Date().toISOString() }
      });
      nextDb = await readSupabaseDb({ userId: db.user.id });
    } else {
      nextDb = await writeDb(db);
    }
    await writeAuditLog(nextDb.user.id, 'integration.toggled', 'integration', integration.id, { connected: integration.connected });
    return send(res, 200, publicState(nextDb));
  }

  if (method === 'POST' && url.pathname === '/api/event-types') {
    const input = await body(req);
    if (!input.name || !input.duration) return send(res, 400, { error: 'Name and duration are required' });
    const id = crypto.randomUUID();
    db.eventTypes.push({
      id,
      name: input.name,
      slug: slugify(input.slug || input.name, 'event'),
      duration: Number(input.duration),
      price: Number(input.price || 0),
      active: input.active === undefined ? true : Boolean(input.active),
      location: input.location || 'Google Meet',
      color: input.color || '#c5f53c',
      description: input.description || '',
      questions: Array.isArray(input.questions) ? input.questions : String(input.questions || '').split('\n').map(q => q.trim()).filter(Boolean)
    });
    let nextDb;
    if (databaseProvider === 'supabase') {
      await supabaseRequest('event_types', {
        method: 'POST',
        body: {
          id,
          owner_user_id: db.user.id,
          name: input.name,
          slug: slugify(input.slug || input.name, 'event'),
          duration_minutes: Number(input.duration),
          price_cents: cents(input.price),
          active: input.active === undefined ? true : Boolean(input.active),
          location: input.location || 'Google Meet',
          color: input.color || '#c5f53c',
          description: input.description || '',
          questions: Array.isArray(input.questions) ? input.questions : String(input.questions || '').split('\n').map(q => q.trim()).filter(Boolean)
        }
      });
      nextDb = await readSupabaseDb({ userId: db.user.id });
    } else {
      nextDb = await writeDb(db);
    }
    const created = nextDb.eventTypes.find(eventType => eventType.slug === slugify(input.slug || input.name, 'event'));
    await writeAuditLog(nextDb.user.id, 'event_type.created', 'event_type', created?.id || id);
    return send(res, 201, publicState(nextDb));
  }

  if (method === 'PATCH' && url.pathname.startsWith('/api/event-types/')) {
    const id = url.pathname.split('/').pop();
    const input = await body(req);
    const ev = db.eventTypes.find(e => e.id === id);
    if (!ev) return send(res, 404, { error: 'Event type not found' });
    Object.assign(ev, input);
    if (input.slug !== undefined) ev.slug = slugify(input.slug || input.name || ev.name, ev.slug);
    if (input.duration) ev.duration = Number(input.duration);
    if (input.price !== undefined) ev.price = Number(input.price);
    if (input.questions !== undefined) ev.questions = Array.isArray(input.questions) ? input.questions : String(input.questions || '').split('\n').map(q => q.trim()).filter(Boolean);
    if (input.active !== undefined) ev.active = Boolean(input.active);
    let nextDb;
    if (databaseProvider === 'supabase') {
      await supabaseRequest('event_types', {
        method: 'PATCH',
        query: `?id=eq.${id}&owner_user_id=eq.${db.user.id}`,
        body: {
          name: ev.name,
          slug: ev.slug,
          duration_minutes: ev.duration,
          price_cents: cents(ev.price),
          active: ev.active,
          location: ev.location,
          color: ev.color,
          description: ev.description,
          questions: ev.questions || [],
          updated_at: new Date().toISOString()
        }
      });
      nextDb = await readSupabaseDb({ userId: db.user.id });
    } else {
      nextDb = await writeDb(db);
    }
    await writeAuditLog(nextDb.user.id, 'event_type.updated', 'event_type', id);
    return send(res, 200, publicState(nextDb));
  }

  if (method === 'PUT' && url.pathname === '/api/availability') {
    const input = await body(req);
    db.availability = {
      ...input,
      overrides: input.overrides || db.availability.overrides || db.settings?.dateOverrides || []
    };
    db.settings = normalizeSettings({
      ...db.settings,
      dateOverrides: db.availability.overrides
    });
    let nextDb;
    if (databaseProvider === 'supabase') {
      await supabaseRequest('availability_rules', {
        method: 'PATCH',
        query: `?owner_user_id=eq.${db.user.id}`,
        body: {
          timezone: db.availability.timezone,
          buffer_before_minutes: db.availability.rules.bufferBefore,
          buffer_after_minutes: db.availability.rules.bufferAfter,
          minimum_notice_hours: db.availability.rules.minimumNoticeHours,
          weekly: db.availability.weekly,
          updated_at: new Date().toISOString()
        }
      });
      await writeWorkspaceSettings(db.user.id, db.settings, db.availability.overrides);
      await writeLegacySettingsMirror(db.user.id, db.settings);
      nextDb = await readSupabaseDb({ userId: db.user.id });
    } else {
      nextDb = await writeDb(db);
    }
    await writeAuditLog(nextDb.user.id, 'availability.updated', 'availability', nextDb.user.id, {
      overrideCount: nextDb.availability.overrides?.length || 0
    });
    return send(res, 200, publicState(nextDb));
  }

  if (method === 'GET' && url.pathname === '/api/slots') {
    const eventTypeId = url.searchParams.get('eventTypeId');
    const date = url.searchParams.get('date');
    return send(res, 200, { slots: await availableSlots(db, eventTypeId, date), calendarSyncError: db.calendarSyncError || null });
  }

  if (method === 'POST' && url.pathname === '/api/bookings') {
    try {
      return send(res, 201, await createBooking(db, await body(req)));
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'PATCH' && url.pathname.startsWith('/api/bookings/')) {
    const id = url.pathname.split('/').pop();
    const input = await body(req);
    const booking = db.bookings.find(b => b.id === id);
    if (!booking) return send(res, 404, { error: 'Booking not found' });
    const ev = db.eventTypes.find(e => e.id === booking.eventTypeId) || {};
    let emailAction = '';
    if (input.action === 'cancel') {
      booking.status = 'canceled';
      emailAction = 'cancel';
    }
    if (input.action === 'reschedule') {
      if (!(await availableSlots(db, booking.eventTypeId, input.date)).includes(input.time)) return send(res, 409, { error: 'That time is no longer available' });
      booking.date = input.date;
      booking.time = input.time;
      booking.status = 'upcoming';
      booking.calendarSyncStatus = booking.googleCalendarEventId ? 'needs-update' : booking.calendarSyncStatus;
      emailAction = 'reschedule';
    }
    const savedState = await writeDb(db);
    if (emailAction) {
      const savedBooking = savedState.bookings.find(b => b.id === booking.id) || booking;
      savedState.settings = normalizeSettings(savedState.settings);
      const emailResults = savedState.settings.preferences.emailConfirmations
        ? await sendBookingUpdateEmails(savedState, savedBooking, ev, emailAction).catch(error => {
          console.error('Booking update email task failed:', error.message);
          return { guest: { error: error.message }, host: { error: error.message } };
        })
        : { guest: { skipped: true }, host: { skipped: true } };
      applyBookingEmailStatus(savedBooking, emailAction, emailResults);
      const finalState = await writeDb(savedState);
      await writeAuditLog(finalState.user.id, `booking.${emailAction === 'cancel' ? 'canceled' : 'rescheduled'}`, 'booking', savedBooking.id);
      return send(res, 200, publicState(finalState));
    }
    return send(res, 200, publicState(savedState));
  }

  send(res, 404, { error: 'Not found' });
}

async function statik(req, res, url) {
  let file = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const target = path.normalize(path.join(publicDir, file));
  if (!target.startsWith(publicDir)) return send(res, 403, 'Forbidden', 'text/plain');
  const ext = path.extname(target);
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png' };
  try {
    send(res, 200, await readFile(target), types[ext] || 'application/octet-stream');
  } catch {
    if (!ext) {
      return send(res, 200, await readFile(path.join(publicDir, 'index.html')), types['.html']);
    }
    send(res, 404, 'Not found', 'text/plain');
  }
}

export async function handler(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) return api(req, res, url);
    return statik(req, res, url);
  } catch (error) {
    send(res, 500, { error: error.message });
  }
}

export default handler;

if (!process.env.VERCEL) {
  const server = createServer(handler);

  server.on('error', error => {
    if (error.code === 'EADDRINUSE') {
      console.log(`Orbit server already running at http://localhost:${port}`);
      return;
    }
    throw error;
  });

  server.listen(port, () => console.log(`Orbit running at http://localhost:${port}`));
}
