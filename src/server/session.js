import crypto from 'node:crypto';
import { sessionSecret, tokenEncryptionSecret } from './config.js';

export function parseCookies(req) {
  return Object.fromEntries(String(req.headers.cookie || '')
    .split(';')
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const index = part.indexOf('=');
      return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
    }));
}

export function signValue(value) {
  return crypto.createHmac('sha256', sessionSecret).update(value).digest('base64url');
}

export function signedJsonToken(payload, secret = sessionSecret) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySignedJsonToken(token, secret = sessionSecret) {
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

export function packCookie(value) {
  return `${value}.${signValue(value)}`;
}

export function unpackCookie(value) {
  const [payload, signature] = String(value || '').split('.');
  if (!payload || !signature) return null;
  const expected = signValue(payload);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  return payload;
}

export function sessionUserId(req) {
  return unpackCookie(parseCookies(req).orbit_session);
}

export function sessionActorId(req) {
  return unpackCookie(parseCookies(req).orbit_actor) || sessionUserId(req);
}

export function requestUserId(req) {
  return sessionUserId(req);
}

export function setCookie(res, name, value, options = {}) {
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

export function setSession(res, userId, actorUserId = userId) {
  setCookie(res, 'orbit_session', packCookie(userId));
  setCookie(res, 'orbit_actor', packCookie(actorUserId));
}

export function clearSession(res) {
  setCookie(res, 'orbit_session', '', { maxAge: 0 });
  setCookie(res, 'orbit_actor', '', { maxAge: 0 });
  setCookie(res, 'orbit_auth_access', '', { maxAge: 0 });
  setCookie(res, 'orbit_auth_refresh', '', { maxAge: 0 });
}

export function setSupabaseAuthSession(res, session = {}) {
  if (session.access_token) {
    setCookie(res, 'orbit_auth_access', encryptToken(session.access_token), { maxAge: Number(session.expires_in || 3600) });
  }
  if (session.refresh_token) {
    setCookie(res, 'orbit_auth_refresh', encryptToken(session.refresh_token), { maxAge: 60 * 60 * 24 * 90 });
  }
}

export function supabaseAccessToken(req) {
  try {
    return decryptToken(parseCookies(req).orbit_auth_access);
  } catch {
    return '';
  }
}

export function setOAuthState(res, stateId, flow, context = '') {
  setCookie(res, 'orbit_oauth_state', packCookie(`${stateId}:${flow}:${context}`), { maxAge: 600 });
}

export function hasOAuthState(req, stateId, flow) {
  const value = unpackCookie(parseCookies(req).orbit_oauth_state);
  return value === `${stateId}:${flow}` || value?.startsWith(`${stateId}:${flow}:`);
}

export function oauthStateContext(req, stateId, flow) {
  const value = unpackCookie(parseCookies(req).orbit_oauth_state);
  if (!value?.startsWith(`${stateId}:${flow}:`)) return '';
  return value.slice(`${stateId}:${flow}:`.length);
}

export function setWebAuthnChallenge(res, payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  setCookie(res, 'orbit_webauthn_challenge', packCookie(encoded), { maxAge: 300 });
}

export function webAuthnChallenge(req) {
  const encoded = unpackCookie(parseCookies(req).orbit_webauthn_challenge);
  if (!encoded) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export const oauthStateStore = new Map();
