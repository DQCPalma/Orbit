import crypto from 'node:crypto';
import { appUrl, livekitUrl, livekitApiKey, livekitApiSecret } from './config.js';
import { signedJsonToken } from './session.js';

export function orbitVideoConfigured() {
  return Boolean(livekitUrl && livekitApiKey && livekitApiSecret);
}

export function createLiveKitAccessToken({ room, identity, name, canPublish = true }) {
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

export function createOrbitVideoRoom({ roomName, expiresInSeconds = 60 * 60 * 24 * 30, origin = appUrl }) {
  if (!orbitVideoConfigured()) throw new Error('Orbit Video is not configured. Add LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET in Vercel.');
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const inviteToken = signedJsonToken({ room: roomName, exp, purpose: 'orbit-video-room' });
  return {
    provider: 'orbit-video',
    id: roomName,
    url: `${String(origin || appUrl).replace(/\/$/, '')}/room.html?room=${encodeURIComponent(roomName)}&invite=${encodeURIComponent(inviteToken)}`
  };
}
