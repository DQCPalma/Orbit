import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { coordinate, MemoryService, resolveTemporalIntent, completionMessage } from './orbit-core/src/index.js';
import { buildCalendarContext } from './orbit-core/src/context/calendar-context.js';

import {
  publicDir, dataDir, dbPath, supportRequestsPath,
  port, googleClientId, googleClientSecret, googleAuthRedirectUri, googleCalendarRedirectUri, googleOAuthMode,
  databaseProvider, supabaseUrl, supabaseServiceRoleKey, supabaseAnonKey,
  sessionSecret, tokenEncryptionSecret,
  resendApiKey, emailFrom, resendVerifiedDomain, supportEmail,
  cronSecret, reminderCronSchedule,
  productionHost, appUrl,
  stripeSecretKey, stripeWebhookSecret, stripeConnectClientId, stripeConnectRedirectUri,
  zoomClientId, zoomClientSecret, zoomRedirectUri,
  microsoftIntegrationClientId, microsoftIntegrationClientSecret, microsoftIntegrationTenant, microsoftIntegrationRedirectUri,
  linkedinClientId, linkedinClientSecret, linkedinRedirectUri,
  integrationOAuthMode,
  openAiApiKey, openAiModel, anthropicApiKey, anthropicModel,
  livekitUrl, livekitApiKey, livekitApiSecret,
  webauthnRpId, webauthnOrigin,
  microsoftAuthEnabled, appleAuthEnabled, enterpriseSsoEnabled, productionRuntime
} from './src/server/config.js';
import { profileLanguages, defaultSettings, seed } from './src/server/seed.js';
import { supabaseRequest, optionalSupabaseRequest, supabaseAuthRequest } from './src/server/supabase.js';
import {
  parseCookies, signValue, signedJsonToken, verifySignedJsonToken,
  encryptToken, decryptToken, packCookie, unpackCookie,
  sessionUserId, sessionActorId, requestUserId,
  setCookie, setSession, clearSession, setSupabaseAuthSession, supabaseAccessToken,
  setOAuthState, hasOAuthState, oauthStateContext,
  setWebAuthnChallenge, webAuthnChallenge
} from './src/server/session.js';
import { orbitVideoConfigured, createLiveKitAccessToken, createOrbitVideoRoom } from './src/server/livekit.js';
import {
  minutes, hhmm, addDays, addMinutesToTime, dayMinutesFromDateTime, formatBookingDateTime,
  localCalendarPart, clockMinutes, clockValue, dateTimePartsInZone, zonedDateTimeToUtc
} from './src/server/time.js';
import {
  escapeEmailHtml, emailLayout, emailSummary, emailActionLink, emailDeliveryState,
  applyBookingEmailStatus, bookingManageToken, publicBookingManageLink, bookingResponseLines,
  sendEmail, sendBookingEmails, sendBookingUpdateEmails, sendBookingReminder
} from './src/server/email.js';
import { isUuid, cents, slugify, schedulingMode, eventFormat, deepMerge, normalizeSettings } from './src/server/util.js';
import {
  send, redirect, appRedirect, workspaceRedirect, rawBody, body,
  requestIp, allowRequest, requestOrigin
} from './src/server/http.js';
import {
  verifyStripeSignature, stripeCheckoutEnabled, stripeCurrency,
  createStripeCheckoutSession, recordStripeCheckout, recordStripePayment, stripeAccountReadiness
} from './src/server/stripe.js';
import {
  readDb, writeDb, normalizeContacts, accountExport, deleteAccount, saveSupportRequest,
  completeSupabaseAuthentication, workspaceAccess, workspaceCatalog, attachWorkspaceContext,
  activatePendingWorkspaceInvitations, readPasskeys, savePasskey, updatePasskeyCounter,
  findPasskey, passkeyField, saveIntegrationConnection, deleteIntegrationConnection,
  integrationConfiguration, mergedIntegrations, decorateIntegrations,
  aiUsagePublic, assertAiUsageAvailable, recordAiUsage, normalizeTeam, saveTeamState,
  writeWorkspaceSettings, writeLegacySettingsMirror, writeAuditLog,
  cleanProfilePicture, cleanLinkedInUrl, applyProfilePreferences, updateSupabaseProfile,
  saveOnboarding, findOrCreateSupabaseGoogleUser, readSupabaseDb
} from './src/server/data.js';
import {
  ensureOAuthStore, refreshGoogleAccessToken, googleFreeBusyContext, googleCalendarRequest,
  googleBusyIntervals, createGoogleCalendarEvent, googleAuthUrl, exchangeGoogleCode
} from './src/server/google.js';
import {
  refreshIntegrationAccessToken, createZoomMeeting, createTeamsMeeting,
  createIntegrationTestRoom, createExternalMeeting, integrationConnectUrl,
  exchangeIntegrationCode, integrationProfile, testIntegration
} from './src/server/meetings.js';
import { sanitizeAiMessages, orbitAiChat } from './src/server/ai.js';
import { resendSenderReadiness, productionReadiness } from './src/server/readiness.js';
import {
  availableSlots, assignTeamMember, createBooking, publicState, publicBookingState, runBookingReminders
} from './src/server/scheduling.js';
import {
  orbitTodayContext, coordinationMemoryInsights, coordinationEventTitle,
  coordinationAttendees, executeCoordinationCalendarAction
} from './src/server/coordination.js';

export { encryptToken, decryptToken };

const oauthStateStore = new Map();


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
