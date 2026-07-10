import {
  googleClientId, googleClientSecret, googleAuthRedirectUri,
  databaseProvider, supabaseUrl, supabaseServiceRoleKey,
  resendApiKey, emailFrom, resendVerifiedDomain, supportEmail,
  cronSecret, reminderCronSchedule, appUrl, stripeWebhookSecret, productionRuntime
} from './config.js';
import { optionalSupabaseRequest } from './supabase.js';
import { stripeAccountReadiness } from './stripe.js';

export function secretIsStrong(value) {
  return typeof value === 'string' && value.length >= 32 && !/replace|example|changeme|local-dev/i.test(value);
}

export function emailAddressFromSender(sender = '') {
  return String(sender).match(/<([^>]+)>/)?.[1] || String(sender).trim();
}

export async function resendSenderReadiness() {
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

export const productionTableRequirements = {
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
  user_passkeys: 'id,owner_user_id,credential_id,public_key',
  coordinations: 'id,owner_user_id,status,decisions,participants',
  coordination_relations: 'id,owner_user_id,participant_email,weekday_counts,total'
};

export async function productionReadiness() {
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
