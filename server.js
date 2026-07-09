import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { coordinate, MemoryService, resolveTemporalIntent, completionMessage } from './orbit-core/src/index.js';
import { buildCalendarContext } from './orbit-core/src/context/calendar-context.js';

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
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';
const sessionSecret = process.env.ORBIT_SESSION_SECRET || googleClientSecret || supabaseServiceRoleKey || 'orbit-local-dev-secret';
const tokenEncryptionSecret = process.env.TOKEN_ENCRYPTION_KEY || sessionSecret;
const resendApiKey = process.env.RESEND_API_KEY || '';
const emailFrom = process.env.EMAIL_FROM || 'Orbit <onboarding@resend.dev>';
const resendVerifiedDomain = String(process.env.RESEND_VERIFIED_DOMAIN || '').trim().toLowerCase();
const supportEmail = process.env.SUPPORT_EMAIL || process.env.EMAIL_FROM || '';
const cronSecret = process.env.CRON_SECRET || '';
const reminderCronSchedule = process.env.REMINDER_CRON_SCHEDULE || '0 8 * * *';
const oauthStateStore = new Map();
let bookingMeetingColumnsAvailable;
const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || '';
const appUrl = (process.env.PUBLIC_APP_URL || process.env.APP_URL || (productionHost ? `https://${productionHost}` : `http://127.0.0.1:${port}`)).replace(/\/$/, '');
const stripeSecretKey = process.env.STRIPE_SECRET_KEY || '';
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
const stripeConnectClientId = process.env.STRIPE_CONNECT_CLIENT_ID || '';
const stripeConnectRedirectUri = process.env.STRIPE_CONNECT_REDIRECT_URI || `${appUrl}/api/integrations/stripe/callback`;
const zoomClientId = process.env.ZOOM_CLIENT_ID || '';
const zoomClientSecret = process.env.ZOOM_CLIENT_SECRET || '';
const zoomRedirectUri = process.env.ZOOM_REDIRECT_URI || `${appUrl}/api/integrations/zoom/callback`;
const microsoftIntegrationClientId = process.env.MICROSOFT_INTEGRATION_CLIENT_ID || '';
const microsoftIntegrationClientSecret = process.env.MICROSOFT_INTEGRATION_CLIENT_SECRET || '';
const microsoftIntegrationTenant = process.env.MICROSOFT_INTEGRATION_TENANT || 'common';
const microsoftIntegrationRedirectUri = process.env.MICROSOFT_INTEGRATION_REDIRECT_URI || `${appUrl}/api/integrations/teams/callback`;
const linkedinClientId = process.env.LINKEDIN_CLIENT_ID || '';
const linkedinClientSecret = process.env.LINKEDIN_CLIENT_SECRET || '';
const linkedinRedirectUri = process.env.LINKEDIN_REDIRECT_URI || `${appUrl}/api/integrations/linkedin/callback`;
const integrationOAuthMode = process.env.INTEGRATION_OAUTH_MODE || 'real';
const openAiApiKey = process.env.OPENAI_API_KEY || '';
const openAiModel = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
const anthropicApiKey = process.env.ANTHROPIC_API_KEY || '';
const anthropicModel = process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-latest';
const livekitUrl = String(process.env.LIVEKIT_URL || '').trim().replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:').replace(/\/$/, '');
const livekitApiKey = process.env.LIVEKIT_API_KEY || '';
const livekitApiSecret = process.env.LIVEKIT_API_SECRET || '';
const requestWindows = new Map();
const webauthnRpId = process.env.WEBAUTHN_RP_ID || new URL(appUrl).hostname;
const webauthnOrigin = process.env.WEBAUTHN_ORIGIN || appUrl;
const microsoftAuthEnabled = process.env.MICROSOFT_AUTH_ENABLED === 'true';
const appleAuthEnabled = process.env.APPLE_AUTH_ENABLED === 'true';
const enterpriseSsoEnabled = process.env.ENTERPRISE_SSO_ENABLED === 'true';
const productionRuntime = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');
const profileLanguages = new Set([
  'English', 'Portuguese', 'Spanish', 'French', 'German', 'Italian', 'Dutch', 'Polish', 'Swedish', 'Norwegian', 'Danish', 'Finnish',
  'Irish', 'Czech', 'Slovak', 'Hungarian', 'Romanian', 'Bulgarian', 'Greek', 'Turkish', 'Arabic', 'Hebrew', 'Hindi', 'Bengali',
  'Chinese', 'Japanese', 'Korean', 'Vietnamese', 'Thai', 'Indonesian', 'Malay', 'Filipino', 'Russian', 'Ukrainian', 'Portuguese (Brazil)'
]);

const defaultSettings = {
  preferences: {
    language: 'English',
    dateFormat: 'Month day, year',
    timeFormat: '24h',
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
  },
  ai: {
    plan: 'Launch',
    dailyLimit: 25,
    monthlyLimit: 250,
    day: '',
    month: '',
    usedToday: 0,
    usedThisMonth: 0,
    providerUsage: {}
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
    country: 'Portugal',
    welcomeMessage: 'Welcome to my scheduling page. Please follow the instructions to add an event to my calendar.',
    googleLoggedIn: false,
    googleCalendarConnected: false
  },
  eventTypes: [
    { id: 'discovery', name: 'Discovery Call', slug: 'discovery', duration: 30, price: 0, active: true, location: 'Google Meet', color: '#c5f53c', eventFormat: 'one-on-one', capacity: 1, description: 'A quick intro to understand your needs and see if we are a good fit.', questions: ['What should we cover?'] },
    { id: 'strategy', name: 'Strategy Session', slug: 'strategy', duration: 60, price: 150, active: true, location: 'Zoom', color: '#7dd3fc', eventFormat: 'one-on-one', capacity: 1, description: 'A focused session to align on your goals and create a winning plan.', questions: ['What would you like to focus on?', 'Anything else we should know?'] },
    { id: 'implementation', name: 'Implementation Call', slug: 'implementation', duration: 90, price: 250, active: true, location: 'Microsoft Teams', color: '#f0abfc', eventFormat: 'collective', capacity: 1, description: 'Hands-on working session to get your project shipped.', questions: ['What are we implementing?'] },
    { id: 'candidate-screen', name: 'Candidate Screen', slug: 'candidate-screen', duration: 30, price: 0, active: true, location: 'Google Meet', color: '#7dd3fc', eventFormat: 'one-on-one', capacity: 1, description: 'A structured first conversation with a candidate.', questions: ['Which role are you applying for?'] },
    { id: 'office-hours', name: 'Office Hours', slug: 'office-hours', duration: 20, price: 0, active: true, location: 'Google Meet', color: '#facc15', eventFormat: 'one-on-one', capacity: 1, description: 'Short focused time for students, clients, or internal teammates.', questions: ['What topic should we focus on?'] },
    { id: 'webinar', name: 'Webinar', slug: 'webinar', duration: 60, price: 0, active: true, location: 'Zoom', color: '#60a5fa', eventFormat: 'group', capacity: 25, description: 'A group event where multiple invitees can join the same time slot.', questions: ['What are you hoping to learn?'] },
    { id: 'panel-interview', name: 'Panel Interview', slug: 'panel-interview', duration: 60, price: 0, active: true, location: 'Microsoft Teams', color: '#a78bfa', eventFormat: 'collective', capacity: 1, description: 'Multiple hosts meet one invitee when everyone is available.', questions: ['Which role is this interview for?'] },
    { id: 'sales-routing', name: 'Sales Routing Call', slug: 'sales-routing', duration: 30, price: 0, active: true, location: 'Zoom', color: '#bef264', eventFormat: 'round-robin', capacity: 1, description: 'Rotate one-on-one meetings across available teammates.', questions: ['Company size', 'What are you evaluating?'] }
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
    { id: 'zoom', name: 'Zoom', category: 'Video', connected: false, description: 'Auto-generate Zoom links.' },
    { id: 'google-meet', name: 'Google Meet', category: 'Video', connected: false, description: 'Create Meet links through Google Calendar.' },
    { id: 'orbit-video', name: 'Orbit Video', category: 'Video', connected: false, description: 'Run branded video meetings directly inside Orbit.' },
    { id: 'teams', name: 'Microsoft Teams', category: 'Video', connected: false, description: 'Create Teams meetings automatically.' },
    { id: 'stripe', name: 'Stripe', category: 'Payments', connected: false, description: 'Collect deposits and paid appointments.' },
    { id: 'gmail', name: 'Gmail', category: 'Email', connected: false, description: 'Share booking links from email workflows.' },
    { id: 'outlook', name: 'Outlook', category: 'Email', connected: false, description: 'Prepare Outlook add-in and Microsoft inbox workflows.' },
    { id: 'slack', name: 'Slack', category: 'Messaging', connected: false, description: 'Send booking activity into team channels.' },
    { id: 'salesforce', name: 'Salesforce', category: 'Sales & CRM', connected: false, description: 'Route prospects from CRM records into Orbit scheduling.' },
    { id: 'hubspot', name: 'HubSpot', category: 'Sales & CRM', connected: false, description: 'Keep booking actions close to pipeline and service workflows.' },
    { id: 'activecampaign', name: 'ActiveCampaign', category: 'Sales & CRM', connected: false, description: 'Trigger scheduling from marketing automation journeys.' },
    { id: 'linkedin', name: 'LinkedIn', category: 'Sales & CRM', connected: false, description: 'Share scheduling links while prospecting or recruiting.' },
    { id: 'greenhouse', name: 'Greenhouse', category: 'Recruiting', connected: false, description: 'Coordinate candidate screens and panel interviews.' },
    { id: 'zapier', name: 'Zapier', category: 'Automation', connected: false, description: 'Connect Orbit to thousands of workflow destinations.' },
    { id: 'intercom', name: 'Intercom', category: 'Support', connected: false, description: 'Offer meetings directly from customer conversations.' },
    { id: 'notion', name: 'Notion', category: 'Productivity', connected: false, description: 'Keep scheduling playbooks and links near team knowledge.' },
    { id: 'openai', name: 'ChatGPT / OpenAI', category: 'AI', connected: false, description: 'Use OpenAI models for live Orbit AI chat and scheduling drafts.' },
    { id: 'claude', name: 'Claude', category: 'AI', connected: false, description: 'Prepare AI-assisted meeting briefs and follow-up workflows.' },
    { id: 'wispr-flow', name: 'Wispr Flow', category: 'AI', connected: false, description: 'Use polished voice dictation with Orbit AI prompts and scheduling workflows.' },
    { id: 'paypal', name: 'PayPal', category: 'Payments', connected: false, description: 'Add additional global payment options.' },
    { id: 'webex', name: 'Webex', category: 'Video', connected: false, description: 'Support enterprise video conferencing workflows.' },
    { id: 'analytics', name: 'Analytics', category: 'Analytics', connected: false, description: 'Measure booking conversion and operational performance.' },
    { id: 'api', name: 'Orbit API', category: 'Developer', connected: false, description: 'Build custom scheduling flows with endpoints and webhooks.' },
    { id: 'webhooks', name: 'Webhooks', category: 'Developer', connected: false, description: 'Send booking and cancellation events into custom systems.' },
    { id: 'embed', name: 'Website embeds', category: 'Embed', connected: false, description: 'Place booking flows and event links inside websites and campaigns.' },
    { id: 'sso', name: 'SSO', category: 'Security', connected: false, description: 'Prepare identity provider login and enterprise account controls.' },
    { id: 'audit', name: 'Audit readiness', category: 'Security', connected: false, description: 'Track launch, compliance, and operational readiness checks.' },
    { id: 'chrome', name: 'Chrome extension', category: 'Extensions', connected: false, description: 'Use Orbit from Gmail, LinkedIn, CRM pages, and web apps.' },
    { id: 'edge', name: 'Edge extension', category: 'Extensions', connected: false, description: 'Bring Orbit into Microsoft Edge and M365 browser workflows.' },
    { id: 'firefox', name: 'Firefox extension', category: 'Extensions', connected: false, description: 'Prepare Firefox quick scheduling actions.' },
    { id: 'safari', name: 'Safari extension', category: 'Extensions', connected: false, description: 'Prepare Safari and Apple ecosystem scheduling actions.' },
    { id: 'ios-app', name: 'iOS app', category: 'Extensions', connected: false, description: 'Prepare App Store packaging after PWA launch validation.' },
    { id: 'android-app', name: 'Android app', category: 'Extensions', connected: false, description: 'Prepare Google Play packaging after PWA launch validation.' }
  ],
  integrationConnections: {},
  team: {
    name: 'Orbit team',
    members: [],
    invitations: [],
    eventRouting: {}
  },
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
  const db = JSON.parse(await readFile(dbPath, 'utf8'));
  db.customers ||= [];
  db.integrationConnections ||= {};
  db.team = normalizeTeam(db);
  return db;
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

function normalizeContacts(db) {
  const contacts = new Map();
  const eventTypes = new Map((db.eventTypes || []).map(event => [event.id, event]));
  const upsert = (email, details = {}) => {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail) return null;
    const current = contacts.get(normalizedEmail) || {
      id: details.id || normalizedEmail,
      name: details.name || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      phone: '',
      notes: '',
      linkedinUrl: '',
      bookingCount: 0,
      upcomingCount: 0,
      canceledCount: 0,
      totalRevenue: 0,
      lastBookingAt: '',
      nextBookingAt: '',
      createdAt: '',
      updatedAt: ''
    };
    contacts.set(normalizedEmail, {
      ...current,
      ...Object.fromEntries(Object.entries(details).filter(([, value]) => value !== undefined && value !== null && value !== '')),
      email: normalizedEmail
    });
    return contacts.get(normalizedEmail);
  };

  for (const customer of db.customers || []) {
    upsert(customer.email, {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      notes: customer.notes,
      linkedinUrl: customer.linkedinUrl || customer.linkedin_url,
      createdAt: customer.createdAt || customer.created_at,
      updatedAt: customer.updatedAt || customer.updated_at
    });
  }

  const now = new Date();
  for (const booking of db.bookings || []) {
    const contact = upsert(booking.inviteeEmail, {
      name: booking.inviteeName,
      phone: booking.answers?.phone,
      linkedinUrl: booking.answers?.linkedinUrl
    });
    if (!contact) continue;
    if (!contact.notes && booking.answers?.notes) contact.notes = booking.answers.notes;
    const event = eventTypes.get(booking.eventTypeId) || {};
    const when = `${booking.date || ''}T${booking.time || '00:00'}:00`;
    const isUpcoming = booking.status === 'upcoming' && new Date(when) >= now;
    contact.bookingCount += 1;
    contact.upcomingCount += isUpcoming ? 1 : 0;
    contact.canceledCount += booking.status === 'canceled' ? 1 : 0;
    if (booking.status !== 'canceled') contact.totalRevenue += Number(event.price || 0);
    if (!contact.lastBookingAt || when > contact.lastBookingAt) contact.lastBookingAt = when;
    if (isUpcoming && (!contact.nextBookingAt || when < contact.nextBookingAt)) contact.nextBookingAt = when;
    if (!contact.updatedAt || booking.createdAt > contact.updatedAt) contact.updatedAt = booking.createdAt;
  }

  return [...contacts.values()]
    .map(contact => ({
      ...contact,
      totalRevenue: Number(contact.totalRevenue || 0)
    }))
    .sort((a, b) => String(b.updatedAt || b.lastBookingAt || '').localeCompare(String(a.updatedAt || a.lastBookingAt || '')));
}

function accountExport(db) {
  return {
    exportedAt: new Date().toISOString(),
    product: 'Orbit',
    formatVersion: 1,
    profile: {
      name: db.user.name,
      email: db.user.email,
      title: db.user.title,
      slug: db.user.slug,
      timezone: db.user.timezone,
      createdAccountId: db.user.id
    },
    eventTypes: db.eventTypes,
    availability: db.availability,
    bookings: db.bookings,
    contacts: normalizeContacts(db),
    team: db.team,
    settings: db.settings,
    integrations: db.integrations.map(item => ({
      id: item.id,
      name: item.name,
      category: item.category,
      connected: Boolean(item.connected)
    }))
  };
}

async function deleteAccount(db) {
  if (databaseProvider === 'supabase') {
    const authUserId = db.user.authUserId;
    await supabaseRequest('orbit_users', { method: 'DELETE', query: `?id=eq.${db.user.id}` });
    if (authUserId) {
      await supabaseAuthRequest(`admin/users/${authUserId}`, { method: 'DELETE' }).catch(error => {
        console.error('Supabase Auth account cleanup failed:', error.message);
      });
    }
    return;
  }
  await writeFile(dbPath, JSON.stringify(seed, null, 2));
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

function requestIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
}

function allowRequest(req, bucket, limit, windowMs = 60_000) {
  const key = `${bucket}:${requestIp(req)}`;
  const now = Date.now();
  const current = requestWindows.get(key);
  if (!current || current.resetAt <= now) {
    requestWindows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  if (requestWindows.size > 2000) {
    for (const [entryKey, entry] of requestWindows) {
      if (entry.resetAt <= now) requestWindows.delete(entryKey);
    }
  }
  return true;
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
  if (!supabaseUrl || !supabaseServiceRoleKey) return null;
  try {
    return await supabaseRequest(table, options);
  } catch (error) {
    if (error.statusCode === 404 || ['PGRST205', '42P01'].includes(error.code)) return null;
    throw error;
  }
}

async function supabaseAuthRequest(endpoint, { method = 'GET', body: payload, accessToken = '', query = '' } = {}) {
  if (!supabaseUrl || !supabaseServiceRoleKey) throw new Error('Supabase Auth is not configured.');
  const response = await fetch(`${supabaseUrl}/auth/v1/${endpoint}${query}`, {
    method,
    headers: {
      apikey: supabaseAnonKey || supabaseServiceRoleKey,
      Authorization: `Bearer ${accessToken || supabaseServiceRoleKey}`,
      'Content-Type': 'application/json'
    },
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.msg || data.message || data.error_description || data.error || `Authentication failed (${response.status}).`);
    error.statusCode = response.status;
    error.code = data.error_code || data.code;
    throw error;
  }
  return data;
}

function authProviderName(identity = {}) {
  return identity.provider || identity.identity_data?.provider || 'email';
}

async function workspaceForSupabaseAuthUser(authUser, { createIfMissing = false, provider = 'email' } = {}) {
  if (!authUser?.id || !authUser.email) throw new Error('The authentication provider did not return a valid user.');
  let user = (await supabaseRequest('orbit_users', {
    query: `?auth_user_id=eq.${authUser.id}&select=*&limit=1`
  }))[0];
  if (!user) {
    user = (await supabaseRequest('orbit_users', {
      query: `?email=eq.${encodeURIComponent(String(authUser.email).toLowerCase())}&select=*&limit=1`
    }))[0];
  }
  if (!user && !createIfMissing) {
    const error = new Error('No Orbit account exists for this address. Sign up first.');
    error.code = 'account_not_found';
    throw error;
  }
  const profile = authUser.user_metadata || {};
  if (!user) {
    [user] = await supabaseRequest('orbit_users', {
      method: 'POST',
      query: '?select=*',
      body: {
        auth_user_id: authUser.id,
        email: String(authUser.email).toLowerCase(),
        name: profile.full_name || profile.name || String(authUser.email).split('@')[0],
        title: 'Scheduling host',
        slug: await uniqueUserSlug(profile.full_name || profile.name || String(authUser.email).split('@')[0]),
        timezone: seed.availability.timezone,
        picture_url: profile.avatar_url || profile.picture || null,
        google_logged_in: provider === 'google',
        google_calendar_connected: false
      }
    });
  } else {
    [user] = await supabaseRequest('orbit_users', {
      method: 'PATCH',
      query: `?id=eq.${user.id}&select=*`,
      body: {
        auth_user_id: authUser.id,
        google_logged_in: provider === 'google' ? true : user.google_logged_in,
        picture_url: user.picture_url || profile.avatar_url || profile.picture || null,
        updated_at: new Date().toISOString()
      }
    });
  }
  await ensureSupabaseUserResources(user.id);
  return readSupabaseDb({ userId: user.id });
}

async function completeSupabaseAuthentication(res, session, { intent = 'login' } = {}) {
  const authUser = session.user || await supabaseAuthRequest('user', { accessToken: session.access_token });
  const provider = authProviderName(authUser.identities?.[0] || authUser.app_metadata || {});
  const actorDb = await workspaceForSupabaseAuthUser(authUser, {
    createIfMissing: intent === 'signup',
    provider
  });
  const invitedWorkspaceId = await activatePendingWorkspaceInvitations(actorDb.user);
  const nextDb = invitedWorkspaceId
    ? await readSupabaseDb({ userId: invitedWorkspaceId })
    : actorDb;
  await attachWorkspaceContext(nextDb, actorDb.user.id);
  setSession(res, nextDb.user.id, actorDb.user.id);
  setSupabaseAuthSession(res, session);
  return nextDb;
}

async function workspaceAccess(workspaceOwnerId, actorUserId) {
  if (!workspaceOwnerId || !actorUserId) return null;
  if (workspaceOwnerId === actorUserId) {
    return { role: 'Owner', isOwner: true, canManage: true };
  }
  if (databaseProvider !== 'supabase') return null;
  const [membership] = await supabaseRequest('workspace_members', {
    query: `?workspace_owner_id=eq.${workspaceOwnerId}&member_user_id=eq.${actorUserId}&status=eq.active&select=role,status&limit=1`
  });
  if (!membership) return null;
  const role = membership.role === 'admin' ? 'Admin' : 'Member';
  return { role, isOwner: false, canManage: role === 'Admin' };
}

async function workspaceCatalog(actorUserId, currentWorkspaceId = actorUserId) {
  if (databaseProvider !== 'supabase') {
    const db = await readDb();
    return [{ id: db.user.id, name: db.user.name, slug: db.user.slug, role: 'Owner', current: true }];
  }
  const [actorRows, memberships] = await Promise.all([
    supabaseRequest('orbit_users', { query: `?id=eq.${actorUserId}&select=id,name,slug&limit=1` }),
    supabaseRequest('workspace_members', {
      query: `?member_user_id=eq.${actorUserId}&status=eq.active&select=workspace_owner_id,role`
    })
  ]);
  const actor = actorRows[0];
  const ownerIds = [...new Set(memberships.map(item => item.workspace_owner_id).filter(id => id !== actorUserId))];
  const sharedOwners = ownerIds.length
    ? await supabaseRequest('orbit_users', {
      query: `?id=in.(${ownerIds.join(',')})&select=id,name,slug`
    })
    : [];
  const roleByOwner = new Map(memberships.map(item => [
    item.workspace_owner_id,
    item.role === 'admin' ? 'Admin' : 'Member'
  ]));
  return [
    ...(actor ? [{ ...actor, role: 'Owner' }] : []),
    ...sharedOwners.map(owner => ({ ...owner, role: roleByOwner.get(owner.id) || 'Member' }))
  ].map(workspace => ({ ...workspace, current: workspace.id === currentWorkspaceId }));
}

async function attachWorkspaceContext(db, actorUserId) {
  const access = await workspaceAccess(db.user.id, actorUserId);
  if (!access) {
    const error = new Error('You no longer have access to this workspace.');
    error.statusCode = 403;
    throw error;
  }
  db.access = {
    workspaceId: db.user.id,
    actorUserId,
    ...access
  };
  db.workspaces = await workspaceCatalog(actorUserId, db.user.id);
  return db;
}

async function activatePendingWorkspaceInvitations(actorUser) {
  if (databaseProvider !== 'supabase' || !actorUser?.id || !actorUser.email) return null;
  const invitations = await supabaseRequest('workspace_invitations', {
    query: `?email=eq.${encodeURIComponent(String(actorUser.email).toLowerCase())}&accepted_at=is.null&revoked_at=is.null&select=*&order=created_at.asc`
  });
  const now = Date.now();
  let firstWorkspaceId = null;
  for (const invitation of invitations.filter(item => new Date(item.expires_at).getTime() > now)) {
    const existing = await supabaseRequest('workspace_members', {
      query: `?workspace_owner_id=eq.${invitation.workspace_owner_id}&member_user_id=eq.${actorUser.id}&select=id&limit=1`
    });
    const membership = {
      workspace_owner_id: invitation.workspace_owner_id,
      member_user_id: actorUser.id,
      role: invitation.role === 'admin' ? 'admin' : 'member',
      status: 'active',
      updated_at: new Date().toISOString()
    };
    if (existing.length) {
      await supabaseRequest('workspace_members', {
        method: 'PATCH',
        query: `?id=eq.${existing[0].id}`,
        body: membership
      });
    } else {
      await supabaseRequest('workspace_members', { method: 'POST', body: membership });
    }
    await supabaseRequest('workspace_invitations', {
      method: 'PATCH',
      query: `?id=eq.${invitation.id}`,
      body: { accepted_at: new Date().toISOString() }
    });
    const ownerDb = await readSupabaseDb({ userId: invitation.workspace_owner_id });
    ownerDb.team = normalizeTeam(ownerDb);
    const managedMember = ownerDb.team.members.find(member =>
      !member.isOwner && String(member.email).toLowerCase() === String(actorUser.email).toLowerCase()
    );
    if (managedMember) {
      managedMember.userId = actorUser.id;
      managedMember.name = actorUser.name || managedMember.name;
      managedMember.status = 'active';
      managedMember.active = true;
      await saveTeamState(ownerDb);
    }
    firstWorkspaceId ||= invitation.workspace_owner_id;
  }
  return firstWorkspaceId;
}

async function readPasskeys(db) {
  if (databaseProvider === 'supabase') {
    return await optionalSupabaseRequest('user_passkeys', {
      query: `?owner_user_id=eq.${db.user.id}&select=*&order=created_at.asc`
    }) || [];
  }
  db.passkeys ||= [];
  return db.passkeys.filter(item => item.ownerUserId === db.user.id);
}

async function savePasskey(db, passkey) {
  if (databaseProvider === 'supabase') {
    const [saved] = await supabaseRequest('user_passkeys', { method: 'POST', query: '?select=*', body: passkey });
    return saved;
  }
  db.passkeys ||= [];
  const saved = {
    ...passkey,
    id: passkey.id || crypto.randomUUID(),
    ownerUserId: db.user.id,
    createdAt: new Date().toISOString()
  };
  db.passkeys.push(saved);
  await writeDb(db);
  return saved;
}

async function updatePasskeyCounter(db, credentialId, counter) {
  if (databaseProvider === 'supabase') {
    await supabaseRequest('user_passkeys', {
      method: 'PATCH',
      query: `?credential_id=eq.${encodeURIComponent(credentialId)}`,
      body: { counter, last_used_at: new Date().toISOString() }
    });
    return;
  }
  const passkey = (db.passkeys || []).find(item => (item.credentialId || item.credential_id) === credentialId);
  if (passkey) {
    passkey.counter = counter;
    passkey.lastUsedAt = new Date().toISOString();
    await writeDb(db);
  }
}

async function findPasskey(credentialId) {
  if (databaseProvider === 'supabase') {
    return (await optionalSupabaseRequest('user_passkeys', {
      query: `?credential_id=eq.${encodeURIComponent(credentialId)}&select=*&limit=1`
    }))?.[0] || null;
  }
  const local = await readDb();
  return (local.passkeys || []).find(item => (item.credentialId || item.credential_id) === credentialId) || null;
}

function passkeyField(passkey, camel, snake) {
  return passkey[camel] ?? passkey[snake];
}

async function readIntegrationConnections(userId, db = null) {
  if (databaseProvider === 'supabase') {
    const rows = await optionalSupabaseRequest('integration_connections', {
      query: `?owner_user_id=eq.${userId}&select=*`
    });
    return Object.fromEntries((rows || []).map(row => [row.provider, {
      provider: row.provider,
      accountId: row.account_id,
      accountEmail: row.account_email,
      accessToken: decryptToken(row.access_token),
      refreshToken: decryptToken(row.refresh_token),
      expiresAt: Number(row.expires_at || 0),
      scope: row.scope,
      metadata: row.metadata || {},
      lastTestedAt: row.last_tested_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }]));
  }
  return db?.integrationConnections || {};
}

async function saveIntegrationConnection(db, provider, connection) {
  const normalized = {
    provider,
    accountId: connection.accountId || '',
    accountEmail: connection.accountEmail || '',
    accessToken: connection.accessToken || '',
    refreshToken: connection.refreshToken || '',
    expiresAt: Number(connection.expiresAt || 0),
    scope: connection.scope || '',
    metadata: connection.metadata || {},
    lastTestedAt: connection.lastTestedAt || null,
    updatedAt: new Date().toISOString()
  };
  if (databaseProvider === 'supabase') {
    const existing = await optionalSupabaseRequest('integration_connections', {
      query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(provider)}&select=id&limit=1`
    });
    const row = {
      owner_user_id: db.user.id,
      provider,
      account_id: normalized.accountId,
      account_email: normalized.accountEmail,
      access_token: encryptToken(normalized.accessToken),
      refresh_token: encryptToken(normalized.refreshToken),
      expires_at: normalized.expiresAt,
      scope: normalized.scope,
      metadata: normalized.metadata,
      last_tested_at: normalized.lastTestedAt,
      updated_at: normalized.updatedAt
    };
    if (existing === null) {
      await supabaseRequest('integrations', {
        method: 'PATCH',
        query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(provider)}`,
        body: {
          connected: true,
          metadata: { oauthConnection: row },
          updated_at: normalized.updatedAt
        }
      });
    } else if (existing.length) {
      await supabaseRequest('integration_connections', {
        method: 'PATCH',
        query: `?id=eq.${existing[0].id}`,
        body: row
      });
    } else {
      await supabaseRequest('integration_connections', { method: 'POST', body: row });
    }
    await supabaseRequest('integrations', {
      method: 'PATCH',
      query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(provider)}`,
      body: { connected: true, updated_at: new Date().toISOString() }
    });
  } else {
    db.integrationConnections ||= {};
    db.integrationConnections[provider] = normalized;
    const integration = db.integrations.find(item => item.id === provider);
    if (integration) integration.connected = true;
    await writeDb(db);
  }
  return normalized;
}

async function deleteIntegrationConnection(db, provider) {
  if (databaseProvider === 'supabase') {
    const deleted = await optionalSupabaseRequest('integration_connections', {
      method: 'DELETE',
      query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(provider)}`
    });
    await supabaseRequest('integrations', {
      method: 'PATCH',
      query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(provider)}`,
      body: { connected: false, ...(deleted === null ? { metadata: {} } : {}), updated_at: new Date().toISOString() }
    });
  } else {
    db.integrationConnections ||= {};
    delete db.integrationConnections[provider];
    const integration = db.integrations.find(item => item.id === provider);
    if (integration) integration.connected = false;
    await writeDb(db);
  }
}

function integrationConfiguration(provider) {
  if (integrationOAuthMode === 'mock') return true;
  const configuration = {
    'google-calendar': Boolean(googleClientId && googleClientSecret),
    'google-meet': Boolean(googleClientId && googleClientSecret),
    'orbit-video': Boolean(livekitUrl && livekitApiKey && livekitApiSecret),
    zoom: Boolean(zoomClientId && zoomClientSecret),
    teams: Boolean(microsoftIntegrationClientId && microsoftIntegrationClientSecret),
    linkedin: Boolean(linkedinClientId && linkedinClientSecret),
    stripe: Boolean(stripeSecretKey),
    openai: Boolean(openAiApiKey),
    claude: Boolean(anthropicApiKey),
    'wispr-flow': true
  };
  return configuration[provider] ?? false;
}

function mergedIntegrations(db) {
  const items = new Map((seed.integrations || []).map(integration => [integration.id, { ...integration }]));
  for (const integration of db.integrations || []) {
    items.set(integration.id, { ...(items.get(integration.id) || {}), ...integration });
  }
  return [...items.values()];
}

function decorateIntegrations(db) {
  const connections = db.integrationConnections || {};
  return mergedIntegrations(db).map(integration => {
    const provider = integration.id;
    const connection = connections[provider];
    const connected = provider === 'google-calendar' || provider === 'google-meet'
      ? Boolean(db.user.googleCalendarConnected && (googleOAuthMode === 'mock' || db.googleTokens?.calendar?.accessToken))
      : provider === 'orbit-video'
        ? integrationConfiguration(provider)
      : provider === 'stripe'
        ? Boolean(connection || stripeSecretKey)
        : Boolean(connection);
    return {
      ...integration,
      connected,
      configured: integrationConfiguration(provider),
      accountLabel: connection?.accountEmail || connection?.accountId || (provider === 'stripe' && stripeSecretKey ? 'Platform account' : ''),
      profile: provider === 'linkedin' && connection ? {
        name: String(connection.metadata?.displayName || ''),
        email: String(connection.accountEmail || ''),
        picture: String(connection.metadata?.picture || '')
      } : null,
      lastTestedAt: connection?.lastTestedAt || null,
      connectionMode: provider === 'google-meet' ? 'google-calendar' : provider === 'orbit-video' ? 'platform' : provider === 'stripe' && !stripeConnectClientId ? 'platform' : 'oauth'
    };
  });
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

function schedulingMode(value) {
  return ['individual', 'group', 'collective', 'round-robin'].includes(value) ? value : 'individual';
}

function eventFormat(value, mode = 'individual') {
  if (['one-on-one', 'group', 'collective', 'round-robin'].includes(value)) return value;
  if (mode === 'group' || mode === 'collective' || mode === 'round-robin') return mode;
  return 'one-on-one';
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

function aiPeriodKeys(now = new Date()) {
  return {
    day: now.toISOString().slice(0, 10),
    month: now.toISOString().slice(0, 7)
  };
}

function normalizeAiUsage(db, now = new Date()) {
  db.settings = normalizeSettings(db.settings);
  const { day, month } = aiPeriodKeys(now);
  const ai = db.settings.ai || {};
  const output = {
    plan: ai.plan || defaultSettings.ai.plan,
    dailyLimit: Math.max(1, Number(ai.dailyLimit || defaultSettings.ai.dailyLimit)),
    monthlyLimit: Math.max(1, Number(ai.monthlyLimit || defaultSettings.ai.monthlyLimit)),
    day,
    month,
    usedToday: ai.day === day ? Math.max(0, Number(ai.usedToday || 0)) : 0,
    usedThisMonth: ai.month === month ? Math.max(0, Number(ai.usedThisMonth || 0)) : 0,
    providerUsage: ai.month === month && ai.providerUsage && typeof ai.providerUsage === 'object' ? ai.providerUsage : {}
  };
  db.settings.ai = output;
  return output;
}

function aiUsagePublic(db) {
  const usage = normalizeAiUsage(db);
  return {
    plan: usage.plan,
    dailyLimit: usage.dailyLimit,
    monthlyLimit: usage.monthlyLimit,
    usedToday: usage.usedToday,
    usedThisMonth: usage.usedThisMonth,
    remainingToday: Math.max(0, usage.dailyLimit - usage.usedToday),
    remainingThisMonth: Math.max(0, usage.monthlyLimit - usage.usedThisMonth),
    providerUsage: usage.providerUsage
  };
}

function assertAiUsageAvailable(db) {
  const usage = normalizeAiUsage(db);
  if (usage.usedToday >= usage.dailyLimit) {
    const error = new Error(`Orbit AI daily limit reached for the ${usage.plan} plan. Try again tomorrow or upgrade the AI allowance.`);
    error.statusCode = 429;
    throw error;
  }
  if (usage.usedThisMonth >= usage.monthlyLimit) {
    const error = new Error(`Orbit AI monthly limit reached for the ${usage.plan} plan. Upgrade the AI allowance to continue this month.`);
    error.statusCode = 429;
    throw error;
  }
  return usage;
}

async function recordAiUsage(db, provider) {
  const usage = normalizeAiUsage(db);
  usage.usedToday += 1;
  usage.usedThisMonth += 1;
  usage.providerUsage[provider] = Math.max(0, Number(usage.providerUsage[provider] || 0)) + 1;
  usage.lastUsedAt = new Date().toISOString();
  if (databaseProvider === 'supabase') {
    await writeLegacySettingsMirror(db.user.id, db.settings);
  } else {
    await writeDb(db);
  }
  return aiUsagePublic(db);
}

function normalizeTeam(db) {
  const team = db.team || {};
  const owner = {
    id: db.user.id,
    name: db.user.name,
    email: db.user.email,
    role: 'Owner',
    status: 'active',
    active: true,
    isOwner: true,
    createdAt: db.user.createdAt || new Date().toISOString()
  };
  const members = [owner, ...(team.members || []).filter(member => member.id !== owner.id)];
  return {
    name: team.name || `${db.user.name}'s team`,
    members,
    invitations: team.invitations || [],
    eventRouting: team.eventRouting || {}
  };
}

async function saveTeamState(db) {
  db.team = normalizeTeam(db);
  if (databaseProvider === 'supabase') {
    const existing = await supabaseRequest('integrations', {
      query: `?owner_user_id=eq.${db.user.id}&provider=eq.team&select=id&limit=1`
    });
    const row = {
      owner_user_id: db.user.id,
      provider: 'team',
      name: 'Team workspace',
      category: 'System',
      connected: true,
      description: 'Stores managed hosts, invitations, and event routing.',
      metadata: db.team,
      updated_at: new Date().toISOString()
    };
    if (existing.length) await supabaseRequest('integrations', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: row });
    else await supabaseRequest('integrations', { method: 'POST', body: row });
    const nextDb = await readSupabaseDb({ userId: db.user.id });
    nextDb.access = db.access;
    nextDb.workspaces = db.workspaces;
    return nextDb;
  }
  return writeDb(db);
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
    ai: legacyMetadata.ai || {},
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

function orbitVideoConfigured() {
  return Boolean(livekitUrl && livekitApiKey && livekitApiSecret);
}

function signedJsonToken(payload, secret = sessionSecret) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function verifySignedJsonToken(token, secret = sessionSecret) {
  const [encoded, signature] = String(token || '').split('.');
  if (!encoded || !signature) return null;
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function createLiveKitAccessToken({ room, identity, name, canPublish = true }) {
  if (!orbitVideoConfigured()) throw new Error('Orbit Video is not configured. Add the LiveKit server credentials in Vercel.');
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    iss: livekitApiKey,
    sub: identity,
    name,
    nbf: now - 10,
    exp: now + 60 * 60 * 2,
    video: { roomJoin: true, room, canPublish, canSubscribe: true, canPublishData: true }
  })).toString('base64url');
  const unsigned = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', livekitApiSecret).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

function requestOrigin(req) {
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  const protocol = String(req?.headers?.['x-forwarded-proto'] || (process.env.VERCEL ? 'https' : 'http')).split(',')[0].trim();
  return /^[a-z0-9.-]+(?::\d+)?$/i.test(host) && /^(https?|wss?)$/.test(protocol) ? `${protocol}://${host}` : appUrl;
}

function createOrbitVideoRoom({ roomName, expiresInSeconds = 60 * 60 * 24 * 30, origin = appUrl }) {
  if (!orbitVideoConfigured()) throw new Error('Orbit Video is not configured. Add LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET in Vercel.');
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const inviteToken = signedJsonToken({ room: roomName, exp, purpose: 'orbit-video-room' });
  return {
    provider: 'orbit-video',
    id: roomName,
    url: `${String(origin || appUrl).replace(/\/$/, '')}/room.html?room=${encodeURIComponent(roomName)}&invite=${encodeURIComponent(inviteToken)}`
  };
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

function sessionActorId(req) {
  return unpackCookie(parseCookies(req).orbit_actor) || sessionUserId(req);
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
  const nextCookie = parts.join('; ');
  const current = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', current ? [...(Array.isArray(current) ? current : [current]), nextCookie] : nextCookie);
}

function setSession(res, userId, actorUserId = userId) {
  setCookie(res, 'orbit_session', packCookie(userId));
  setCookie(res, 'orbit_actor', packCookie(actorUserId));
}

function clearSession(res) {
  setCookie(res, 'orbit_session', '', { maxAge: 0 });
  setCookie(res, 'orbit_actor', '', { maxAge: 0 });
  setCookie(res, 'orbit_auth_access', '', { maxAge: 0 });
  setCookie(res, 'orbit_auth_refresh', '', { maxAge: 0 });
}

function setSupabaseAuthSession(res, session = {}) {
  if (session.access_token) {
    setCookie(res, 'orbit_auth_access', encryptToken(session.access_token), { maxAge: Number(session.expires_in || 3600) });
  }
  if (session.refresh_token) {
    setCookie(res, 'orbit_auth_refresh', encryptToken(session.refresh_token), { maxAge: 60 * 60 * 24 * 90 });
  }
}

function supabaseAccessToken(req) {
  try {
    return decryptToken(parseCookies(req).orbit_auth_access);
  } catch {
    return '';
  }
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

function setWebAuthnChallenge(res, payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  setCookie(res, 'orbit_webauthn_challenge', packCookie(encoded), { maxAge: 300 });
}

function webAuthnChallenge(req) {
  const encoded = unpackCookie(parseCookies(req).orbit_webauthn_challenge);
  if (!encoded) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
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

function cleanProfilePicture(value) {
  const picture = String(value || '').trim();
  if (!picture) return '';
  if (!/^data:image\/(png|jpe?g|gif);base64,[a-z0-9+/=\r\n]+$/i.test(picture) && !/^https?:\/\/.+/i.test(picture)) {
    const error = new Error('Profile picture must be a JPG, PNG, GIF, or hosted image URL.');
    error.statusCode = 400;
    throw error;
  }
  if (picture.length > 7_000_000) {
    const error = new Error('Profile picture must be 5MB or smaller.');
    error.statusCode = 400;
    throw error;
  }
  return picture;
}

function cleanLinkedInUrl(value) {
  const url = String(value || '').trim();
  if (!url) return '';
  if (!/^https:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:in|company)\/[a-z0-9_%./-]+\/?(?:\?.*)?$/i.test(url)) {
    const error = new Error('Enter a valid LinkedIn profile or company URL.');
    error.statusCode = 400;
    throw error;
  }
  return url.slice(0, 500);
}

function applyProfilePreferences(db, input) {
  const prefs = db.settings?.preferences || {};
  const nextPreferences = { ...prefs };
  if (input.language && profileLanguages.has(String(input.language))) nextPreferences.language = String(input.language);
  if (input.dateFormat) nextPreferences.dateFormat = String(input.dateFormat);
  if (input.timeFormat) nextPreferences.timeFormat = String(input.timeFormat);
  db.settings = normalizeSettings({
    ...(db.settings || {}),
    preferences: nextPreferences
  });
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
  const picture = input.picture !== undefined ? cleanProfilePicture(input.picture) : db.user.picture;
  const [user] = await supabaseRequest('orbit_users', {
    method: 'PATCH',
    query: `?id=eq.${db.user.id}&select=*`,
    body: {
      name,
      title: String(input.title || '').trim(),
      slug,
      timezone,
      country: String(input.country || '').trim() || null,
      welcome_message: String(input.welcomeMessage || '').trim() || null,
      picture_url: picture || null,
      updated_at: new Date().toISOString()
    }
  });
  db.user = {
    ...db.user,
    name: user.name,
    title: user.title,
    slug: user.slug,
    timezone: user.timezone,
    country: user.country,
    welcomeMessage: user.welcome_message,
    picture: user.picture_url
  };
  db.availability.timezone = timezone;
  applyProfilePreferences(db, input);
  await Promise.all([
    supabaseRequest('availability_rules', {
      method: 'PATCH',
      query: `?owner_user_id=eq.${db.user.id}`,
      body: { timezone, updated_at: new Date().toISOString() }
    }),
    writeWorkspaceSettings(db.user.id, db.settings, db.settings.dateOverrides || []),
    writeLegacySettingsMirror(db.user.id, db.settings)
  ]);
  return db;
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
    : ({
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

  if (databaseProvider === 'supabase') {
    const now = new Date().toISOString();
    const availabilityUpdate = supabaseRequest('availability_rules', {
      method: 'PATCH',
      query: `?owner_user_id=eq.${nextDb.user.id}`,
      body: {
        timezone: nextDb.availability.timezone,
        buffer_before_minutes: nextDb.availability.rules.bufferBefore,
        buffer_after_minutes: nextDb.availability.rules.bufferAfter,
        minimum_notice_hours: nextDb.availability.rules.minimumNoticeHours,
        weekly: nextDb.availability.weekly,
        updated_at: now
      }
    });
    const eventUpdates = nextDb.eventTypes
      .filter(event => isUuid(event.id))
      .map(event => supabaseRequest('event_types', {
        method: 'PATCH',
        query: `?id=eq.${event.id}&owner_user_id=eq.${nextDb.user.id}`,
        body: { active: event.active, updated_at: now }
      }));
    const existing = await supabaseRequest('integrations', { query: `?owner_user_id=eq.${nextDb.user.id}&provider=eq.onboarding&select=id&limit=1` });
    const payload = {
      owner_user_id: nextDb.user.id,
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
      updated_at: now
    };
    const onboardingUpdate = existing.length
      ? supabaseRequest('integrations', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: payload })
      : supabaseRequest('integrations', { method: 'POST', body: payload });
    await Promise.all([availabilityUpdate, onboardingUpdate, ...eventUpdates]);
    return readSupabaseDb({ userId: nextDb.user.id });
  }

  nextDb.user.onboardingCompleted = true;
  return writeDb(nextDb);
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
    supabaseRequest('integrations', { query: `?owner_user_id=eq.${userId}&select=id,provider` })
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
        questions: e.questions || [],
        event_format: e.eventFormat || 'one-on-one',
        capacity: Math.max(1, Number(e.capacity || 1))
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

  const existingProviders = new Set(integrations.map(item => item.provider));
  const missingIntegrations = seed.integrations.filter(item => !existingProviders.has(item.id));
  if (missingIntegrations.length) {
    await supabaseRequest('integrations', {
      method: 'POST',
      query: '?on_conflict=owner_user_id,provider',
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: missingIntegrations.map(i => ({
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
      query: '?on_conflict=owner_user_id,provider',
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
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
  let users = userId
    ? await supabaseRequest('orbit_users', { query: `?id=eq.${userId}&select=*&limit=1` })
    : slug
      ? await supabaseRequest('orbit_users', { query: `?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1` })
      : await supabaseRequest('orbit_users', { query: '?email=neq.daniel%40orbit.local&select=*&order=updated_at.desc&limit=1' });
  if (!users.length && !userId && !slug) {
    users = await supabaseRequest('orbit_users', { query: '?select=*&order=updated_at.desc&limit=1' });
  }
  const userRow = users[0];
  if (!userRow) {
    const error = new Error(userId ? 'Workspace not found.' : slug ? 'Booking page not found.' : 'No Orbit workspace exists yet.');
    error.statusCode = 404;
    throw error;
  }
  const [eventTypes, availabilityRows, integrations, bookings, customers, calendarConnections, connectionRows] = await Promise.all([
    supabaseRequest('event_types', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=created_at.asc` }),
    supabaseRequest('availability_rules', { query: `?owner_user_id=eq.${userRow.id}&select=*&limit=1` }),
    supabaseRequest('integrations', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=created_at.asc` }),
    supabaseRequest('bookings', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=created_at.asc` }),
    supabaseRequest('customers', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=updated_at.desc` }),
    supabaseRequest('google_calendar_connections', { query: `?owner_user_id=eq.${userRow.id}&select=*&limit=1` }),
    optionalSupabaseRequest('integration_connections', { query: `?owner_user_id=eq.${userRow.id}&select=*` }).catch(() => [])
  ]);
  const availability = availabilityRows[0] || {};
  const calendar = calendarConnections[0];
  const onboarding = integrations.find(i => i.provider === 'onboarding');
  const teamRecord = integrations.find(i => i.provider === 'team');
  const settings = await readWorkspaceSettings(userRow.id, integrations.find(i => i.provider === 'settings')?.metadata || {});
  const result = {
    user: {
      id: userRow.id,
      authUserId: userRow.auth_user_id,
      name: userRow.name,
      email: userRow.email,
      title: userRow.title,
      slug: userRow.slug,
      timezone: userRow.timezone,
      country: userRow.country || '',
      welcomeMessage: userRow.welcome_message || '',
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
      questions: e.questions || [],
      eventFormat: e.event_format || 'one-on-one',
      capacity: Math.max(1, Number(e.capacity || 1))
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
    integrations: integrations.filter(i => !['onboarding', 'settings', 'team'].includes(i.provider)).map(i => ({
      id: i.provider,
      name: i.name,
      category: i.category,
      connected: i.connected,
      description: i.description
    })),
    integrationConnections: Object.fromEntries(((connectionRows === null
      ? integrations.map(item => item.metadata?.oauthConnection).filter(Boolean)
      : connectionRows) || []).map(row => [row.provider, {
      provider: row.provider,
      accountId: row.account_id,
      accountEmail: row.account_email,
      accessToken: decryptToken(row.access_token),
      refreshToken: decryptToken(row.refresh_token),
      expiresAt: Number(row.expires_at || 0),
      scope: row.scope,
      metadata: row.metadata || {},
      lastTestedAt: row.last_tested_at
    }])),
    customers: customers.map(customer => ({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      notes: customer.notes,
      linkedinUrl: customer.linkedin_url || '',
      createdAt: customer.created_at,
      updatedAt: customer.updated_at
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
      meetingUrl: b.meeting_url || b.answers?._meeting?.url,
      externalMeetingId: b.external_meeting_id || b.answers?._meeting?.id,
      externalMeetingProvider: b.external_meeting_provider || b.answers?._meeting?.provider,
      assignedMemberId: b.assigned_member_id || b.answers?._assignment?.memberId,
      assignedMemberName: b.assigned_member_name || b.answers?._assignment?.name,
      assignedMemberEmail: b.assigned_member_email || b.answers?._assignment?.email,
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
  result.team = normalizeTeam({ user: result.user, team: teamRecord?.metadata || {} });
  return result;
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
      country: db.user.country || null,
      welcome_message: db.user.welcomeMessage || null,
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
      event_format: e.eventFormat || 'one-on-one',
      capacity: Math.max(1, Number(e.capacity || 1)),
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

  for (const i of db.integrations.filter(item => !['team', 'settings', 'onboarding'].includes(item.id))) {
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
    const customerBody = {
      owner_user_id: db.user.id,
      name: b.inviteeName,
      email: String(b.inviteeEmail || '').trim().toLowerCase(),
      phone: b.answers?.phone || null,
      notes: b.answers?.notes || null,
      ...(b.answers?.linkedinUrl ? { linkedin_url: cleanLinkedInUrl(b.answers.linkedinUrl) } : {}),
      updated_at: new Date().toISOString()
    };
    let customer = (await supabaseRequest('customers', { query: `?owner_user_id=eq.${db.user.id}&email=eq.${encodeURIComponent(customerBody.email)}&select=id,phone,notes&limit=1` }))[0];
    if (!customer) {
      [customer] = await supabaseRequest('customers', {
        method: 'POST',
        query: '?select=*',
        body: customerBody
      });
    } else if (customerBody.phone || customerBody.notes || b.inviteeName) {
      await supabaseRequest('customers', {
        method: 'PATCH',
        query: `?id=eq.${customer.id}`,
        body: {
          name: b.inviteeName,
          phone: customer.phone || customerBody.phone,
          notes: customer.notes || customerBody.notes,
          ...(customerBody.linkedin_url ? { linkedin_url: customerBody.linkedin_url } : {}),
          updated_at: customerBody.updated_at
        }
      });
    }
    if (b.meetingUrl || b.externalMeetingId) {
      b.answers ||= {};
      b.answers._meeting = {
        url: b.meetingUrl || '',
        id: b.externalMeetingId || '',
        provider: b.externalMeetingProvider || ''
      };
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
    if (bookingMeetingColumnsAvailable === undefined) {
      bookingMeetingColumnsAvailable = (await optionalSupabaseRequest('bookings', {
        query: '?select=meeting_url,external_meeting_id,external_meeting_provider&limit=1'
      })) !== null;
    }
    if (bookingMeetingColumnsAvailable) {
      row.meeting_url = b.meetingUrl;
      row.external_meeting_id = b.externalMeetingId;
      row.external_meeting_provider = b.externalMeetingProvider;
    }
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
  const nextDb = await readSupabaseDb({ userId: db.user.id });
  nextDb.access = db.access;
  nextDb.workspaces = db.workspaces;
  return nextDb;
}

function send(res, status, body, type = 'application/json', cacheControl = 'no-store') {
  if (res.orbitStartedAt && !res.headersSent) {
    res.setHeader('Server-Timing', `app;dur=${(performance.now() - res.orbitStartedAt).toFixed(1)}`);
  }
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': cacheControl });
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

  const stripeConnection = db.integrationConnections?.stripe;
  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeSecretKey}`,
      ...(stripeConnection?.accountId ? { 'Stripe-Account': stripeConnection.accountId } : {}),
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
  const meetingLink = booking.meetingUrl || booking.googleMeetLink || booking.googleCalendarHtmlLink || '';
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
        ${emailActionLink(booking.meetingUrl || booking.googleMeetLink ? `Join ${booking.meetingMethod}` : 'Open calendar event', meetingLink)}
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
        ${emailActionLink(booking.meetingUrl || booking.googleMeetLink ? `Join ${booking.meetingMethod}` : 'Open calendar event', meetingLink)}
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
        ${action === 'reschedule' ? emailActionLink(booking.meetingUrl || booking.googleMeetLink ? `Join ${booking.meetingMethod}` : 'Open calendar event', booking.meetingUrl || booking.googleMeetLink || booking.googleCalendarHtmlLink) : ''}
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

async function sendBookingReminder(db, booking, ev) {
  const when = formatBookingDateTime(booking, db);
  const meetingLink = booking.meetingUrl || booking.googleMeetLink || booking.googleCalendarHtmlLink || '';
  const result = await sendEmail({
    to: booking.inviteeEmail,
    subject: `Reminder: ${ev.name} with ${db.user.name}`,
    html: emailLayout('Your meeting is coming up', `
      <p>Hi ${escapeEmailHtml(booking.inviteeName)},</p>
      <p>This is a reminder about your upcoming meeting with ${escapeEmailHtml(db.user.name)}.</p>
      ${emailSummary([
        ['Event', escapeEmailHtml(ev.name)],
        ['Time', escapeEmailHtml(when)],
        ['Meeting method', escapeEmailHtml(booking.meetingMethod)]
      ])}
      ${emailActionLink(booking.meetingUrl || booking.googleMeetLink ? `Join ${booking.meetingMethod}` : 'Open calendar event', meetingLink)}
      <p style="margin-top:18px;color:#a7afb7">Need to make a change? <a href="${escapeEmailHtml(publicBookingManageLink(db, booking))}" style="color:#c5f53c">Manage this booking</a>.</p>
    `)
  });
  booking.answers ||= {};
  booking.answers._email ||= {};
  booking.answers._email.reminder = {
    guest: emailDeliveryState(result),
    guestError: result?.error || '',
    at: new Date().toISOString()
  };
  return result;
}

async function runBookingReminders() {
  const ownerIds = databaseProvider === 'supabase'
    ? (await supabaseRequest('orbit_users', { query: '?select=id' })).map(user => user.id)
    : [(await readDb()).user.id];
  const summary = { workspaces: ownerIds.length, checked: 0, sent: 0, failed: 0, skipped: 0 };
  for (const ownerId of ownerIds) {
    const db = await readDb({ userId: ownerId });
    db.settings = normalizeSettings(db.settings);
    if (!db.settings.preferences.emailReminders) continue;
    let changed = false;
    for (const booking of db.bookings) {
      summary.checked += 1;
      if (booking.status !== 'upcoming' || booking.answers?._email?.reminder?.at) continue;
      const eventType = db.eventTypes.find(event => event.id === booking.eventTypeId);
      if (!eventType) continue;
      const meetingAt = zonedDateTimeToUtc(
        booking.date,
        booking.time,
        db.availability.timezone || db.user.timezone || 'Europe/Lisbon'
      );
      const hoursUntil = (meetingAt.getTime() - Date.now()) / 3_600_000;
      if (hoursUntil <= 0 || hoursUntil > Number(db.settings.preferences.reminderHoursBefore || 24)) continue;
      const result = await sendBookingReminder(db, booking, eventType);
      changed = true;
      if (result?.error) summary.failed += 1;
      else if (result?.skipped) summary.skipped += 1;
      else summary.sent += 1;
    }
    if (changed) await writeDb(db);
  }
  return summary;
}

function secretIsStrong(value) {
  return typeof value === 'string' && value.length >= 32 && !/replace|example|changeme|local-dev/i.test(value);
}

function emailAddressFromSender(sender = '') {
  return String(sender).match(/<([^>]+)>/)?.[1] || String(sender).trim();
}

async function resendSenderReadiness() {
  const senderAddress = emailAddressFromSender(emailFrom);
  const senderDomain = senderAddress.split('@')[1]?.toLowerCase() || '';
  if (!resendApiKey) return { ready: false, detail: 'Add RESEND_API_KEY in Vercel.' };
  if (!senderDomain || senderDomain === 'resend.dev') return { ready: false, detail: 'Use EMAIL_FROM on a domain you own.' };
  if (resendVerifiedDomain && resendVerifiedDomain !== senderDomain) {
    return { ready: false, detail: `EMAIL_FROM must use the verified ${resendVerifiedDomain} domain.` };
  }
  try {
    const response = await fetch('https://api.resend.com/domains', {
      headers: { Authorization: `Bearer ${resendApiKey}` },
      signal: AbortSignal.timeout(5000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { ready: false, detail: `Resend rejected the API key (${response.status}).` };
    const domain = (result.data || []).find(item => String(item.name).toLowerCase() === senderDomain);
    if (!domain) return { ready: false, detail: `Verify ${senderDomain} in Resend.` };
    const sendingEnabled = !domain.capabilities || domain.capabilities.sending === 'enabled';
    return {
      ready: domain.status === 'verified' && sendingEnabled,
      detail: domain.status === 'verified' && sendingEnabled
        ? `${senderDomain} is verified for sending.`
        : `${senderDomain} is ${domain.status || 'not verified'} in Resend.`
    };
  } catch (error) {
    return { ready: false, detail: `Could not verify the Resend domain: ${error.message}` };
  }
}

async function stripeAccountReadiness() {
  if (!stripeSecretKey) return { ready: false, detail: 'Add STRIPE_SECRET_KEY in Vercel.' };
  if (!/^sk_(test|live)_/.test(stripeSecretKey)) return { ready: false, detail: 'STRIPE_SECRET_KEY has an invalid format.' };
  try {
    const response = await fetch('https://api.stripe.com/v1/account', {
      headers: { Authorization: `Bearer ${stripeSecretKey}` },
      signal: AbortSignal.timeout(5000)
    });
    const account = await response.json().catch(() => ({}));
    if (!response.ok) return { ready: false, detail: account.error?.message || `Stripe rejected the API key (${response.status}).` };
    const liveMode = stripeSecretKey.startsWith('sk_live_');
    const accountReady = !liveMode || account.charges_enabled !== false;
    return {
      ready: accountReady,
      detail: `${liveMode ? 'Live' : 'Test'} account ${account.id || ''} is reachable${account.charges_enabled === false ? '; charges are not enabled yet' : ''}.`
    };
  } catch (error) {
    return { ready: false, detail: `Could not reach Stripe: ${error.message}` };
  }
}

const productionTableRequirements = {
  orbit_users: 'id,auth_user_id,email,slug,country,welcome_message',
  customers: 'id,owner_user_id,email,linkedin_url',
  event_types: 'id,owner_user_id,event_format,capacity',
  availability_rules: 'id,owner_user_id,weekly',
  integrations: 'id,owner_user_id,provider,metadata',
  integration_connections: 'id,owner_user_id,provider,access_token,refresh_token',
  google_calendar_connections: 'id,owner_user_id,access_token,refresh_token',
  bookings: 'id,owner_user_id,meeting_url,external_meeting_id,external_meeting_provider,assigned_member_id',
  payments: 'id,owner_user_id,booking_id,provider_payment_id',
  workspace_settings: 'id,owner_user_id,preferences,branding,billing',
  availability_overrides: 'id,owner_user_id,override_date,ranges',
  audit_logs: 'id,owner_user_id,actor_user_id,action',
  stripe_checkout_sessions: 'id,booking_id,stripe_session_id,payment_status',
  stripe_webhook_events: 'id,stripe_event_id,processed',
  workspace_members: 'id,workspace_owner_id,member_user_id,role,status',
  workspace_invitations: 'id,workspace_owner_id,email,token_hash,expires_at',
  user_passkeys: 'id,owner_user_id,credential_id,public_key'
};

async function productionReadiness() {
  const tableChecks = databaseProvider === 'supabase'
    ? await Promise.all(Object.entries(productionTableRequirements).map(async ([table, columns]) => {
      const result = await optionalSupabaseRequest(table, { query: `?select=${columns}&limit=1` }).catch(() => null);
      return [table, result !== null];
    }))
    : [['json_database', !productionRuntime]];
  const [sender, stripeAccount] = await Promise.all([
    resendSenderReadiness(),
    stripeAccountReadiness()
  ]);
  const encryptionReady = secretIsStrong(process.env.ORBIT_SESSION_SECRET || '') &&
    secretIsStrong(process.env.TOKEN_ENCRYPTION_KEY || '') &&
    process.env.ORBIT_SESSION_SECRET !== process.env.TOKEN_ENCRYPTION_KEY;
  const databaseReady = databaseProvider === 'supabase' && Boolean(supabaseUrl && supabaseServiceRoleKey);
  const checks = {
    database: databaseReady,
    databaseTables: databaseReady && tableChecks.every(([, ready]) => ready),
    email: sender.ready,
    supportInbox: Boolean(emailAddressFromSender(supportEmail) && /@/.test(emailAddressFromSender(supportEmail)) && !supportEmail.includes('your-domain')),
    stripe: stripeAccount.ready,
    stripeWebhook: /^whsec_/.test(stripeWebhookSecret),
    googleOAuth: Boolean(googleClientId && googleClientSecret && /^https:\/\//.test(googleAuthRedirectUri)),
    googleSignup: Boolean(databaseReady && googleClientId && googleClientSecret && /^https:\/\//.test(appUrl)),
    encryption: encryptionReady,
    reminders: Boolean(cronSecret && sender.ready && reminderCronSchedule === '0 8 * * *'),
    productionUrl: /^https:\/\//.test(appUrl)
  };
  const details = {
    database: databaseReady ? 'Supabase is the active production provider.' : 'Set DATABASE_PROVIDER=supabase and add the Supabase server credentials.',
    databaseTables: checks.databaseTables ? `${tableChecks.length} required tables and columns are available.` : 'Run supabase/launch-readiness-migration.sql.',
    email: sender.detail,
    supportInbox: checks.supportInbox ? `Support mail routes to ${emailAddressFromSender(supportEmail)}.` : 'Set SUPPORT_EMAIL to a monitored inbox.',
    stripe: stripeAccount.detail,
    stripeWebhook: checks.stripeWebhook ? 'Stripe webhook signing secret is configured.' : 'Add the whsec_ signing secret from the Stripe event destination.',
    googleOAuth: checks.googleOAuth ? 'Google OAuth uses a production HTTPS callback.' : 'Configure the Google client secret and production callback URL.',
    googleSignup: checks.googleSignup ? 'New Google sign-ups receive an isolated, fully seeded workspace.' : 'Complete Supabase, Google OAuth, and PUBLIC_APP_URL setup.',
    encryption: encryptionReady ? 'Separate strong secrets protect sessions and provider tokens.' : 'Add different 32+ character ORBIT_SESSION_SECRET and TOKEN_ENCRYPTION_KEY values.',
    reminders: checks.reminders ? 'Daily reminders are protected by CRON_SECRET and ready for Vercel Hobby.' : 'Configure CRON_SECRET and the verified Resend sender.',
    productionUrl: checks.productionUrl ? appUrl : 'Set PUBLIC_APP_URL to the final HTTPS domain.'
  };
  return {
    ready: Object.values(checks).every(Boolean),
    checks,
    details,
    tables: Object.fromEntries(tableChecks),
    schedule: reminderCronSchedule,
    generatedAt: new Date().toISOString()
  };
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

function localCalendarPart(value, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value));
  const part = type => parts.find(item => item.type === type)?.value;
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}

async function googleFreeBusyContext(db, temporal) {
  if (!db.user.googleCalendarConnected || !temporal?.range) return { status: 'not-connected', busyBlocks: [] };
  try {
    const accessToken = await refreshGoogleAccessToken(db, 'calendar');
    if (!accessToken) return { status: 'unavailable', busyBlocks: [] };
    const endExclusive = new Date(`${temporal.range.end}T00:00:00Z`);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const response = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ timeMin: `${temporal.range.start}T00:00:00Z`, timeMax: endExclusive.toISOString(), timeZone: temporal.timezone, items: [{ id: 'primary' }] }),
      signal: AbortSignal.timeout(5000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.message || `Google free/busy failed (${response.status}).`);
    const busyBlocks = (data.calendars?.primary?.busy || []).map(block => {
      const start = localCalendarPart(block.start, temporal.timezone);
      return { date: start.date, start: start.time, durationMinutes: Math.max(1, Math.round((new Date(block.end) - new Date(block.start)) / 60000)), source: 'google-calendar-live' };
    });
    return { status: 'live', busyBlocks };
  } catch (error) {
    console.error('Google free/busy context unavailable:', error.message);
    return { status: 'fallback', busyBlocks: [], error: 'Live calendar availability is temporarily unavailable.' };
  }
}

function clockMinutes(value) {
  const [hour, minute] = String(value || '00:00').split(':').map(Number);
  return hour * 60 + minute;
}

function clockValue(value) {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

async function orbitTodayContext(db) {
  const timezone = db.availability?.timezone || db.user.timezone || 'UTC';
  const nowPart = localCalendarPart(new Date(), timezone);
  const today = nowPart.date;
  const nowMinute = clockMinutes(nowPart.time);
  const durationByType = new Map((db.eventTypes || []).map(item => [item.id, Number(item.duration || 30)]));
  const nameByType = new Map((db.eventTypes || []).map(item => [item.id, item.name]));
  let events = (db.bookings || [])
    .filter(item => item.status !== 'canceled' && item.date === today)
    .map(item => ({
      title: nameByType.get(item.eventTypeId) || 'Orbit commitment',
      start: item.time,
      end: addMinutesToTime(item.time, durationByType.get(item.eventTypeId) || 30),
      source: 'orbit'
    }));
  let liveStatus = db.user.googleCalendarConnected ? 'fallback' : 'not-connected';

  if (db.user.googleCalendarConnected && googleOAuthMode !== 'mock') {
    try {
      const nextDay = new Date(`${today}T00:00:00Z`);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      const query = new URLSearchParams({
        singleEvents: 'true', orderBy: 'startTime', maxResults: '25',
        timeMin: `${today}T00:00:00Z`, timeMax: nextDay.toISOString(), timeZone: timezone
      });
      const data = await googleCalendarRequest(db, `/calendars/primary/events?${query}`);
      events = (data.items || []).filter(item => item.status !== 'cancelled' && item.start?.dateTime).map(item => {
        const start = localCalendarPart(item.start.dateTime, timezone);
        const end = localCalendarPart(item.end.dateTime, timezone);
        return { title: item.summary || 'Busy', start: start.time, end: end.time, source: 'google-calendar' };
      }).filter(item => item.start && item.end);
      liveStatus = 'live';
    } catch (error) {
      console.error('Google today context unavailable:', error.message);
    }
  } else if (db.user.googleCalendarConnected && googleOAuthMode === 'mock') {
    liveStatus = 'live';
  }

  const busy = events.map(event => ({ start: clockMinutes(event.start), end: clockMinutes(event.end) })).sort((a, b) => a.start - b.start);
  const override = (db.availability?.overrides || []).find(item => item.date === today);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const rule = override || (db.availability?.weekly || []).find(item => Number(item.day) === weekday);
  const ranges = rule?.enabled === false ? [] : (rule?.ranges || []);
  const freeWindows = [];
  for (const range of ranges) {
    let cursor = Math.max(clockMinutes(range[0]), nowMinute);
    const rangeEnd = clockMinutes(range[1]);
    for (const block of busy) {
      if (block.end <= cursor || block.start >= rangeEnd) continue;
      if (block.start - cursor >= 30) freeWindows.push({ start: clockValue(cursor), end: clockValue(Math.min(block.start, rangeEnd)), durationMinutes: Math.min(block.start, rangeEnd) - cursor });
      cursor = Math.max(cursor, block.end);
    }
    if (rangeEnd - cursor >= 30) freeWindows.push({ start: clockValue(cursor), end: clockValue(rangeEnd), durationMinutes: rangeEnd - cursor });
  }
  const nextEvent = events.filter(event => clockMinutes(event.end) > nowMinute).sort((a, b) => clockMinutes(a.start) - clockMinutes(b.start))[0] || null;
  return {
    date: today,
    timezone,
    calendar: { connected: Boolean(db.user.googleCalendarConnected), status: liveStatus },
    nextEvent,
    freeWindow: freeWindows[0] || null,
    focusMinutes: freeWindows.reduce((total, window) => total + window.durationMinutes, 0),
    generatedAt: new Date().toISOString()
  };
}

function memoryWindow(item) {
  const context = item.coordination_context || item.coordinationContext || {};
  const outcome = item.execution_result || item.executionResult || {};
  const window = outcome.window || context.window;
  if (window?.date && window?.start) return window;
  const match = String(item.selected_option || item.selectedOption || '').match(/(\d{4}-\d{2}-\d{2}) at (\d{2}:\d{2})/);
  return match ? { date: match[1], start: match[2], end: null } : null;
}

function coordinationMemoryInsights(items, domain) {
  const successful = items.filter(item => (item.execution_status || item.executionStatus) === 'executed');
  const relevant = successful.filter(item => {
    const goal = String(item.goal || '').toLowerCase();
    if (domain === 'focus') return goal.includes('focus') || goal.includes('deep work');
    return item.category === domain || goal.includes(domain);
  });
  if (!relevant.length) return [];
  const windows = relevant.map(memoryWindow).filter(Boolean);
  const insights = [];
  if (['focus', 'work'].includes(domain) && windows.length >= 2) {
    const morning = windows.filter(window => clockMinutes(window.start) < 12 * 60).length;
    if (morning / windows.length >= 0.6) insights.push(domain === 'focus' ? 'You usually schedule focus work in the morning.' : 'You usually protect important work in the morning.');
    const durations = windows.map(window => window.end ? clockMinutes(window.end) - clockMinutes(window.start) : 0).filter(value => value > 0);
    if (durations.length >= 2) {
      const typical = Math.round(durations.reduce((total, value) => total + value, 0) / durations.length / 15) * 15;
      insights.push(`You typically protect ${typical >= 60 && typical % 60 === 0 ? `${typical / 60}-hour` : `${typical}-minute`} blocks.`);
    }
  }
  const last = windows[0];
  if (last) {
    const weekday = new Date(`${last.date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    insights.push(`${domain === 'focus' ? 'Last focus session' : 'Last similar coordination'}: ${weekday}.`);
  }
  return insights.slice(0, 3);
}

function coordinationEventTitle(category, goal) {
  if (category === 'focus') return 'Focus time';
  if (category === 'health') return 'Appointment';
  if (category === 'social') return goal || 'Social plan';
  if (category === 'scheduling') return goal || 'Meeting';
  return goal || 'Coordinated plan';
}

function coordinationAttendees(intent) {
  return [...new Set(String(intent || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [])].slice(0, 20);
}

async function executeCoordinationCalendarAction(db, execution) {
  if (googleOAuthMode === 'mock') {
    return {
      provider: 'google-calendar',
      eventId: `mock_${crypto.randomUUID()}`,
      htmlLink: '',
      notificationsSent: execution.attendees.length > 0
    };
  }
  const event = {
    summary: execution.title,
    description: 'Coordinated by Orbit after explicit user confirmation.',
    start: { dateTime: `${execution.window.date}T${execution.window.start}:00`, timeZone: execution.timezone },
    end: { dateTime: `${execution.window.date}T${execution.window.end}:00`, timeZone: execution.timezone },
    visibility: 'private',
    transparency: 'opaque',
    reminders: { useDefault: true },
    extendedProperties: { private: { orbitCoordinationId: execution.coordinationId } }
  };
  if (execution.attendees.length) event.attendees = execution.attendees.map(email => ({ email }));
  const sendUpdates = execution.attendees.length ? 'all' : 'none';
  const created = await googleCalendarRequest(db, `/calendars/primary/events?sendUpdates=${sendUpdates}`, {
    method: 'POST',
    body: JSON.stringify(event),
    signal: AbortSignal.timeout(8000)
  });
  return {
    provider: 'google-calendar',
    eventId: created.id,
    htmlLink: created.htmlLink || '',
    notificationsSent: execution.attendees.length > 0
  };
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
  if (!res.ok) {
    const detail = data.error?.errors?.map(error => [error.reason, error.message, error.location].filter(Boolean).join(': ')).filter(Boolean).join('; ');
    const status = [data.error?.status, data.error?.code || res.status].filter(Boolean).join(' ');
    throw new Error(detail || [data.error?.message || data.error_description || 'Google Calendar request failed.', status && `(${status})`].filter(Boolean).join(' '));
  }
  return data;
}

function dateTimePartsInZone(value, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(value).map(part => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

async function refreshIntegrationAccessToken(db, provider) {
  const connection = db.integrationConnections?.[provider];
  if (!connection?.accessToken) throw new Error(`${provider} is not connected.`);
  if (!connection.expiresAt || connection.expiresAt > Date.now() + 60_000) return connection.accessToken;
  if (!connection.refreshToken) return connection.accessToken;

  let endpoint;
  let credentials;
  let params;
  if (provider === 'zoom') {
    endpoint = 'https://zoom.us/oauth/token';
    credentials = Buffer.from(`${zoomClientId}:${zoomClientSecret}`).toString('base64');
    params = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: connection.refreshToken });
  } else if (provider === 'teams') {
    endpoint = `https://login.microsoftonline.com/${microsoftIntegrationTenant}/oauth2/v2.0/token`;
    params = new URLSearchParams({
      client_id: microsoftIntegrationClientId,
      client_secret: microsoftIntegrationClientSecret,
      grant_type: 'refresh_token',
      refresh_token: connection.refreshToken,
      scope: 'offline_access User.Read OnlineMeetings.ReadWrite'
    });
  } else {
    return connection.accessToken;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(credentials ? { Authorization: `Basic ${credentials}` } : {})
    },
    body: params
  });
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(tokens.error_description || tokens.reason || tokens.error || `${provider} token refresh failed.`);
  connection.accessToken = tokens.access_token;
  connection.refreshToken = tokens.refresh_token || connection.refreshToken;
  connection.expiresAt = Date.now() + Number(tokens.expires_in || 3600) * 1000;
  connection.scope = tokens.scope || connection.scope;
  await saveIntegrationConnection(db, provider, connection);
  return connection.accessToken;
}

function zonedDateTimeToUtc(date, time, timeZone) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  let timestamp = Date.UTC(year, month - 1, day, hour, minute);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(timestamp)).map(part => [part.type, part.value]));
    const rendered = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
    timestamp += Date.UTC(year, month - 1, day, hour, minute) - rendered;
  }
  return new Date(timestamp);
}

async function createZoomMeeting(db, booking, ev) {
  const accessToken = await refreshIntegrationAccessToken(db, 'zoom');
  const timeZone = db.availability.timezone || db.user.timezone || 'Europe/Lisbon';
  const response = await fetch('https://api.zoom.us/v2/users/me/meetings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: `${ev.name} with ${booking.inviteeName}`,
      type: 2,
      start_time: `${booking.date}T${booking.time}:00`,
      duration: ev.duration,
      timezone: timeZone,
      agenda: ev.description || '',
      settings: {
        join_before_host: false,
        waiting_room: true,
        meeting_authentication: false
      }
    })
  });
  const meeting = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = meeting.message || 'Zoom meeting creation failed.';
    if (/does not contain scopes|invalid scope/i.test(message)) throw new Error('Zoom authorization is missing meeting:write:meeting. Disconnect Zoom in Orbit, confirm that scope in the Zoom app, then connect again.');
    throw new Error(message);
  }
  return { provider: 'zoom', id: String(meeting.id), url: meeting.join_url, hostUrl: meeting.start_url };
}

async function createTeamsMeeting(db, booking, ev) {
  const accessToken = await refreshIntegrationAccessToken(db, 'teams');
  const timeZone = db.availability.timezone || db.user.timezone || 'Europe/Lisbon';
  const start = zonedDateTimeToUtc(booking.date, booking.time, timeZone);
  const end = new Date(start.getTime() + Number(ev.duration || 30) * 60_000);
  const response = await fetch('https://graph.microsoft.com/v1.0/me/onlineMeetings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      startDateTime: start.toISOString(),
      endDateTime: end.toISOString(),
      subject: `${ev.name} with ${booking.inviteeName}`
    })
  });
  const meeting = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(meeting.error?.message || 'Microsoft Teams meeting creation failed.');
  return { provider: 'teams', id: meeting.id, url: meeting.joinWebUrl };
}

async function createIntegrationTestRoom(db, provider, origin = appUrl) {
  const id = crypto.randomUUID();
  const start = new Date(Date.now() + 5 * 60_000);
  const end = new Date(start.getTime() + 30 * 60_000);
  if (provider === 'orbit-video') {
    return {
      ...createOrbitVideoRoom({ roomName: `orbit-test-${db.user.id}-${id}`, origin }),
      startDateTime: start.toISOString(),
      endDateTime: end.toISOString()
    };
  }
  if (integrationOAuthMode === 'mock') {
    if (['teams', 'zoom'].includes(provider) && !db.integrationConnections?.[provider]) throw new Error(`${provider === 'zoom' ? 'Zoom' : 'Microsoft Teams'} is not connected.`);
    if (provider === 'google-meet' && !db.user.googleCalendarConnected) throw new Error('Google Calendar is not connected.');
    return {
      provider,
      id: `mock-${id}`,
      url: `https://example.test/${provider}/test/${id}`,
      eventUrl: '',
      startDateTime: start.toISOString(),
      endDateTime: end.toISOString()
    };
  }
  if (provider === 'zoom') {
    const accessToken = await refreshIntegrationAccessToken(db, 'zoom');
    const response = await fetch('https://api.zoom.us/v2/users/me/meetings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: 'Orbit Zoom test room',
        type: 2,
        start_time: start.toISOString(),
        duration: 30,
        timezone: 'UTC',
        agenda: 'Temporary room created from the Orbit Calls integration test.',
        settings: { join_before_host: false, waiting_room: true, meeting_authentication: false }
      })
    });
    const meeting = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = meeting.message || 'Zoom test room creation failed.';
      if (/does not contain scopes|invalid scope/i.test(message)) throw new Error('Zoom authorization is missing meeting:write:meeting. Disconnect Zoom in Orbit, confirm that scope in the Zoom app, then connect again.');
      throw new Error(message);
    }
    return { provider, id: String(meeting.id), url: meeting.start_url || meeting.join_url, attendeeUrl: meeting.join_url || '', eventUrl: '', startDateTime: start.toISOString(), endDateTime: end.toISOString() };
  }
  if (provider === 'teams') {
    const accessToken = await refreshIntegrationAccessToken(db, 'teams');
    const response = await fetch('https://graph.microsoft.com/v1.0/me/onlineMeetings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startDateTime: start.toISOString(),
        endDateTime: end.toISOString(),
        subject: 'Orbit Microsoft Teams test room'
      })
    });
    const meeting = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(meeting.error?.message || 'Microsoft Teams test room creation failed.');
    return { provider, id: meeting.id, url: meeting.joinWebUrl, eventUrl: '', startDateTime: start.toISOString(), endDateTime: end.toISOString() };
  }
  if (provider === 'google-meet') {
    if (!db.user.googleCalendarConnected || !db.googleTokens?.calendar?.accessToken) throw new Error('Google Calendar is not connected.');
    const timeZone = db.availability.timezone || db.user.timezone || 'Europe/Lisbon';
    const localStart = dateTimePartsInZone(start, timeZone);
    const testBooking = {
      id,
      date: localStart.date,
      time: localStart.time,
      inviteeName: db.user.name || 'Orbit host',
      inviteeEmail: db.user.email,
      meetingMethod: 'Google Meet',
      answers: {}
    };
    const testEventType = {
      name: 'Orbit Google Meet test room',
      description: 'Temporary room created from the Orbit Calls integration test.',
      duration: 30
    };
    let event = await createGoogleCalendarEvent(db, testBooking, testEventType, { includeAttendee: false, sendUpdates: 'none' });
    if (!event?.id) throw new Error('Google Calendar did not return the test event. Reconnect Calendar and try again.');
    let url = event.hangoutLink || event.conferenceData?.entryPoints?.find(point => point.entryPointType === 'video')?.uri;
    for (let attempt = 0; !url && event.id && attempt < 4; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 250));
      event = await googleCalendarRequest(db, `/calendars/primary/events/${encodeURIComponent(event.id)}?conferenceDataVersion=1`);
      url = event.hangoutLink || event.conferenceData?.entryPoints?.find(point => point.entryPointType === 'video')?.uri;
      if (event.conferenceData?.createRequest?.status?.statusCode === 'failure') break;
    }
    if (!url) throw new Error('Google created the calendar event but could not generate its Meet room. Confirm that Google Meet is enabled for this account, then reconnect Calendar and retry.');
    return { provider, id: event.id, url, eventUrl: event.htmlLink || '', startDateTime: start.toISOString(), endDateTime: end.toISOString() };
  }
  throw new Error('Test rooms are only available for Orbit Video, Google Meet, Microsoft Teams, and Zoom.');
}

async function createExternalMeeting(db, booking, ev) {
  if (booking.meetingMethod === 'Orbit Video') {
    return createOrbitVideoRoom({ roomName: `orbit-${db.user.id}-${booking.id}` });
  }
  if (integrationOAuthMode === 'mock' && ['Zoom', 'Microsoft Teams'].includes(booking.meetingMethod)) {
    const provider = booking.meetingMethod === 'Zoom' ? 'zoom' : 'teams';
    if (!db.integrationConnections?.[provider]) throw new Error(`${booking.meetingMethod} is not connected.`);
    return {
      provider,
      id: `mock-${crypto.randomUUID()}`,
      url: `https://example.test/${provider}/${booking.id}`,
      hostUrl: `https://example.test/${provider}/host/${booking.id}`
    };
  }
  if (booking.meetingMethod === 'Zoom') return createZoomMeeting(db, booking, ev);
  if (booking.meetingMethod === 'Microsoft Teams') return createTeamsMeeting(db, booking, ev);
  return null;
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

async function createGoogleCalendarEvent(db, booking, ev, options = {}) {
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
    reminders: { useDefault: true }
  };
  if (options.includeAttendee !== false && booking.inviteeEmail) {
    event.attendees = [{ email: booking.inviteeEmail, displayName: booking.inviteeName }];
  }
  if (booking.meetingMethod === 'Google Meet') {
    event.conferenceData = {
      createRequest: {
        requestId: booking.id,
        conferenceSolutionKey: { type: 'hangoutsMeet' }
      }
    };
  } else if (booking.meetingUrl) {
    event.location = booking.meetingUrl;
    event.description += `\n\nJoin ${booking.meetingMethod}: ${booking.meetingUrl}`;
  } else {
    event.location = booking.meetingMethod;
  }
  const sendUpdates = options.sendUpdates || 'all';
  return googleCalendarRequest(db, `/calendars/primary/events?conferenceDataVersion=1&sendUpdates=${encodeURIComponent(sendUpdates)}`, {
    method: 'POST',
    body: JSON.stringify(event)
  });
}

async function availableSlots(db, eventTypeId, date) {
  const ev = db.eventTypes.find(e => e.id === eventTypeId && e.active);
  if (!ev) return [];
  db.team = normalizeTeam(db);
  const routing = db.team.eventRouting?.[ev.id] || { mode: 'individual', memberIds: [db.user.id] };
  const eligibleMembers = routing.mode === 'round-robin'
    ? db.team.members.filter(member => member.active && member.status === 'active' && routing.memberIds?.includes(member.id))
    : db.team.members.filter(member => member.id === db.user.id);
  if (!eligibleMembers.length) return [];
  db.settings = normalizeSettings(db.settings);
  const maxBookingsPerDay = Number(db.settings.preferences.maxBookingsPerDay || 0);
  if (maxBookingsPerDay && db.bookings.filter(b => b.date === date && b.status === 'upcoming').length >= maxBookingsPerDay) return [];
  const day = new Date(`${date}T00:00:00`).getDay();
  const override = (db.availability.overrides || db.settings.dateOverrides || []).find(o => o.date === date);
  const weekly = override
    ? { day, enabled: override.enabled !== false, ranges: override.ranges || [] }
    : db.availability.weekly.find(w => w.day === day);
  if (!weekly?.enabled) return [];
  const localBookings = db.bookings.filter(b => b.date === date && b.status === 'upcoming');
  const googleOccupied = await googleBusyIntervals(db, date);
  const slots = [];
  for (const [start, end] of weekly.ranges) {
    for (let t = minutes(start); t + ev.duration <= minutes(end); t += 30) {
      const slotEnd = t + ev.duration;
      const hasAvailableMember = eligibleMembers.some(member => {
        const occupied = localBookings
          .filter(booking => (booking.assignedMemberId || db.user.id) === member.id)
          .map(booking => {
            const other = db.eventTypes.find(eventType => eventType.id === booking.eventTypeId);
            return [
              minutes(booking.time) - db.availability.rules.bufferBefore,
              minutes(booking.time) + (other?.duration || 30) + db.availability.rules.bufferAfter
            ];
          });
        if (member.id === db.user.id) occupied.push(...googleOccupied);
        return !occupied.some(([a, b]) => t < b && slotEnd > a);
      });
      if (hasAvailableMember) slots.push(hhmm(t));
    }
  }
  return slots;
}

function assignTeamMember(db, ev, date, time) {
  db.team = normalizeTeam(db);
  const routing = db.team.eventRouting?.[ev.id];
  if (routing?.mode !== 'round-robin') return db.team.members.find(member => member.id === db.user.id);
  const start = minutes(time);
  const eligible = db.team.members.filter(member =>
    member.active &&
    member.status === 'active' &&
    routing.memberIds?.includes(member.id) &&
    !db.bookings.some(booking => {
      if (booking.status !== 'upcoming' || booking.date !== date || (booking.assignedMemberId || db.user.id) !== member.id) return false;
      const other = db.eventTypes.find(eventType => eventType.id === booking.eventTypeId);
      const occupiedStart = minutes(booking.time) - db.availability.rules.bufferBefore;
      const occupiedEnd = minutes(booking.time) + (other?.duration || 30) + db.availability.rules.bufferAfter;
      return start < occupiedEnd && start + ev.duration > occupiedStart;
    })
  );
  return eligible
    .map((member, index) => ({
      member,
      index,
      count: db.bookings.filter(booking => booking.assignedMemberId === member.id && booking.status !== 'canceled').length
    }))
    .sort((a, b) => a.count - b.count || a.index - b.index)[0]?.member || null;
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
  const answers = { ...(input.answers || {}) };
  if (answers.linkedinUrl) answers.linkedinUrl = cleanLinkedInUrl(answers.linkedinUrl);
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
    answers,
    createdAt: new Date().toISOString()
  };
  const assignedMember = assignTeamMember(db, ev, booking.date, booking.time);
  if (!assignedMember) throw new Error('No team member is available for that time.');
  booking.assignedMemberId = assignedMember.id;
  booking.assignedMemberName = assignedMember.name;
  booking.assignedMemberEmail = assignedMember.email;
  booking.answers ||= {};
  booking.answers._assignment = {
    memberId: assignedMember.id,
    name: assignedMember.name,
    email: assignedMember.email
  };
  if (booking.meetingMethod === 'Google Meet' && !db.user.googleCalendarConnected) {
    throw new Error('Connect Google Calendar before using Google Meet.');
  }
  const externalMeeting = await createExternalMeeting(db, booking, ev);
  if (externalMeeting) {
    booking.meetingUrl = externalMeeting.url;
    booking.externalMeetingId = externalMeeting.id;
    booking.externalMeetingProvider = externalMeeting.provider;
    if (externalMeeting.hostUrl) {
      booking.answers ||= {};
      booking.answers._meetingHostUrl = externalMeeting.hostUrl;
    }
  }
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
    eventTypes: (db.eventTypes || []).map(event => ({
      ...event,
      eventFormat: eventFormat(event.eventFormat, db.team?.eventRouting?.[event.id]?.mode),
      capacity: Math.max(1, Number(event.capacity || 1))
    })),
    availability: db.availability,
    integrations: decorateIntegrations(db),
    team: normalizeTeam(db),
    settings: db.settings,
    aiUsage: aiUsagePublic(db),
    bookings: db.bookings,
    contacts: normalizeContacts(db),
    access: db.access || null,
    workspaces: db.workspaces || null
  };
}

function publicBookingState(db) {
  const team = normalizeTeam(db);
  const state = publicState(db);
  return {
    ...state,
    user: {
      id: state.user.id,
      name: state.user.name,
      title: state.user.title,
      slug: state.user.slug,
      timezone: state.user.timezone,
      country: state.user.country,
      welcomeMessage: state.user.welcomeMessage,
      picture: state.user.picture,
      googleCalendarConnected: state.user.googleCalendarConnected
    },
    integrations: [],
    team: {
      name: team.name,
      members: team.members.filter(member => member.active).map(member => ({
        id: member.id,
        name: member.name,
        role: member.role,
        active: true
      })),
      eventRouting: team.eventRouting
    },
    bookings: [],
    contacts: [],
    access: null,
    workspaces: null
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

function integrationConnectUrl(provider, stateId) {
  if (provider === 'zoom') {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: zoomClientId,
      redirect_uri: zoomRedirectUri,
      scope: 'meeting:write:meeting',
      state: stateId
    });
    return `https://zoom.us/oauth/authorize?${params}`;
  }
  if (provider === 'teams') {
    const params = new URLSearchParams({
      client_id: microsoftIntegrationClientId,
      response_type: 'code',
      redirect_uri: microsoftIntegrationRedirectUri,
      response_mode: 'query',
      scope: 'offline_access User.Read OnlineMeetings.ReadWrite',
      state: stateId
    });
    return `https://login.microsoftonline.com/${microsoftIntegrationTenant}/oauth2/v2.0/authorize?${params}`;
  }
  if (provider === 'stripe') {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: stripeConnectClientId,
      scope: 'read_write',
      redirect_uri: stripeConnectRedirectUri,
      state: stateId
    });
    return `https://connect.stripe.com/oauth/authorize?${params}`;
  }
  if (provider === 'linkedin') {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: linkedinClientId,
      redirect_uri: linkedinRedirectUri,
      state: stateId,
      scope: 'openid profile email'
    });
    return `https://www.linkedin.com/oauth/v2/authorization?${params}`;
  }
  return '';
}

async function exchangeIntegrationCode(provider, code) {
  let response;
  if (provider === 'zoom') {
    response = await fetch('https://zoom.us/oauth/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${zoomClientId}:${zoomClientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: zoomRedirectUri })
    });
  } else if (provider === 'teams') {
    response = await fetch(`https://login.microsoftonline.com/${microsoftIntegrationTenant}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: microsoftIntegrationClientId,
        client_secret: microsoftIntegrationClientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: microsoftIntegrationRedirectUri,
        scope: 'offline_access User.Read OnlineMeetings.ReadWrite'
      })
    });
  } else if (provider === 'linkedin') {
    response = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: linkedinClientId,
        client_secret: linkedinClientSecret,
        redirect_uri: linkedinRedirectUri
      })
    });
  } else {
    response = await fetch('https://connect.stripe.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_secret: stripeSecretKey,
        code,
        grant_type: 'authorization_code'
      })
    });
  }
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(tokens.error_description || tokens.reason || tokens.error?.message || tokens.error || `${provider} connection failed.`);
  return tokens;
}

async function integrationProfile(provider, accessToken, tokens = {}) {
  if (provider === 'stripe') {
    return {
      accountId: tokens.stripe_user_id || '',
      accountEmail: '',
      metadata: { livemode: tokens.livemode }
    };
  }
  if (provider === 'linkedin') {
    const response = await fetch('https://api.linkedin.com/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const profile = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(profile.message || profile.error_description || 'LinkedIn profile check failed.');
    return {
      accountId: profile.sub || '',
      accountEmail: profile.email || '',
      metadata: {
        displayName: profile.name || `${profile.given_name || ''} ${profile.family_name || ''}`.trim(),
        picture: profile.picture || '',
        emailVerified: Boolean(profile.email_verified)
      }
    };
  }
  const endpoint = provider === 'zoom'
    ? 'https://api.zoom.us/v2/users/me'
    : 'https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userPrincipalName';
  const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${accessToken}` } });
  const profile = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(profile.message || profile.error?.message || `${provider} profile check failed.`);
  return provider === 'zoom'
    ? { accountId: profile.id, accountEmail: profile.email, metadata: { displayName: `${profile.first_name || ''} ${profile.last_name || ''}`.trim() } }
    : { accountId: profile.id, accountEmail: profile.mail || profile.userPrincipalName, metadata: { displayName: profile.displayName } };
}

async function testIntegration(db, provider) {
  if (integrationOAuthMode === 'mock') return { ok: true, message: `${provider} mock connection is healthy.` };
  if (provider === 'orbit-video') {
    if (!orbitVideoConfigured()) throw new Error('Add the LiveKit server credentials before testing Orbit Video.');
    return { ok: true, message: 'Orbit Video is ready to create secure branded rooms.' };
  }
  if (provider === 'openai') {
    if (!openAiApiKey) throw new Error('Add OPENAI_API_KEY before testing ChatGPT / OpenAI.');
    return { ok: true, message: `OpenAI model ${openAiModel} is configured for Orbit AI.` };
  }
  if (provider === 'claude') {
    if (!anthropicApiKey) throw new Error('Add ANTHROPIC_API_KEY before testing Claude.');
    return { ok: true, message: `Claude model ${anthropicModel} is configured for Orbit AI.` };
  }
  if (provider === 'wispr-flow') return { ok: true, message: 'Wispr Flow is ready as a voice input companion for Orbit AI.' };
  if (provider === 'google-calendar' || provider === 'google-meet') {
    const calendar = await googleCalendarRequest(db, '/calendars/primary?fields=id,summary');
    return { ok: true, message: `${calendar.summary || 'Google Calendar'} is available.` };
  }
  if (provider === 'stripe') {
    if (!stripeSecretKey) throw new Error('Add STRIPE_SECRET_KEY before testing Stripe.');
    const connection = db.integrationConnections?.stripe;
    const response = await fetch('https://api.stripe.com/v1/account', {
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        ...(connection?.accountId ? { 'Stripe-Account': connection.accountId } : {})
      }
    });
    const account = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(account.error?.message || 'Stripe account check failed.');
    return { ok: true, message: `Stripe account ${account.email || account.id} is ready.` };
  }
  if (provider === 'zoom') {
    await refreshIntegrationAccessToken(db, provider);
    const connection = db.integrationConnections[provider];
    connection.lastTestedAt = new Date().toISOString();
    await saveIntegrationConnection(db, provider, connection);
    return { ok: true, message: 'Zoom authorization is ready. Create a test room to verify meeting creation.' };
  }
  const accessToken = await refreshIntegrationAccessToken(db, provider);
  const profile = await integrationProfile(provider, accessToken);
  const connection = db.integrationConnections[provider];
  connection.lastTestedAt = new Date().toISOString();
  await saveIntegrationConnection(db, provider, connection);
  return { ok: true, message: `${profile.accountEmail || profile.accountId} is ready.` };
}

function sanitizeAiMessages(messages) {
  return (Array.isArray(messages) ? messages : [])
    .slice(-14)
    .map(message => ({
      role: message?.role === 'assistant' ? 'assistant' : 'user',
      content: String(message?.content || '').replace(/\s+/g, ' ').trim().slice(0, 4000)
    }))
    .filter(message => message.content);
}

function orbitAiSystemPrompt(db) {
  const eventSummary = (db.eventTypes || [])
    .slice(0, 12)
    .map(event => `${event.name} (${event.duration} min, ${event.location}, ${event.price ? `$${event.price}` : 'free'})`)
    .join('; ');
  return [
    'You are Orbit AI, a calm scheduling operations assistant inside Orbit.',
    'Help users build event types, booking forms, availability rules, reminders, routing, integrations, and launch checklists.',
    'Reply in the same language as the user unless they ask otherwise.',
    'Be practical and concise. Prefer numbered next steps when helpful.',
    'Never reveal secrets, access tokens, refresh tokens, service-role keys, or private integration data.',
    'Do not claim you made a change unless the user explicitly uses an Orbit review/apply action.',
    `Workspace host: ${db.user?.name || 'Orbit user'} (${db.user?.timezone || db.availability?.timezone || 'UTC'}).`,
    `Current event types: ${eventSummary || 'none yet'}.`
  ].join('\n');
}

function orbitLocalAiReply(db, messages, provider) {
  const last = messages[messages.length - 1]?.content || '';
  const lower = last.toLowerCase();
  const wantsEvent = /(event|meeting|call|session|appointment|consulta|reuni|sess|webinar|class|aula)/i.test(last);
  const wantsReminder = /(reminder|email|follow|confirm|cancel|resched|lembrete|reagend|instru)/i.test(last);
  const wantsPayment = /(paid|payment|stripe|price|fee|deposit|pagamento|preço|preco|\$|€)/i.test(last);
  const wantsRouting = /(team|round robin|collective|routing|equipa|host|anfitri)/i.test(last);
  const wantsAvailability = /(availability|calendar|timezone|buffer|notice|disponibilidade|horario|horário|fuso)/i.test(last);
  const wantsBooking = /(book|schedule|reserve|marcar|agenda|agendar|reserva|call with|meeting with|reuni[aã]o com)/i.test(last);
  const hasEmail = /[^\s@]+@[^\s@]+\.[^\s@]+/.test(last);
  const languageHint = /[ãáàâçéêíóôõú]/i.test(last) ? 'Portuguese' : 'English';
  const parts = [];
  if (wantsBooking) {
    parts.push(languageHint === 'Portuguese'
      ? 'Consigo preparar essa reserva para confirmação. Vou inferir nome, data e hora sempre que possível.'
      : 'I can prepare that booking for confirmation. I will infer the invitee, date, and time where possible.');
    parts.push(hasEmail
      ? (languageHint === 'Portuguese' ? 'O email do convidado já está no pedido; revê os detalhes e confirma.' : 'The invitee email is already in the request; review the details and confirm.')
      : (languageHint === 'Portuguese' ? 'Falta o email do convidado antes de criar a reserva real.' : 'I still need the invitee email before creating the real booking.'));
    parts.push(languageHint === 'Portuguese'
      ? 'Usa “Prepare booking draft” para abrir o formulário preenchido e criar a reserva.'
      : 'Use “Prepare booking draft” to open the prefilled form and create the booking.');
    return `${parts.map((part, index) => `${index + 1}. ${part}`).join('\n')}`;
  }
  parts.push(languageHint === 'Portuguese'
    ? 'Entendi. Vou tratar isto como um pedido operacional do Orbit e transformar em passos revistos antes de qualquer alteração.'
    : 'Understood. I will treat this as an Orbit operations request and turn it into reviewed steps before anything is applied.');
  if (wantsEvent) parts.push(languageHint === 'Portuguese'
    ? 'Evento: cria ou actualiza um tipo de evento com duração, formato, localização, perguntas e texto público.'
    : 'Event type: create or update the duration, format, location, guest questions, and public-facing copy.');
  if (wantsAvailability) parts.push(languageHint === 'Portuguese'
    ? 'Disponibilidade: valida horários, buffers, notice period, fuso horário e conflitos de calendário.'
    : 'Availability: verify working hours, buffers, notice period, time zone, and calendar conflict protection.');
  if (wantsReminder) parts.push(languageHint === 'Portuguese'
    ? 'Mensagens: prepara confirmação, lembrete, cancelamento e reagendamento no tom da tua marca.'
    : 'Messages: prepare confirmation, reminder, cancellation, and rescheduling copy in your brand voice.');
  if (wantsPayment) parts.push(languageHint === 'Portuguese'
    ? 'Pagamentos: mantém o fluxo Stripe em modo seguro até checkout e webhook estarem testados.'
    : 'Payments: keep Stripe behavior review-first until checkout and webhook handling are tested.');
  if (wantsRouting) parts.push(languageHint === 'Portuguese'
    ? 'Equipa: escolhe individual, collective ou round-robin e confirma permissões dos anfitriões.'
    : 'Team routing: choose individual, collective, or round-robin and confirm host permissions.');
  if (parts.length === 1) parts.push(languageHint === 'Portuguese'
    ? 'O próximo passo recomendado é converter isto numa alteração pequena e testável: evento, definição, integração ou fluxo público.'
    : 'The recommended next step is to convert this into one small testable change: event, setting, integration, or public flow.');
  const engineNote = provider === 'orbit'
    ? ''
    : `\n\n${provider === 'openai' ? 'ChatGPT / OpenAI' : 'Claude'} is not configured on the server yet, so Orbit AI used its built-in launch planner for this response.`;
  return `${parts.map((part, index) => `${index + 1}. ${part}`).join('\n')}${engineNote}`;
}

function extractOpenAiText(data) {
  if (data?.output_text) return data.output_text;
  const chunks = [];
  for (const item of data?.output || []) {
    for (const content of item.content || []) {
      if (content.type === 'output_text' && content.text) chunks.push(content.text);
      if (content.type === 'text' && content.text) chunks.push(content.text);
    }
  }
  return chunks.join('\n').trim();
}

async function callOpenAiChat(db, messages) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${openAiApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: openAiModel,
      instructions: orbitAiSystemPrompt(db),
      input: messages.map(message => ({ role: message.role, content: message.content }))
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `OpenAI request failed (${response.status}).`);
  return extractOpenAiText(data) || 'OpenAI returned an empty response.';
}

async function callAnthropicChat(db, messages) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicApiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: anthropicModel,
      max_tokens: 900,
      system: orbitAiSystemPrompt(db),
      messages: messages.map(message => ({ role: message.role === 'assistant' ? 'assistant' : 'user', content: message.content }))
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `Claude request failed (${response.status}).`);
  return (data.content || []).filter(item => item.type === 'text').map(item => item.text).join('\n').trim() || 'Claude returned an empty response.';
}

async function orbitAiChat(db, payload = {}) {
  const provider = ['orbit', 'openai', 'claude'].includes(payload.provider) ? payload.provider : 'orbit';
  const messages = sanitizeAiMessages(payload.messages);
  if (!messages.length) {
    const error = new Error('Send a message for Orbit AI to answer.');
    error.statusCode = 400;
    throw error;
  }
  assertAiUsageAvailable(db);
  let content;
  let mode = 'local';
  if (provider === 'openai' && openAiApiKey) {
    content = await callOpenAiChat(db, messages);
    mode = 'openai';
  } else if (provider === 'claude' && anthropicApiKey) {
    content = await callAnthropicChat(db, messages);
    mode = 'anthropic';
  } else {
    content = orbitLocalAiReply(db, messages, provider);
  }
  const aiUsage = await recordAiUsage(db, provider);
  return {
    provider,
    mode,
    configured: provider === 'orbit' || integrationConfiguration(provider),
    model: provider === 'openai' ? openAiModel : provider === 'claude' ? anthropicModel : 'orbit-launch-planner',
    aiUsage,
    message: { role: 'assistant', content },
    actions: [
      { id: 'review-change', label: 'Prepare reviewed change' },
      { id: 'event-draft', label: 'Create event draft' },
      { id: 'settings', label: 'Open settings' }
    ]
  };
}

function workspaceMutationAllowed(db, method, pathname) {
  const access = db.access || { role: 'Owner', isOwner: true, canManage: true };
  if (access.isOwner) return true;
  if (pathname === '/api/auth/logout' || pathname === '/api/workspaces/switch') return true;
  if (pathname === '/api/orbit-core/coordinate') return true;
  if (pathname === '/api/orbit-core/execute') return true;
  if (pathname === '/api/beta/feedback') return true;
  const ownerOnly = [
    '/api/profile',
    '/api/account',
    '/api/onboarding',
    '/api/auth/methods',
    '/api/auth/password',
    '/api/auth/mfa/',
    '/api/auth/passkeys/register'
  ];
  if (ownerOnly.some(route => pathname === route || pathname.startsWith(route))) return false;
  if (method === 'GET' || method === 'HEAD') return true;
  if (access.role === 'Member') {
    return method === 'PATCH' && /^\/api\/bookings\/[^/]+$/.test(pathname);
  }
  return true;
}

async function api(req, res, url) {
  const method = req.method;
  const authLimited = url.pathname.startsWith('/api/auth/') && method === 'POST';
  const publicBookingLimited = url.pathname.startsWith('/api/public/') && ['POST', 'PATCH'].includes(method);
  const supportLimited = url.pathname === '/api/support/contact' && method === 'POST';
  if ((authLimited && !allowRequest(req, 'auth', 30)) ||
      (publicBookingLimited && !allowRequest(req, 'booking', 40)) ||
      (supportLimited && !allowRequest(req, 'support', 10))) {
    res.setHeader('Retry-After', '60');
    return send(res, 429, { error: 'Too many requests. Please wait a minute and try again.' });
  }
  let userId = requestUserId(req);
  let actorUserId = sessionActorId(req);
  if (databaseProvider === 'supabase' && userId && !isUuid(userId)) {
    clearSession(res);
    userId = null;
    actorUserId = null;
  }
  if (databaseProvider === 'supabase' && actorUserId && !isUuid(actorUserId)) {
    clearSession(res);
    userId = null;
    actorUserId = null;
  }
  const publicAuthRoute = [
    '/api/auth/status',
    '/api/auth/email/signup',
    '/api/auth/email/login',
    '/api/auth/email/magic-link',
    '/api/auth/email/forgot-password',
    '/api/auth/supabase/session',
    '/api/auth/oauth',
    '/api/auth/sso',
    '/api/auth/passkeys/options',
    '/api/auth/passkeys/verify'
  ].includes(url.pathname);
  const publicWithoutSession =
    url.pathname === '/api/health' ||
    url.pathname === '/api/cron/reminders' ||
    url.pathname === '/api/orbit-video/token' ||
    url.pathname.startsWith('/api/public/') ||
    url.pathname === '/api/support/contact' ||
    url.pathname === '/api/oauth/google/status' ||
    url.pathname === '/api/auth/google' ||
    url.pathname === '/api/auth/google/callback' ||
    publicAuthRoute ||
    url.pathname === '/api/payments/stripe/success' ||
    url.pathname === '/api/payments/stripe/webhook' ||
    (url.pathname === '/api/dev/reset' && !process.env.VERCEL && process.env.NODE_ENV !== 'production');

  if (!userId && !publicWithoutSession) {
    return send(res, 401, { error: 'Sign in to access this workspace.' });
  }

  const skipsDefaultWorkspace =
    url.pathname === '/api/health' ||
    url.pathname === '/api/cron/reminders' ||
    url.pathname === '/api/orbit-video/token' ||
    url.pathname.startsWith('/api/public/') ||
    url.pathname === '/api/support/contact' ||
    url.pathname === '/api/oauth/google/status' ||
    publicAuthRoute ||
    url.pathname === '/api/payments/stripe/success' ||
    url.pathname === '/api/payments/stripe/webhook';
  let db = skipsDefaultWorkspace ? null : await readDb(userId ? { userId } : {});
  if (db && userId) {
    await attachWorkspaceContext(db, actorUserId || userId);
    if (!workspaceMutationAllowed(db, method, url.pathname)) {
      return send(res, 403, { error: 'Your workspace role does not allow this change.' });
    }
  }

  if (method === 'GET' && url.pathname === '/api/health') {
    return send(res, 200, {
      status: 'ok',
      service: 'orbit',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      database: databaseProvider,
      capabilities: {
        email: Boolean(resendApiKey),
        payments: Boolean(stripeSecretKey),
        googleOAuth: Boolean(googleClientId && googleClientSecret)
      }
    });
  }

  if (method === 'GET' && url.pathname === '/api/orbit-core/today') {
    return send(res, 200, await orbitTodayContext(db));
  }

  if (method === 'POST' && url.pathname === '/api/orbit-core/coordinate') {
    if (!allowRequest(req, 'orbit-core-coordinate', 60)) {
      res.setHeader('Retry-After', '60');
      return send(res, 429, { error: 'Too many coordination requests. Please wait a minute and try again.' });
    }
    const payload = await body(req);
    const originalIntent = String(payload.intent || '').trim();
    const answers = payload.clarificationAnswers && typeof payload.clarificationAnswers === 'object' ? payload.clarificationAnswers : {};
    const answerText = [
      answers.participants ? `with ${String(answers.participants).trim()}` : '',
      answers.time ? String(answers.time).trim() : '',
      answers.timePreference ? String(answers.timePreference).trim() : '',
      answers.duration ? String(answers.duration).trim() : '',
      answers.destination ? `to ${String(answers.destination).trim()}` : ''
    ].filter(Boolean).join(' ');
    const intent = `${originalIntent}${answerText ? ` ${answerText}` : ''}`.trim();
    if (!intent) return send(res, 400, { error: 'Describe what you would like to coordinate.' });
    if (intent.length > 2000) return send(res, 400, { error: 'Keep the coordination request under 2,000 characters.' });
    const persistedMemory = databaseProvider === 'supabase'
      ? await optionalSupabaseRequest('coordination_memory', { query: `?owner_user_id=eq.${userId}&select=*&order=created_at.desc&limit=50` }) || []
      : (db.coordinationMemory || []).filter(item => item.ownerUserId === userId).slice(-50).reverse();
    const patterns = {};
    const preferences = [];
    for (const item of persistedMemory) {
      const category = item.category || 'personal';
      const wasExecuted = (item.execution_status || item.executionStatus) === 'executed';
      patterns[category] = (patterns[category] || 0) + (wasExecuted ? 2 : 1);
      for (const preference of item.preferences || []) if (!preferences.includes(preference)) preferences.push(preference);
    }
    const memoryService = new MemoryService().hydrate(actorUserId || userId, {
      preferences,
      patterns,
      history: persistedMemory.map(item => ({ id: item.coordination_id || item.coordinationId, category: item.category, goal: item.goal, option: item.selected_option || item.selectedOption, executionStatus: item.execution_status || item.executionStatus || 'planned', outcome: item.execution_result || item.executionResult || null, createdAt: item.created_at || item.createdAt }))
    });
    const temporal = resolveTemporalIntent(intent, { timezone: db.availability?.timezone || 'UTC' });
    const localCalendar = buildCalendarContext({
      bookings: db.bookings,
      eventTypes: db.eventTypes,
      availability: db.availability,
      providers: [
        ...(db.user.googleCalendarConnected ? ['google-calendar'] : []),
        ...(db.integrations.some(item => item.id === 'outlook' && item.connected) ? ['microsoft-calendar'] : []),
        'orbit'
      ]
    });
    const liveCalendar = await googleFreeBusyContext(db, temporal);
    localCalendar.busyBlocks = [...localCalendar.busyBlocks, ...liveCalendar.busyBlocks];
    localCalendar.liveStatus = liveCalendar.status;
    localCalendar.fallbackMessage = liveCalendar.error || null;
    const result = coordinate({
      intent,
      actorId: actorUserId || userId,
      participants: answers.participants ? String(answers.participants).split(/\s*(?:,|\band\b)\s*/i).filter(Boolean) : [],
      requestedMode: 'advise',
      memoryService,
      timezone: db.availability?.timezone,
      context: {
        timezone: db.availability?.timezone,
        calendar: localCalendar
      }
    });
    result.originalIntent = originalIntent;
    result.clarification = {
      required: result.intent.missingInformation.length > 0,
      questions: result.intent.missingInformation.slice(0, 3)
    };
    result.memory.insights = coordinationMemoryInsights(persistedMemory, result.intent.classification?.domain || result.intent.category);
    if (result.clarification.required) result.status = 'needs-clarification';
    const selectedWindow = result.decision?.selectedOption?.recommendedWindow;
    const category = result.intent.classification?.domain || result.intent.category;
    const executableCalendarDomain = ['focus', 'scheduling', 'health', 'social', 'family', 'work'].includes(category);
    if (!result.clarification.required && executableCalendarDomain && selectedWindow?.date && selectedWindow?.start && selectedWindow?.end) {
      const executionPayload = {
        purpose: 'coordination-execution',
        coordinationId: result.id,
        ownerUserId: userId,
        category,
        title: coordinationEventTitle(category, result.intent.goal),
        timezone: result.context.timezone || db.availability?.timezone || 'UTC',
        window: { date: selectedWindow.date, start: selectedWindow.start, end: selectedWindow.end },
        attendees: coordinationAttendees(intent),
        exp: Math.floor(Date.now() / 1000) + 15 * 60
      };
      result.execution = {
        available: true,
        action: db.user.googleCalendarConnected ? 'Create this calendar commitment' : 'Save this coordination result',
        requiresConfirmation: true,
        provider: db.user.googleCalendarConnected ? 'google-calendar' : 'orbit',
        warning: result.context.intelligence?.risks?.find(risk => risk.severity === 'high')?.message || '',
        window: executionPayload.window,
        token: signedJsonToken(executionPayload)
      };
    } else {
      result.execution = { available: false, requiresConfirmation: true, reason: result.clarification.required ? 'Clarification is required first.' : 'No executable time window is available yet.' };
    }
    const memoryRow = {
      coordination_id: result.id,
      owner_user_id: userId,
      category: result.intent.classification?.category || result.intent.category,
      goal: result.intent.goal,
      selected_option: result.decision.selectedOption.title,
      preferences: result.intent.preferences.map(item => item.value || String(item)),
      coordination_context: {
        window: selectedWindow || null,
        timezone: result.context.timezone || db.availability?.timezone || 'UTC',
        timePreference: result.intent.temporal?.preferredPeriod?.label || null,
        participants: result.intent.participants
      },
      created_at: result.createdAt
    };
    if (!result.clarification.required && databaseProvider === 'supabase') {
      await optionalSupabaseRequest('coordination_memory', { method: 'POST', body: memoryRow });
    } else if (!result.clarification.required) {
      db.coordinationMemory ||= [];
      db.coordinationMemory.push({ coordinationId: memoryRow.coordination_id, ownerUserId: userId, category: memoryRow.category, goal: memoryRow.goal, selectedOption: memoryRow.selected_option, preferences: memoryRow.preferences, coordinationContext: memoryRow.coordination_context, createdAt: memoryRow.created_at });
      db.coordinationMemory = db.coordinationMemory.slice(-250);
      await writeDb(db);
    }
    return send(res, 200, result);
  }

  if (method === 'POST' && url.pathname === '/api/orbit-core/execute') {
    if (!allowRequest(req, 'orbit-core-execute', 30)) {
      res.setHeader('Retry-After', '60');
      return send(res, 429, { error: 'Too many execution requests. Please wait a minute and try again.' });
    }
    const input = await body(req);
    if (input.confirmed !== true) return send(res, 400, { error: 'Explicit confirmation is required before Orbit can take this action.' });
    const execution = verifySignedJsonToken(input.executionToken);
    if (!execution || execution.purpose !== 'coordination-execution' || execution.ownerUserId !== userId) {
      return send(res, 400, { error: 'This confirmation has expired or is not valid. Build the plan again.' });
    }

    let memory;
    if (databaseProvider === 'supabase') {
      memory = (await optionalSupabaseRequest('coordination_memory', { query: `?coordination_id=eq.${encodeURIComponent(execution.coordinationId)}&owner_user_id=eq.${userId}&select=*&limit=1` }) || [])[0];
    } else {
      memory = (db.coordinationMemory || []).find(item => item.coordinationId === execution.coordinationId && item.ownerUserId === userId);
    }
    if (!memory) return send(res, 404, { error: 'This coordination plan is no longer available. Build it again.' });
    const previousResult = memory.execution_result || memory.executionResult;
    if ((memory.execution_status || memory.executionStatus) === 'executed' && previousResult) {
      return send(res, 200, { status: 'executed', result: previousResult, message: completionMessage(execution), learned: true, idempotent: true });
    }

    try {
      const result = db.user.googleCalendarConnected
        ? await executeCoordinationCalendarAction(db, execution)
        : { provider: 'orbit', saved: true, notificationsSent: false };
      const executedAt = new Date().toISOString();
      const executionResult = { ...result, action: execution.title, window: execution.window, executedAt };
      if (databaseProvider === 'supabase') {
        await optionalSupabaseRequest('coordination_memory', {
          method: 'PATCH',
          query: `?coordination_id=eq.${encodeURIComponent(execution.coordinationId)}&owner_user_id=eq.${userId}`,
          body: { execution_status: 'executed', execution_result: executionResult, updated_at: executedAt }
        });
      } else {
        memory.executionStatus = 'executed';
        memory.executionResult = executionResult;
        memory.updatedAt = executedAt;
        db.coordinationExecutions ||= [];
        db.coordinationExecutions.push({ coordinationId: execution.coordinationId, ownerUserId: userId, ...executionResult });
        db.coordinationExecutions = db.coordinationExecutions.slice(-250);
        await writeDb(db);
      }
      return send(res, 200, { status: 'executed', result: executionResult, message: completionMessage(execution), learned: true, idempotent: false });
    } catch (error) {
      console.error('Orbit Core execution failed:', error.message);
      return send(res, 502, { error: `Orbit could not complete the approved action: ${error.message}` });
    }
  }

  if (method === 'POST' && url.pathname === '/api/beta/feedback') {
    const input = await body(req);
    const message = String(input.message || '').trim();
    if (message.length < 3) return send(res, 400, { error: 'Tell us a little more about your experience.' });
    await saveSupportRequest({
      id: crypto.randomUUID(), source: 'private_beta', topic: String(input.topic || 'Product feedback').slice(0, 80),
      message: message.slice(0, 2000), rating: Number(input.rating || 0), ownerUserId: userId, createdAt: new Date().toISOString()
    });
    return send(res, 201, { ok: true, message: 'Feedback received. Thank you.' });
  }

  if (method === 'POST' && url.pathname === '/api/orbit-video/token') {
    if (!allowRequest(req, 'orbit-video', 60)) return send(res, 429, { error: 'Too many room requests. Please wait a minute.' });
    try {
      const input = await body(req);
      const invite = verifySignedJsonToken(input.invite);
      const room = String(input.room || '').trim();
      const name = String(input.name || 'Guest').trim().slice(0, 80) || 'Guest';
      if (!invite || invite.purpose !== 'orbit-video-room' || invite.room !== room) throw new Error('This Orbit Video invitation is invalid or expired.');
      return send(res, 200, {
        serverUrl: livekitUrl,
        token: createLiveKitAccessToken({ room, identity: `guest-${crypto.randomUUID()}`, name }),
        room
      });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  if (method === 'GET' && url.pathname === '/api/cron/reminders') {
    const authorization = String(req.headers.authorization || '');
    if (!cronSecret || authorization !== `Bearer ${cronSecret}`) {
      return send(res, 401, { error: 'Invalid cron authorization.' });
    }
    return send(res, 200, await runBookingReminders());
  }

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

  if (method === 'GET' && url.pathname === '/api/auth/status') {
    const authUserColumn = databaseProvider === 'supabase'
      ? await optionalSupabaseRequest('orbit_users', { query: '?select=auth_user_id&limit=1' }).catch(() => null)
      : [];
    const passkeyTable = databaseProvider === 'supabase'
      ? await optionalSupabaseRequest('user_passkeys', { query: '?select=id&limit=1' }).catch(() => null)
      : [];
    const authReady = authUserColumn !== null && Boolean(supabaseUrl && supabaseServiceRoleKey);
    return send(res, 200, {
      email: authReady,
      google: Boolean(googleClientId && googleClientSecret),
      microsoft: Boolean(authReady && microsoftAuthEnabled),
      apple: Boolean(authReady && appleAuthEnabled),
      passkeys: passkeyTable !== null,
      sso: Boolean(authReady && enterpriseSsoEnabled)
    });
  }

  if (method === 'POST' && url.pathname === '/api/auth/email/signup') {
    try {
      const input = await body(req);
      const email = String(input.email || '').trim().toLowerCase();
      const password = String(input.password || '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
      if (password.length < 8) throw new Error('Use at least 8 characters for your password.');
      const result = await supabaseAuthRequest('signup', {
        method: 'POST',
        query: `?redirect_to=${encodeURIComponent(`${appUrl}/auth/complete?intent=signup`)}`,
        body: {
          email,
          password,
          data: { full_name: String(input.name || '').trim() || email.split('@')[0] }
        }
      });
      if (result.access_token) {
        const nextDb = await completeSupabaseAuthentication(res, result, { intent: 'signup' });
        return send(res, 200, { authenticated: true, state: publicState(nextDb) });
      }
      return send(res, 202, { authenticated: false, message: 'Check your email to confirm your Orbit account.' });
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/email/login') {
    try {
      const input = await body(req);
      const result = await supabaseAuthRequest('token', {
        method: 'POST',
        query: '?grant_type=password',
        body: {
          email: String(input.email || '').trim().toLowerCase(),
          password: String(input.password || '')
        }
      });
      const nextDb = await completeSupabaseAuthentication(res, result, { intent: 'login' });
      return send(res, 200, { authenticated: true, state: publicState(nextDb) });
    } catch (error) {
      return send(res, error.code === 'account_not_found' ? 404 : (error.statusCode || 400), { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/email/magic-link') {
    try {
      const input = await body(req);
      const intent = input.intent === 'signup' ? 'signup' : 'login';
      const email = String(input.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
      await supabaseAuthRequest('otp', {
        method: 'POST',
        query: `?redirect_to=${encodeURIComponent(`${appUrl}/auth/complete?intent=${intent}`)}`,
        body: {
          email,
          create_user: intent === 'signup',
          data: { orbit_intent: intent }
        }
      });
      return send(res, 200, { message: 'Magic link sent. Check your email.' });
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/email/forgot-password') {
    try {
      const input = await body(req);
      const email = String(input.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
      await supabaseAuthRequest('recover', {
        method: 'POST',
        query: `?redirect_to=${encodeURIComponent(`${appUrl}/reset-password`)}`,
        body: { email }
      });
      return send(res, 200, { message: 'If that account exists, a recovery link is on its way.' });
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/supabase/session') {
    try {
      const input = await body(req);
      const session = {
        access_token: String(input.accessToken || ''),
        refresh_token: String(input.refreshToken || ''),
        expires_in: Number(input.expiresIn || 3600)
      };
      session.user = await supabaseAuthRequest('user', { accessToken: session.access_token });
      const nextDb = await completeSupabaseAuthentication(res, session, {
        intent: input.intent === 'signup' ? 'signup' : 'login'
      });
      return send(res, 200, { authenticated: true, state: publicState(nextDb) });
    } catch (error) {
      return send(res, error.code === 'account_not_found' ? 404 : (error.statusCode || 400), { error: error.message });
    }
  }

  if (method === 'GET' && url.pathname === '/api/auth/oauth') {
    const provider = ['azure', 'apple'].includes(url.searchParams.get('provider')) ? url.searchParams.get('provider') : '';
    const intent = url.searchParams.get('intent') === 'signup' ? 'signup' : 'login';
    const enabled = provider === 'azure' ? microsoftAuthEnabled : appleAuthEnabled;
    if (!provider || !supabaseUrl || !enabled) return send(res, 400, { error: 'That sign-in provider is not configured.' });
    setCookie(res, 'orbit_auth_intent', packCookie(intent), { maxAge: 600 });
    const redirectTo = `${appUrl}/auth/complete?intent=${intent}`;
    const authorizeUrl = new URL(`${supabaseUrl}/auth/v1/authorize`);
    authorizeUrl.searchParams.set('provider', provider);
    authorizeUrl.searchParams.set('redirect_to', redirectTo);
    if (provider === 'azure') authorizeUrl.searchParams.set('scopes', 'email openid profile');
    return redirect(res, authorizeUrl.toString());
  }

  if (method === 'POST' && url.pathname === '/api/auth/sso') {
    try {
      if (!enterpriseSsoEnabled) throw new Error('Enterprise SSO is not enabled for this Orbit environment.');
      const input = await body(req);
      const email = String(input.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter your company email address.');
      const result = await supabaseAuthRequest('sso', {
        method: 'POST',
        body: { domain: email.split('@')[1], redirect_to: `${appUrl}/auth/complete?intent=login` }
      });
      return send(res, 200, { url: result.url });
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/passkeys/options') {
    try {
      const { generateAuthenticationOptions } = await import('@simplewebauthn/server');
      const options = await generateAuthenticationOptions({
        rpID: webauthnRpId,
        userVerification: 'required'
      });
      setWebAuthnChallenge(res, { challenge: options.challenge, type: 'authentication' });
      return send(res, 200, options);
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/passkeys/verify') {
    try {
      const input = await body(req);
      const challenge = webAuthnChallenge(req);
      const passkey = await findPasskey(input.id);
      if (!challenge || challenge.type !== 'authentication' || !passkey) throw new Error('Passkey verification expired. Try again.');
      const { verifyAuthenticationResponse } = await import('@simplewebauthn/server');
      const credential = {
        id: passkeyField(passkey, 'credentialId', 'credential_id'),
        publicKey: Buffer.from(passkeyField(passkey, 'publicKey', 'public_key'), 'base64url'),
        counter: Number(passkey.counter || 0),
        transports: passkey.transports || []
      };
      const verification = await verifyAuthenticationResponse({
        response: input,
        expectedChallenge: challenge.challenge,
        expectedOrigin: webauthnOrigin,
        expectedRPID: webauthnRpId,
        credential,
        requireUserVerification: true
      });
      if (!verification.verified) throw new Error('Passkey verification failed.');
      const ownerUserId = passkeyField(passkey, 'ownerUserId', 'owner_user_id');
      const nextDb = await readDb({ userId: ownerUserId });
      await updatePasskeyCounter(nextDb, credential.id, verification.authenticationInfo.newCounter);
      setSession(res, nextDb.user.id);
      return send(res, 200, { authenticated: true, state: publicState(nextDb) });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  if (method === 'GET' && url.pathname === '/api/state') return send(res, 200, publicState(db));

  if (method === 'POST' && url.pathname === '/api/ai/chat') {
    try {
      return send(res, 200, await orbitAiChat(db, await body(req)));
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'GET' && url.pathname === '/api/workspaces') {
    return send(res, 200, {
      workspaces: await workspaceCatalog(actorUserId || userId, db.user.id),
      currentWorkspaceId: db.user.id
    });
  }

  if (method === 'POST' && url.pathname === '/api/workspaces/switch') {
    try {
      const input = await body(req);
      const workspaceId = String(input.workspaceId || '');
      if (!isUuid(workspaceId)) return send(res, 400, { error: 'Choose a valid workspace.' });
      const access = await workspaceAccess(workspaceId, actorUserId || userId);
      if (!access) return send(res, 403, { error: 'You do not have access to that workspace.' });
      const nextDb = await readDb({ userId: workspaceId });
      await attachWorkspaceContext(nextDb, actorUserId || userId);
      setSession(res, workspaceId, actorUserId || userId);
      return send(res, 200, publicState(nextDb));
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'GET' && url.pathname === '/api/readiness') {
    return send(res, 200, await productionReadiness());
  }

  if (method === 'POST' && url.pathname === '/api/readiness/test-email') {
    if (!resendApiKey) return send(res, 400, { error: 'RESEND_API_KEY is not configured.' });
    const result = await sendEmail({
      to: db.user.email,
      subject: 'Orbit production email test',
      html: emailLayout('Email delivery is working', `
        <p>This test confirms that Orbit can deliver transactional email to ${escapeEmailHtml(db.user.email)}.</p>
        <p>Booking confirmations, changes, and reminders can now use this sender.</p>
      `)
    });
    if (result?.error) return send(res, 400, { error: result.error });
    return send(res, 200, { message: `Test email sent to ${db.user.email}.` });
  }

  if (method === 'GET' && url.pathname === '/api/account/export') {
    await writeAuditLog(db.user.id, 'account.exported', 'account', db.user.id);
    return send(res, 200, accountExport(db));
  }

  if (method === 'POST' && url.pathname === '/api/customers/import') {
    try {
      const input = await body(req);
      const rows = Array.isArray(input.contacts) ? input.contacts.slice(0, 1000) : [];
      if (!rows.length) return send(res, 400, { error: 'Add at least one contact to import.' });
      const contacts = rows.map((row, index) => {
        const email = String(row.email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          const error = new Error(`Row ${index + 2} has an invalid email address.`);
          error.statusCode = 400;
          throw error;
        }
        return {
          name: String(row.name || '').trim() || email.split('@')[0],
          email,
          phone: String(row.phone || '').trim(),
          notes: String(row.notes || '').trim(),
          linkedinUrl: cleanLinkedInUrl(row.linkedinUrl)
        };
      });
      const uniqueContacts = [...new Map(contacts.map(contact => [contact.email, contact])).values()];
      if (databaseProvider === 'supabase') {
        for (const contact of uniqueContacts) {
          const existing = (await supabaseRequest('customers', {
            query: `?owner_user_id=eq.${db.user.id}&email=eq.${encodeURIComponent(contact.email)}&select=id&limit=1`
          }))[0];
          const row = {
            owner_user_id: db.user.id,
            name: contact.name,
            email: contact.email,
            phone: contact.phone || null,
            notes: contact.notes || null,
            ...(contact.linkedinUrl ? { linkedin_url: contact.linkedinUrl } : {}),
            updated_at: new Date().toISOString()
          };
          if (existing) await supabaseRequest('customers', { method: 'PATCH', query: `?id=eq.${existing.id}`, body: row });
          else await supabaseRequest('customers', { method: 'POST', body: row });
        }
        const nextDb = await readSupabaseDb({ userId: db.user.id });
        nextDb.access = db.access;
        nextDb.workspaces = db.workspaces;
        await writeAuditLog(db.user.id, 'customers.imported', 'customer', 'csv', { count: uniqueContacts.length });
        return send(res, 200, { imported: uniqueContacts.length, state: publicState(nextDb) });
      }
      db.customers ||= [];
      for (const contact of uniqueContacts) {
        const existing = db.customers.find(item => String(item.email || '').toLowerCase() === contact.email);
        if (existing) Object.assign(existing, contact, { updatedAt: new Date().toISOString() });
        else db.customers.push({ id: crypto.randomUUID(), ...contact, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      }
      const nextDb = await writeDb(db);
      await writeAuditLog(db.user.id, 'customers.imported', 'customer', 'csv', { count: uniqueContacts.length });
      return send(res, 200, { imported: uniqueContacts.length, state: publicState(nextDb) });
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  const customerMatch = url.pathname.match(/^\/api\/customers\/([^/]+)$/);
  if (method === 'PATCH' && customerMatch) {
    try {
      const key = decodeURIComponent(customerMatch[1]);
      const input = await body(req);
      const linkedinUrl = cleanLinkedInUrl(input.linkedinUrl);
      const updates = {
        name: String(input.name || '').trim(),
        phone: String(input.phone || '').trim(),
        notes: String(input.notes || '').trim(),
        ...(linkedinUrl ? { linkedin_url: linkedinUrl } : {})
      };
      let nextDb;
      if (databaseProvider === 'supabase') {
        const query = isUuid(key)
          ? `?owner_user_id=eq.${db.user.id}&id=eq.${key}&select=*`
          : `?owner_user_id=eq.${db.user.id}&email=eq.${encodeURIComponent(key.toLowerCase())}&select=*`;
        const existing = (await supabaseRequest('customers', { query }))[0];
        if (!existing && !key.includes('@')) return send(res, 404, { error: 'Contact not found.' });
        if (existing) {
          await supabaseRequest('customers', {
            method: 'PATCH',
            query: `?id=eq.${existing.id}&owner_user_id=eq.${db.user.id}`,
            body: { ...updates, name: updates.name || existing.name, updated_at: new Date().toISOString() }
          });
        } else {
          await supabaseRequest('customers', {
            method: 'POST',
            body: {
              owner_user_id: db.user.id,
              email: key.toLowerCase(),
              name: updates.name || key.split('@')[0],
              phone: updates.phone,
              notes: updates.notes
            }
          });
        }
        nextDb = await readSupabaseDb({ userId: db.user.id });
        nextDb.access = db.access;
        nextDb.workspaces = db.workspaces;
      } else {
        db.customers ||= [];
        const normalizedKey = key.toLowerCase();
        let customer = db.customers.find(item => item.id === key || String(item.email || '').toLowerCase() === normalizedKey);
        if (!customer) {
          if (!normalizedKey.includes('@')) return send(res, 404, { error: 'Contact not found.' });
          customer = { id: crypto.randomUUID(), email: normalizedKey, createdAt: new Date().toISOString() };
          db.customers.push(customer);
        }
        Object.assign(customer, updates, {
          linkedinUrl: linkedinUrl,
          name: updates.name || customer.name || customer.email.split('@')[0],
          updatedAt: new Date().toISOString()
        });
        nextDb = await writeDb(db);
      }
      await writeAuditLog(nextDb.user.id, 'customer.updated', 'customer', key);
      return send(res, 200, publicState(nextDb));
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'DELETE' && url.pathname === '/api/account') {
    const input = await body(req);
    if (input.confirmation !== 'DELETE') return send(res, 400, { error: 'Type DELETE exactly to confirm account deletion.' });
    if (String(input.email || '').trim().toLowerCase() !== String(db.user.email || '').trim().toLowerCase()) {
      return send(res, 400, { error: 'The confirmation email does not match this Orbit account.' });
    }
    await writeAuditLog(db.user.id, 'account.deletion_requested', 'account', db.user.id);
    await deleteAccount(db);
    clearSession(res);
    return send(res, 200, { deleted: true });
  }

  if (method === 'GET' && url.pathname === '/api/auth/methods') {
    const passkeys = await readPasskeys(db);
    let identities = [];
    let factors = [];
    if (databaseProvider === 'supabase' && db.user.authUserId) {
      const authUser = await supabaseAuthRequest(`admin/users/${db.user.authUserId}`).catch(() => null);
      identities = (authUser?.identities || []).map(identity => ({
        provider: identity.provider,
        email: identity.identity_data?.email || authUser.email,
        createdAt: identity.created_at
      }));
      factors = (authUser?.factors || []).map(factor => ({
        id: factor.id,
        type: factor.factor_type,
        status: factor.status,
        friendlyName: factor.friendly_name
      }));
    } else if (db.user.googleLoggedIn) {
      identities = [{ provider: 'google', email: db.user.email }];
    }
    return send(res, 200, {
      identities,
      factors,
      canManageSupabaseAuth: Boolean(db.user.authUserId && supabaseAccessToken(req)),
      passkeys: passkeys.map(passkey => ({
        id: passkey.id,
        name: passkey.name || 'Passkey',
        createdAt: passkey.created_at || passkey.createdAt,
        lastUsedAt: passkey.last_used_at || passkey.lastUsedAt
      }))
    });
  }

  if (method === 'POST' && url.pathname === '/api/auth/password') {
    try {
      const accessToken = supabaseAccessToken(req);
      const input = await body(req);
      if (!accessToken) throw new Error('Log in with email or a linked provider before setting a password.');
      if (String(input.password || '').length < 8) throw new Error('Use at least 8 characters for your password.');
      await supabaseAuthRequest('user', {
        method: 'PUT',
        accessToken,
        body: { password: String(input.password) }
      });
      return send(res, 200, { ok: true, message: 'Password updated.' });
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/mfa/enroll') {
    try {
      const accessToken = supabaseAccessToken(req);
      if (!accessToken) throw new Error('Log in through Supabase Auth before enabling MFA.');
      const result = await supabaseAuthRequest('factors', {
        method: 'POST',
        accessToken,
        body: { factor_type: 'totp', friendly_name: 'Orbit authenticator' }
      });
      return send(res, 200, {
        id: result.id,
        qrCode: result.totp?.qr_code,
        secret: result.totp?.secret,
        uri: result.totp?.uri
      });
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/mfa/verify') {
    try {
      const accessToken = supabaseAccessToken(req);
      const input = await body(req);
      if (!accessToken) throw new Error('Your authentication session has expired.');
      const challenge = await supabaseAuthRequest(`factors/${encodeURIComponent(input.factorId)}/challenge`, {
        method: 'POST',
        accessToken,
        body: {}
      });
      const verified = await supabaseAuthRequest(`factors/${encodeURIComponent(input.factorId)}/verify`, {
        method: 'POST',
        accessToken,
        body: { challenge_id: challenge.id, code: String(input.code || '').trim() }
      });
      setSupabaseAuthSession(res, verified);
      return send(res, 200, { ok: true, message: 'Authenticator app enabled.' });
    } catch (error) {
      return send(res, error.statusCode || 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/passkeys/register-options') {
    try {
      const { generateRegistrationOptions } = await import('@simplewebauthn/server');
      const passkeys = await readPasskeys(db);
      const options = await generateRegistrationOptions({
        rpName: 'Orbit',
        rpID: webauthnRpId,
        userName: db.user.email,
        userID: Buffer.from(db.user.id),
        userDisplayName: db.user.name,
        attestationType: 'none',
        excludeCredentials: passkeys.map(passkey => ({
          id: passkeyField(passkey, 'credentialId', 'credential_id'),
          transports: passkey.transports || []
        })),
        authenticatorSelection: {
          residentKey: 'required',
          userVerification: 'required'
        }
      });
      setWebAuthnChallenge(res, { challenge: options.challenge, type: 'registration', userId: db.user.id });
      return send(res, 200, options);
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  if (method === 'POST' && url.pathname === '/api/auth/passkeys/register-verify') {
    try {
      const input = await body(req);
      const challenge = webAuthnChallenge(req);
      if (!challenge || challenge.type !== 'registration' || challenge.userId !== db.user.id) {
        throw new Error('Passkey registration expired. Try again.');
      }
      const { verifyRegistrationResponse } = await import('@simplewebauthn/server');
      const verification = await verifyRegistrationResponse({
        response: input.credential,
        expectedChallenge: challenge.challenge,
        expectedOrigin: webauthnOrigin,
        expectedRPID: webauthnRpId,
        requireUserVerification: true
      });
      if (!verification.verified) throw new Error('Passkey registration failed.');
      const credential = verification.registrationInfo.credential;
      const saved = await savePasskey(db, {
        owner_user_id: db.user.id,
        credential_id: credential.id,
        public_key: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        transports: input.credential.response?.transports || [],
        device_type: verification.registrationInfo.credentialDeviceType,
        backed_up: verification.registrationInfo.credentialBackedUp,
        name: String(input.name || 'This device').trim().slice(0, 80)
      });
      return send(res, 201, { id: saved.id, name: saved.name, message: 'Passkey added.' });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  if (method === 'DELETE' && url.pathname.startsWith('/api/auth/passkeys/')) {
    const id = url.pathname.split('/').pop();
    if (databaseProvider === 'supabase') {
      await supabaseRequest('user_passkeys', {
        method: 'DELETE',
        query: `?id=eq.${encodeURIComponent(id)}&owner_user_id=eq.${db.user.id}`
      });
    } else {
      db.passkeys = (db.passkeys || []).filter(item => !(item.id === id && item.ownerUserId === db.user.id));
      await writeDb(db);
    }
    return send(res, 200, { ok: true });
  }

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
      db.user.country = String(input.country || '').trim();
      db.user.welcomeMessage = String(input.welcomeMessage || '').trim();
      if (input.picture !== undefined) db.user.picture = cleanProfilePicture(input.picture);
      db.availability.timezone = db.user.timezone;
      applyProfilePreferences(db, input);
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
      let nextDb = databaseProvider === 'supabase'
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
      const actorUserId = nextDb.user.id;
      if (databaseProvider === 'supabase') {
        const invitedWorkspaceId = await activatePendingWorkspaceInvitations(nextDb.user);
        if (invitedWorkspaceId) nextDb = await readSupabaseDb({ userId: invitedWorkspaceId });
        await attachWorkspaceContext(nextDb, actorUserId);
      }
      setSession(res, nextDb.user.id, actorUserId);
      return redirect(res, workspaceRedirect(nextDb.user.id));
    } catch (error) {
      if (error.code === 'account_not_found') return redirect(res, '/signup?error=account_not_found');
      console.error('Google login callback failed:', error.message);
      return redirect(res, '/login?error=google_login_failed');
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

  const connectMatch = url.pathname.match(/^\/api\/integrations\/([^/]+)\/connect$/);
  if (method === 'GET' && connectMatch) {
    const provider = connectMatch[1];
    if (!mergedIntegrations(db).some(item => item.id === provider)) return send(res, 404, { error: 'Integration not found.' });
    if (provider === 'google-calendar' || provider === 'google-meet') {
      return redirect(res, '/api/integrations/google-calendar');
    }
    if (provider === 'openai' || provider === 'claude') {
      return redirect(res, '/?integration_connected=model-provider#ai');
    }
    if (provider === 'wispr-flow') {
      return redirect(res, 'https://wisprflow.ai/');
    }
    if (!integrationConfiguration(provider)) {
      return redirect(res, '/?integration_error=setup-required#integrations');
    }
    if (integrationOAuthMode === 'mock') {
      await saveIntegrationConnection(db, provider, {
        accountId: `mock-${provider}`,
        accountEmail: `${provider}@orbit.test`,
        accessToken: `mock-${provider}-access`,
        refreshToken: `mock-${provider}-refresh`,
        expiresAt: Date.now() + 3600_000,
        scope: 'mock',
        metadata: provider === 'linkedin' ? { displayName: 'LinkedIn Test User' } : {}
      });
      return redirect(res, '/?integration_connected=1#integrations');
    }
    if (provider === 'stripe' && !stripeConnectClientId) {
      return redirect(res, '/?integration_connected=platform#integrations');
    }
    const stateId = crypto.randomUUID();
    oauthStateStore.set(stateId, { flow: `integration-${provider}`, userId: db.user.id, createdAt: new Date().toISOString() });
    setOAuthState(res, stateId, 'integration', `${provider}|${db.user.id}`);
    return redirect(res, integrationConnectUrl(provider, stateId));
  }

  const callbackMatch = url.pathname.match(/^\/api\/integrations\/(zoom|teams|stripe|linkedin)\/callback$/);
  if (method === 'GET' && callbackMatch) {
    const provider = callbackMatch[1];
    try {
      const stateId = url.searchParams.get('state');
      const code = url.searchParams.get('code');
      const memoryState = oauthStateStore.get(stateId);
      const context = oauthStateContext(req, stateId, 'integration');
      const [contextProvider] = context.split('|');
      if (!stateId || !(hasOAuthState(req, stateId, 'integration') || memoryState?.flow === `integration-${provider}`) || (contextProvider && contextProvider !== provider)) {
        throw new Error('Invalid integration OAuth state.');
      }
      if (!code) throw new Error(url.searchParams.get('error_description') || url.searchParams.get('error') || 'Missing authorization code.');
      oauthStateStore.delete(stateId);
      const tokens = await exchangeIntegrationCode(provider, code);
      const accessToken = tokens.access_token;
      const profile = provider === 'zoom'
        ? { accountId: 'me', accountEmail: '', metadata: { displayName: 'Zoom account' } }
        : await integrationProfile(provider, accessToken, tokens);
      await saveIntegrationConnection(db, provider, {
        ...profile,
        accessToken,
        refreshToken: tokens.refresh_token || '',
        expiresAt: Date.now() + Number(tokens.expires_in || 3600) * 1000,
        scope: tokens.scope || ''
      });
      await writeAuditLog(db.user.id, 'integration.connected', 'integration', provider, { account: profile.accountEmail || profile.accountId });
      return redirect(res, '/?integration_connected=1#integrations');
    } catch (error) {
      return redirect(res, `/?integration_error=${encodeURIComponent(error.message)}#integrations`);
    }
  }

  const testMatch = url.pathname.match(/^\/api\/integrations\/([^/]+)\/test$/);
  if (method === 'POST' && testMatch) {
    try {
      const result = await testIntegration(db, testMatch[1]);
      await writeAuditLog(db.user.id, 'integration.tested', 'integration', testMatch[1], result);
      return send(res, 200, result);
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  const testCallMatch = url.pathname.match(/^\/api\/integrations\/(orbit-video|google-meet|teams|zoom)\/test-call$/);
  if (method === 'POST' && testCallMatch) {
    try {
      const room = await createIntegrationTestRoom(db, testCallMatch[1], requestOrigin(req));
      await writeAuditLog(db.user.id, 'integration.test_call_created', 'integration', testCallMatch[1], { meetingId: room.id });
      return send(res, 201, room);
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  const disconnectMatch = url.pathname.match(/^\/api\/integrations\/([^/]+)\/disconnect$/);
  if (method === 'POST' && disconnectMatch) {
    const provider = disconnectMatch[1];
    if (provider === 'google-meet') return send(res, 400, { error: 'Google Meet is managed by the Google Calendar connection.' });
    if (provider === 'google-calendar') {
      db.user.googleCalendarConnected = false;
      db.googleTokens ||= {};
      delete db.googleTokens.calendar;
      if (databaseProvider === 'supabase') {
        await optionalSupabaseRequest('google_calendar_connections', {
          method: 'DELETE',
          query: `?owner_user_id=eq.${db.user.id}`
        });
      }
      await writeDb(db);
    } else {
      await deleteIntegrationConnection(db, provider);
    }
    const nextDb = await readDb({ userId: db.user.id });
    await writeAuditLog(db.user.id, 'integration.disconnected', 'integration', provider);
    return send(res, 200, publicState(nextDb));
  }

  if (method === 'POST' && url.pathname === '/api/integrations/toggle') {
    return send(res, 410, { error: 'Use the provider connection controls instead.' });
  }

  if (method === 'POST' && url.pathname === '/api/team/members') {
    const input = await body(req);
    const email = String(input.email || '').trim().toLowerCase();
    const name = String(input.name || '').trim();
    if (!name || !email.includes('@')) return send(res, 400, { error: 'A name and valid email are required.' });
    db.team = normalizeTeam(db);
    if (db.team.members.some(member => member.email.toLowerCase() === email)) {
      return send(res, 409, { error: 'That person is already on this team.' });
    }
    const member = {
      id: crypto.randomUUID(),
      name,
      email,
      role: input.role === 'Admin' ? 'Admin' : 'Member',
      status: 'invited',
      active: false,
      isOwner: false,
      createdAt: new Date().toISOString()
    };
    const token = crypto.randomBytes(18).toString('hex');
    const invitationId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.team.members.push(member);
    db.team.invitations.push({
      id: invitationId,
      memberId: member.id,
      email,
      status: 'pending',
      createdAt: new Date().toISOString(),
      expiresAt
    });
    if (databaseProvider === 'supabase') {
      await supabaseRequest('workspace_invitations', {
        method: 'POST',
        body: {
          id: invitationId,
          workspace_owner_id: db.user.id,
          email,
          role: member.role === 'Admin' ? 'admin' : 'member',
          token_hash: crypto.createHash('sha256').update(token).digest('hex'),
          expires_at: expiresAt
        }
      });
    }
    const nextDb = await saveTeamState(db);
    const inviteUrl = `${appUrl}/signup?team_invite=${token}`;
    const emailResult = await sendEmail({
      to: email,
      subject: `${db.user.name} invited you to Orbit`,
      html: emailLayout('Join an Orbit team', `
        <p>${escapeEmailHtml(db.user.name)} invited you to join ${escapeEmailHtml(db.team.name)} in Orbit.</p>
        <p>Sign up or log in with ${escapeEmailHtml(email)}. Orbit will add the shared workspace to your account automatically.</p>
        ${emailActionLink('Join workspace', inviteUrl)}
      `)
    });
    await writeAuditLog(db.user.id, 'team.member_invited', 'team_member', member.id, { email });
    return send(res, 201, { ...publicState(nextDb), invitationEmail: emailResult?.error ? 'failed' : emailResult?.skipped ? 'skipped' : 'sent' });
  }

  const teamMemberMatch = url.pathname.match(/^\/api\/team\/members\/([^/]+)$/);
  if (method === 'PATCH' && teamMemberMatch) {
    const input = await body(req);
    db.team = normalizeTeam(db);
    const member = db.team.members.find(item => item.id === teamMemberMatch[1]);
    if (!member) return send(res, 404, { error: 'Team member not found.' });
    if (member.isOwner && input?.active === false) return send(res, 400, { error: 'The workspace owner cannot be deactivated.' });
    if (input.name !== undefined) member.name = String(input.name).trim() || member.name;
    if (input.role !== undefined && !member.isOwner) member.role = input.role === 'Admin' ? 'Admin' : 'Member';
    if (input.active !== undefined && !member.isOwner) {
      member.active = Boolean(input.active);
      member.status = member.active ? 'active' : 'suspended';
    }
    if (databaseProvider === 'supabase' && member.userId) {
      await supabaseRequest('workspace_members', {
        method: 'PATCH',
        query: `?workspace_owner_id=eq.${db.user.id}&member_user_id=eq.${member.userId}`,
        body: {
          role: member.role === 'Admin' ? 'admin' : 'member',
          status: member.active ? 'active' : 'suspended',
          updated_at: new Date().toISOString()
        }
      });
    }
    const nextDb = await saveTeamState(db);
    await writeAuditLog(db.user.id, 'team.member_updated', 'team_member', member.id, { active: member.active, role: member.role });
    return send(res, 200, publicState(nextDb));
  }

  if (method === 'DELETE' && teamMemberMatch) {
    db.team = normalizeTeam(db);
    const member = db.team.members.find(item => item.id === teamMemberMatch[1]);
    if (!member) return send(res, 404, { error: 'Team member not found.' });
    if (member.isOwner) return send(res, 400, { error: 'The workspace owner cannot be removed.' });
    if (databaseProvider === 'supabase') {
      if (member.userId) {
        await supabaseRequest('workspace_members', {
          method: 'DELETE',
          query: `?workspace_owner_id=eq.${db.user.id}&member_user_id=eq.${member.userId}`
        });
      }
      await supabaseRequest('workspace_invitations', {
        method: 'PATCH',
        query: `?workspace_owner_id=eq.${db.user.id}&email=eq.${encodeURIComponent(member.email)}&accepted_at=is.null`,
        body: { revoked_at: new Date().toISOString() }
      });
    }
    db.team.members = db.team.members.filter(item => item.id !== member.id);
    db.team.invitations = db.team.invitations.filter(invite => invite.memberId !== member.id);
    for (const routing of Object.values(db.team.eventRouting)) {
      routing.memberIds = (routing.memberIds || []).filter(id => id !== member.id);
      if (!routing.memberIds.length) {
        routing.mode = 'individual';
        routing.memberIds = [db.user.id];
      }
    }
    const nextDb = await saveTeamState(db);
    await writeAuditLog(db.user.id, 'team.member_removed', 'team_member', member.id, { email: member.email });
    return send(res, 200, publicState(nextDb));
  }

  if (method === 'POST' && url.pathname === '/api/event-types') {
    const input = await body(req);
    if (!input.name || !input.duration) return send(res, 400, { error: 'Name and duration are required' });
    const id = crypto.randomUUID();
    const mode = schedulingMode(input.schedulingMode);
    db.eventTypes.push({
      id,
      name: input.name,
      slug: slugify(input.slug || input.name, 'event'),
      duration: Number(input.duration),
      price: Number(input.price || 0),
      active: input.active === undefined ? true : Boolean(input.active),
      location: input.location || 'Google Meet',
      color: input.color || '#c5f53c',
      eventFormat: eventFormat(input.eventFormat, mode),
      capacity: Math.max(1, Number(input.capacity || 1)),
      description: input.description || '',
      questions: Array.isArray(input.questions) ? input.questions : String(input.questions || '').split('\n').map(q => q.trim()).filter(Boolean)
    });
    db.team = normalizeTeam(db);
    db.team.eventRouting[id] = {
      mode,
      memberIds: Array.isArray(input.memberIds) && input.memberIds.length ? input.memberIds : [db.user.id]
    };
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
          questions: Array.isArray(input.questions) ? input.questions : String(input.questions || '').split('\n').map(q => q.trim()).filter(Boolean),
          event_format: eventFormat(input.eventFormat, mode),
          capacity: Math.max(1, Number(input.capacity || 1))
        }
      });
      nextDb = await readSupabaseDb({ userId: db.user.id });
      nextDb.team = db.team;
      nextDb = await saveTeamState(nextDb);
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
    db.team = normalizeTeam(db);
    if (input.schedulingMode !== undefined || input.memberIds !== undefined) {
      const mode = schedulingMode(input.schedulingMode);
      db.team.eventRouting[id] = {
        mode,
        memberIds: Array.isArray(input.memberIds) && input.memberIds.length ? input.memberIds : [db.user.id]
      };
      ev.eventFormat = eventFormat(input.eventFormat ?? ev.eventFormat, mode);
    }
    if (input.eventFormat !== undefined) ev.eventFormat = eventFormat(input.eventFormat, db.team.eventRouting?.[id]?.mode);
    if (input.capacity !== undefined) ev.capacity = Math.max(1, Number(input.capacity || 1));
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
          event_format: ev.eventFormat || 'one-on-one',
          capacity: Math.max(1, Number(ev.capacity || 1)),
          updated_at: new Date().toISOString()
        }
      });
      nextDb = await readSupabaseDb({ userId: db.user.id });
      nextDb.team = db.team;
      nextDb = await saveTeamState(nextDb);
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
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml'
  };
  const cacheControl = ['.png', '.svg', '.jpg', '.jpeg', '.webp', '.woff2'].includes(ext)
    ? 'public, max-age=31536000, immutable'
    : 'public, max-age=0, must-revalidate';
  try {
    send(res, 200, await readFile(target), types[ext] || 'application/octet-stream', cacheControl);
  } catch {
    if (!ext) {
      return send(res, 200, await readFile(path.join(publicDir, 'index.html')), types['.html'], 'public, max-age=0, must-revalidate');
    }
    send(res, 404, 'Not found', 'text/plain');
  }
}

export async function handler(req, res) {
  const requestId = crypto.randomUUID();
  res.orbitStartedAt = performance.now();
  res.setHeader('X-Request-ID', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  const livekitOrigin = livekitUrl ? livekitUrl.replace(/^ws/, 'http').replace(/\/$/, '') : '';
  res.setHeader('Content-Security-Policy', `default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self' data:; connect-src 'self' ${livekitOrigin} ${livekitOrigin ? livekitOrigin.replace(/^http/, 'ws') : ''}; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`);
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return await statik(req, res, url);
  } catch (error) {
    console.error(`[${requestId}]`, error);
    send(res, 500, { error: 'Orbit encountered an unexpected error.', requestId });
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
