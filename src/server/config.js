import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const publicDir = path.join(rootDir, 'public');
export const dataDir = path.join(rootDir, 'data');
export const dbPath = path.join(dataDir, 'db.json');
export const supportRequestsPath = path.join(dataDir, 'support-requests.json');

function loadDotEnv() {
  const envPath = path.join(rootDir, '.env');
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

export const port = Number(process.env.PORT || 4173);
export const googleClientId = process.env.GOOGLE_CLIENT_ID || '912542276422-6rae315162q9jv937brood4q8b4bl9nq.apps.googleusercontent.com';
export const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
export const googleAuthRedirectUri = process.env.GOOGLE_AUTH_REDIRECT_URI || `http://127.0.0.1:${port}/api/auth/google/callback`;
export const googleCalendarRedirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI || `http://127.0.0.1:${port}/api/integrations/google-calendar/callback`;
export const googleOAuthMode = process.env.GOOGLE_OAUTH_MODE || 'real';
export const databaseProvider = process.env.DATABASE_PROVIDER || 'json';
export const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
export const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
export const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';
export const sessionSecret = process.env.ORBIT_SESSION_SECRET || googleClientSecret || supabaseServiceRoleKey || 'orbit-local-dev-secret';
export const tokenEncryptionSecret = process.env.TOKEN_ENCRYPTION_KEY || sessionSecret;
export const resendApiKey = process.env.RESEND_API_KEY || '';
export const emailFrom = process.env.EMAIL_FROM || 'Orbit <onboarding@resend.dev>';
export const resendVerifiedDomain = String(process.env.RESEND_VERIFIED_DOMAIN || '').trim().toLowerCase();
export const supportEmail = process.env.SUPPORT_EMAIL || process.env.EMAIL_FROM || '';
export const cronSecret = process.env.CRON_SECRET || '';
export const reminderCronSchedule = process.env.REMINDER_CRON_SCHEDULE || '0 8 * * *';
export const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || '';
export const appUrl = (process.env.PUBLIC_APP_URL || process.env.APP_URL || (productionHost ? `https://${productionHost}` : `http://127.0.0.1:${port}`)).replace(/\/$/, '');
export const googleCoordinationRedirectUri = process.env.GOOGLE_COORDINATION_REDIRECT_URI || `${appUrl}/api/public/coordination/google/callback`;
export const stripeSecretKey = process.env.STRIPE_SECRET_KEY || '';
export const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
export const stripeConnectClientId = process.env.STRIPE_CONNECT_CLIENT_ID || '';
export const stripeConnectRedirectUri = process.env.STRIPE_CONNECT_REDIRECT_URI || `${appUrl}/api/integrations/stripe/callback`;
export const zoomClientId = process.env.ZOOM_CLIENT_ID || '';
export const zoomClientSecret = process.env.ZOOM_CLIENT_SECRET || '';
export const zoomRedirectUri = process.env.ZOOM_REDIRECT_URI || `${appUrl}/api/integrations/zoom/callback`;
export const microsoftIntegrationClientId = process.env.MICROSOFT_INTEGRATION_CLIENT_ID || '';
export const microsoftIntegrationClientSecret = process.env.MICROSOFT_INTEGRATION_CLIENT_SECRET || '';
export const microsoftIntegrationTenant = process.env.MICROSOFT_INTEGRATION_TENANT || 'common';
export const microsoftIntegrationRedirectUri = process.env.MICROSOFT_INTEGRATION_REDIRECT_URI || `${appUrl}/api/integrations/teams/callback`;
export const linkedinClientId = process.env.LINKEDIN_CLIENT_ID || '';
export const linkedinClientSecret = process.env.LINKEDIN_CLIENT_SECRET || '';
export const linkedinRedirectUri = process.env.LINKEDIN_REDIRECT_URI || `${appUrl}/api/integrations/linkedin/callback`;
export const integrationOAuthMode = process.env.INTEGRATION_OAUTH_MODE || 'real';
export const openAiApiKey = process.env.OPENAI_API_KEY || '';
export const openAiModel = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
export const anthropicApiKey = process.env.ANTHROPIC_API_KEY || '';
export const anthropicModel = process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-latest';
export const livekitUrl = String(process.env.LIVEKIT_URL || '').trim().replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:').replace(/\/$/, '');
export const livekitApiKey = process.env.LIVEKIT_API_KEY || '';
export const livekitApiSecret = process.env.LIVEKIT_API_SECRET || '';
export const webauthnRpId = process.env.WEBAUTHN_RP_ID || new URL(appUrl).hostname;
export const webauthnOrigin = process.env.WEBAUTHN_ORIGIN || appUrl;
export const microsoftAuthEnabled = process.env.MICROSOFT_AUTH_ENABLED === 'true';
export const appleAuthEnabled = process.env.APPLE_AUTH_ENABLED === 'true';
export const enterpriseSsoEnabled = process.env.ENTERPRISE_SSO_ENABLED === 'true';
export const productionRuntime = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');
