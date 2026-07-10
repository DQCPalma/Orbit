import {
  googleClientId, googleClientSecret, googleAuthRedirectUri, googleCalendarRedirectUri, googleOAuthMode,
  databaseProvider, supabaseUrl, supabaseServiceRoleKey, appUrl,
  webauthnRpId, webauthnOrigin, microsoftAuthEnabled, appleAuthEnabled, enterpriseSsoEnabled
} from '../config.js';
import {
  packCookie, setCookie, setSession, clearSession, setSupabaseAuthSession, supabaseAccessToken,
  setOAuthState, hasOAuthState, oauthStateContext, setWebAuthnChallenge, webAuthnChallenge,
  oauthStateStore, signedJsonToken, verifySignedJsonToken
} from '../session.js';
import { supabaseRequest, optionalSupabaseRequest, supabaseAuthRequest } from '../supabase.js';
import {
  readDb, writeDb, completeSupabaseAuthentication, attachWorkspaceContext,
  activatePendingWorkspaceInvitations, readPasskeys, savePasskey, updatePasskeyCounter,
  findPasskey, passkeyField, findOrCreateSupabaseGoogleUser, readSupabaseDb
} from '../data.js';
import { send, redirect, workspaceRedirect, body } from '../http.js';
import { googleAuthUrl, exchangeGoogleCode } from '../google.js';
import { publicState } from '../scheduling.js';

function googleLoginErrorCode(error) {
  const message = String(error?.message || '').toLowerCase();
  const code = String(error?.code || '');
  if (message.includes('oauth state')) return 'google_login_expired';
  if (message.includes('google_client_secret') || message.includes('redirect_uri_mismatch') || message.includes('invalid_grant')) {
    return 'google_login_setup';
  }
  if (['42P01', 'PGRST205', '42703'].includes(code) || message.includes('relation') || message.includes('column')) {
    return 'google_login_schema';
  }
  return 'google_login_failed';
}

export async function authRoutes(ctx) {
  const { req, res, url, method } = ctx;
  let { db, userId, actorUserId } = ctx;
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
  
    if (method === 'GET' && url.pathname === '/api/auth/google') {
      const intent = url.searchParams.get('intent') === 'signup' ? 'signup' : 'login';
      if (googleOAuthMode === 'mock') {
        db ||= await readDb(userId ? { userId } : {});
        db.user.googleLoggedIn = true;
        setSession(res, db.user.id);
        return redirect(res, workspaceRedirect(db.user.id));
      }
      const stateId = signedJsonToken({
        purpose: 'google-login',
        intent,
        exp: Math.floor(Date.now() / 1000) + 10 * 60
      });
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
        const signedState = verifySignedJsonToken(stateId);
        const memoryState = oauthStateStore.get(stateId);
        const validSignedState = signedState?.purpose === 'google-login';
        if (!stateId || !(validSignedState || hasOAuthState(req, stateId, 'login') || memoryState?.flow === 'login')) throw new Error('Invalid OAuth state.');
        if (!code) throw new Error(url.searchParams.get('error') || 'Missing Google authorization code.');
        const intent = signedState?.intent || oauthStateContext(req, stateId, 'login') || memoryState?.intent || 'login';
        oauthStateStore.delete(stateId);
        const { tokens, profile } = await exchangeGoogleCode({ code, redirectUri: googleAuthRedirectUri });
        // Google verifies the email, so "Continue with Google" is create-or-login:
        // a first-time visitor is provisioned and lands in onboarding, never bounced.
        // (intent is retained for analytics but no longer gates account creation.)
        let nextDb = databaseProvider === 'supabase'
          ? await findOrCreateSupabaseGoogleUser(profile, { tokens, createIfMissing: true })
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
        console.error('Google login callback failed:', error);
        const reason = encodeURIComponent(String(error?.message || 'Unknown error').slice(0, 200));
        return redirect(res, `/login?error=${googleLoginErrorCode(error)}&reason=${reason}`);
      }
    }
  
    if (method === 'POST' && url.pathname === '/api/auth/google') {
      db ||= await readDb(userId ? { userId } : {});
      db.user.googleLoggedIn = true;
      setSession(res, db.user.id);
      return send(res, 200, publicState(await writeDb(db)));
    }
  
}
