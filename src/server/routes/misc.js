import crypto from 'node:crypto';
import {
  googleClientId, googleClientSecret, databaseProvider,
  resendApiKey, supportEmail, cronSecret, stripeSecretKey, livekitUrl
} from '../config.js';
import { seed } from '../seed.js';
import { verifySignedJsonToken } from '../session.js';
import { escapeEmailHtml, emailLayout, emailSummary, emailDeliveryState, sendEmail } from '../email.js';
import { createLiveKitAccessToken } from '../livekit.js';
import { writeDb, saveSupportRequest } from '../data.js';
import { send, body, allowRequest } from '../http.js';
import { orbitAiChat } from '../ai.js';
import { resendSenderReadiness, productionReadiness } from '../readiness.js';
import { publicState, runBookingReminders } from '../scheduling.js';

export async function miscRoutes(ctx) {
  const { req, res, url, method, db, userId, actorUserId } = ctx;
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
  
    if (await orbitCoreRoutes({ req, res, url, method, db, userId, actorUserId })) return;
  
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
  
    if (await paymentsRoutes({ req, res, url, method, db, userId, actorUserId })) return;
  
    if (method === 'POST' && url.pathname === '/api/dev/reset') {
      if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
        return send(res, 403, { error: 'Dev reset is disabled in production.' });
      }
      return send(res, 200, publicState(await writeDb(JSON.parse(JSON.stringify(seed)))));
    }
  
    if (await publicRoutes({ req, res, url, method, db, userId, actorUserId })) return;
  
    if (await authRoutes({ req, res, url, method, db, userId, actorUserId })) return;
  
    if (method === 'POST' && url.pathname === '/api/ai/chat') {
      try {
        return send(res, 200, await orbitAiChat(db, await body(req)));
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
  
}
