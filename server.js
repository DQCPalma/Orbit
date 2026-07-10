import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

import { publicDir, port, databaseProvider, livekitUrl } from './src/server/config.js';
import { sessionActorId, requestUserId, clearSession } from './src/server/session.js';
import { isUuid } from './src/server/util.js';
import { send, allowRequest } from './src/server/http.js';
import { readDb, attachWorkspaceContext } from './src/server/data.js';
import { orbitCoreRoutes } from './src/server/routes/orbit-core.js';
import { publicRoutes } from './src/server/routes/public.js';
import { paymentsRoutes } from './src/server/routes/payments.js';
import { authRoutes } from './src/server/routes/auth.js';
import { integrationsRoutes } from './src/server/routes/integrations.js';
import { miscRoutes } from './src/server/routes/misc.js';
import { coordinationsRoutes } from './src/server/routes/coordinations.js';
import { workspaceRoutes } from './src/server/routes/workspace.js';

// encryptToken/decryptToken are re-exported for the E2E token contract.
export { encryptToken, decryptToken } from './src/server/session.js';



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
    url.pathname === '/api/auth/google' ||
    url.pathname === '/api/auth/google/callback' ||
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

  if (await orbitCoreRoutes({ req, res, url, method, db, userId, actorUserId })) return;

  if (await publicRoutes({ req, res, url, method, db, userId, actorUserId })) return;

  if (await authRoutes({ req, res, url, method, db, userId, actorUserId })) return;

  if (await paymentsRoutes({ req, res, url, method, db, userId, actorUserId })) return;

  if (await miscRoutes({ req, res, url, method, db, userId, actorUserId })) return;


  if (await integrationsRoutes({ req, res, url, method, db, userId, actorUserId })) return;

  if (await coordinationsRoutes({ req, res, url, method, db, userId, actorUserId })) return;

  if (await workspaceRoutes({ req, res, url, method, db, userId, actorUserId })) return;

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
