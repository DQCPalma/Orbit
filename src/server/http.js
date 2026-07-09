import { appUrl } from './config.js';

const requestWindows = new Map();

export function send(res, status, body, type = 'application/json', cacheControl = 'no-store') {
  if (res.orbitStartedAt && !res.headersSent) {
    res.setHeader('Server-Timing', `app;dur=${(performance.now() - res.orbitStartedAt).toFixed(1)}`);
  }
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': cacheControl });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
  return true;
}

export function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
  return true;
}

export function appRedirect(hash, params = {}) {
  const qs = new URLSearchParams(params);
  return `/${hash ? `#${hash}` : ''}${qs.size ? `?${qs}` : ''}`;
}

export function workspaceRedirect(_userId, hash = 'home') {
  return `/#${hash}`;
}

export async function rawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

export async function body(req) {
  const raw = await rawBody(req);
  return raw ? JSON.parse(raw) : {};
}

export function requestIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
}

export function allowRequest(req, bucket, limit, windowMs = 60_000) {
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

export function requestOrigin(req) {
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  const protocol = String(req?.headers?.['x-forwarded-proto'] || (process.env.VERCEL ? 'https' : 'http')).split(',')[0].trim();
  return /^[a-z0-9.-]+(?::\d+)?$/i.test(host) && /^(https?|wss?)$/.test(protocol) ? `${protocol}://${host}` : appUrl;
}
