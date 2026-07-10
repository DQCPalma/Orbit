import crypto from 'node:crypto';
import {
  googleCalendarRedirectUri, googleOAuthMode, databaseProvider,
  stripeConnectClientId, integrationOAuthMode
} from '../config.js';
import { setSession, setOAuthState, hasOAuthState, oauthStateContext, oauthStateStore } from '../session.js';
import { optionalSupabaseRequest } from '../supabase.js';
import {
  readDb, writeDb, saveIntegrationConnection, deleteIntegrationConnection,
  integrationConfiguration, mergedIntegrations, writeAuditLog, findOrCreateSupabaseGoogleUser
} from '../data.js';
import { send, redirect, workspaceRedirect, requestOrigin } from '../http.js';
import { googleAuthUrl, exchangeGoogleCode } from '../google.js';
import {
  createIntegrationTestRoom, integrationConnectUrl, exchangeIntegrationCode,
  integrationProfile, testIntegration
} from '../meetings.js';
import { publicState } from '../scheduling.js';

export async function integrationsRoutes(ctx) {
  const { req, res, url, method, db, userId, actorUserId } = ctx;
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
  
}
