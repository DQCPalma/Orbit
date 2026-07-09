import crypto from 'node:crypto';
import {
  appUrl, stripeSecretKey, stripeConnectClientId, stripeConnectRedirectUri,
  zoomClientId, zoomClientSecret, zoomRedirectUri,
  microsoftIntegrationClientId, microsoftIntegrationClientSecret, microsoftIntegrationTenant, microsoftIntegrationRedirectUri,
  linkedinClientId, linkedinClientSecret, linkedinRedirectUri,
  integrationOAuthMode, openAiApiKey, openAiModel, anthropicApiKey, anthropicModel
} from './config.js';
import { dateTimePartsInZone, zonedDateTimeToUtc } from './time.js';
import { orbitVideoConfigured, createOrbitVideoRoom } from './livekit.js';
import { saveIntegrationConnection } from './data.js';
import { googleCalendarRequest, createGoogleCalendarEvent } from './google.js';

export async function refreshIntegrationAccessToken(db, provider) {
  const connection = db.integrationConnections?.[provider];
  if (!connection?.accessToken) throw new Error(`${provider} is not connected.`);
  if (!connection.expiresAt || connection.expiresAt > Date.now() + 60_000) return connection.accessToken;
  if (!connection.refreshToken) return connection.accessToken;

  let endpoint;
  let credentials;
  let params;
  if (provider === 'zoom') {
    endpoint = 'https://zoom.us/oauth/token';
    credentials = Buffer.from(`${zoomClientId}:${zoomClientSecret}`).toString('base64');
    params = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: connection.refreshToken });
  } else if (provider === 'teams') {
    endpoint = `https://login.microsoftonline.com/${microsoftIntegrationTenant}/oauth2/v2.0/token`;
    params = new URLSearchParams({
      client_id: microsoftIntegrationClientId,
      client_secret: microsoftIntegrationClientSecret,
      grant_type: 'refresh_token',
      refresh_token: connection.refreshToken,
      scope: 'offline_access User.Read OnlineMeetings.ReadWrite'
    });
  } else {
    return connection.accessToken;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(credentials ? { Authorization: `Basic ${credentials}` } : {})
    },
    body: params
  });
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(tokens.error_description || tokens.reason || tokens.error || `${provider} token refresh failed.`);
  connection.accessToken = tokens.access_token;
  connection.refreshToken = tokens.refresh_token || connection.refreshToken;
  connection.expiresAt = Date.now() + Number(tokens.expires_in || 3600) * 1000;
  connection.scope = tokens.scope || connection.scope;
  await saveIntegrationConnection(db, provider, connection);
  return connection.accessToken;
}

export async function createZoomMeeting(db, booking, ev) {
  const accessToken = await refreshIntegrationAccessToken(db, 'zoom');
  const timeZone = db.availability.timezone || db.user.timezone || 'Europe/Lisbon';
  const response = await fetch('https://api.zoom.us/v2/users/me/meetings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: `${ev.name} with ${booking.inviteeName}`,
      type: 2,
      start_time: `${booking.date}T${booking.time}:00`,
      duration: ev.duration,
      timezone: timeZone,
      agenda: ev.description || '',
      settings: {
        join_before_host: false,
        waiting_room: true,
        meeting_authentication: false
      }
    })
  });
  const meeting = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = meeting.message || 'Zoom meeting creation failed.';
    if (/does not contain scopes|invalid scope/i.test(message)) throw new Error('Zoom authorization is missing meeting:write:meeting. Disconnect Zoom in Orbit, confirm that scope in the Zoom app, then connect again.');
    throw new Error(message);
  }
  return { provider: 'zoom', id: String(meeting.id), url: meeting.join_url, hostUrl: meeting.start_url };
}

export async function createTeamsMeeting(db, booking, ev) {
  const accessToken = await refreshIntegrationAccessToken(db, 'teams');
  const timeZone = db.availability.timezone || db.user.timezone || 'Europe/Lisbon';
  const start = zonedDateTimeToUtc(booking.date, booking.time, timeZone);
  const end = new Date(start.getTime() + Number(ev.duration || 30) * 60_000);
  const response = await fetch('https://graph.microsoft.com/v1.0/me/onlineMeetings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      startDateTime: start.toISOString(),
      endDateTime: end.toISOString(),
      subject: `${ev.name} with ${booking.inviteeName}`
    })
  });
  const meeting = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(meeting.error?.message || 'Microsoft Teams meeting creation failed.');
  return { provider: 'teams', id: meeting.id, url: meeting.joinWebUrl };
}

export async function createIntegrationTestRoom(db, provider, origin = appUrl) {
  const id = crypto.randomUUID();
  const start = new Date(Date.now() + 5 * 60_000);
  const end = new Date(start.getTime() + 30 * 60_000);
  if (provider === 'orbit-video') {
    return {
      ...createOrbitVideoRoom({ roomName: `orbit-test-${db.user.id}-${id}`, origin }),
      startDateTime: start.toISOString(),
      endDateTime: end.toISOString()
    };
  }
  if (integrationOAuthMode === 'mock') {
    if (['teams', 'zoom'].includes(provider) && !db.integrationConnections?.[provider]) throw new Error(`${provider === 'zoom' ? 'Zoom' : 'Microsoft Teams'} is not connected.`);
    if (provider === 'google-meet' && !db.user.googleCalendarConnected) throw new Error('Google Calendar is not connected.');
    return {
      provider,
      id: `mock-${id}`,
      url: `https://example.test/${provider}/test/${id}`,
      eventUrl: '',
      startDateTime: start.toISOString(),
      endDateTime: end.toISOString()
    };
  }
  if (provider === 'zoom') {
    const accessToken = await refreshIntegrationAccessToken(db, 'zoom');
    const response = await fetch('https://api.zoom.us/v2/users/me/meetings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: 'Orbit Zoom test room',
        type: 2,
        start_time: start.toISOString(),
        duration: 30,
        timezone: 'UTC',
        agenda: 'Temporary room created from the Orbit Calls integration test.',
        settings: { join_before_host: false, waiting_room: true, meeting_authentication: false }
      })
    });
    const meeting = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = meeting.message || 'Zoom test room creation failed.';
      if (/does not contain scopes|invalid scope/i.test(message)) throw new Error('Zoom authorization is missing meeting:write:meeting. Disconnect Zoom in Orbit, confirm that scope in the Zoom app, then connect again.');
      throw new Error(message);
    }
    return { provider, id: String(meeting.id), url: meeting.start_url || meeting.join_url, attendeeUrl: meeting.join_url || '', eventUrl: '', startDateTime: start.toISOString(), endDateTime: end.toISOString() };
  }
  if (provider === 'teams') {
    const accessToken = await refreshIntegrationAccessToken(db, 'teams');
    const response = await fetch('https://graph.microsoft.com/v1.0/me/onlineMeetings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startDateTime: start.toISOString(),
        endDateTime: end.toISOString(),
        subject: 'Orbit Microsoft Teams test room'
      })
    });
    const meeting = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(meeting.error?.message || 'Microsoft Teams test room creation failed.');
    return { provider, id: meeting.id, url: meeting.joinWebUrl, eventUrl: '', startDateTime: start.toISOString(), endDateTime: end.toISOString() };
  }
  if (provider === 'google-meet') {
    if (!db.user.googleCalendarConnected || !db.googleTokens?.calendar?.accessToken) throw new Error('Google Calendar is not connected.');
    const timeZone = db.availability.timezone || db.user.timezone || 'Europe/Lisbon';
    const localStart = dateTimePartsInZone(start, timeZone);
    const testBooking = {
      id,
      date: localStart.date,
      time: localStart.time,
      inviteeName: db.user.name || 'Orbit host',
      inviteeEmail: db.user.email,
      meetingMethod: 'Google Meet',
      answers: {}
    };
    const testEventType = {
      name: 'Orbit Google Meet test room',
      description: 'Temporary room created from the Orbit Calls integration test.',
      duration: 30
    };
    let event = await createGoogleCalendarEvent(db, testBooking, testEventType, { includeAttendee: false, sendUpdates: 'none' });
    if (!event?.id) throw new Error('Google Calendar did not return the test event. Reconnect Calendar and try again.');
    let url = event.hangoutLink || event.conferenceData?.entryPoints?.find(point => point.entryPointType === 'video')?.uri;
    for (let attempt = 0; !url && event.id && attempt < 4; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 250));
      event = await googleCalendarRequest(db, `/calendars/primary/events/${encodeURIComponent(event.id)}?conferenceDataVersion=1`);
      url = event.hangoutLink || event.conferenceData?.entryPoints?.find(point => point.entryPointType === 'video')?.uri;
      if (event.conferenceData?.createRequest?.status?.statusCode === 'failure') break;
    }
    if (!url) throw new Error('Google created the calendar event but could not generate its Meet room. Confirm that Google Meet is enabled for this account, then reconnect Calendar and retry.');
    return { provider, id: event.id, url, eventUrl: event.htmlLink || '', startDateTime: start.toISOString(), endDateTime: end.toISOString() };
  }
  throw new Error('Test rooms are only available for Orbit Video, Google Meet, Microsoft Teams, and Zoom.');
}

export async function createExternalMeeting(db, booking, ev) {
  if (booking.meetingMethod === 'Orbit Video') {
    return createOrbitVideoRoom({ roomName: `orbit-${db.user.id}-${booking.id}` });
  }
  if (integrationOAuthMode === 'mock' && ['Zoom', 'Microsoft Teams'].includes(booking.meetingMethod)) {
    const provider = booking.meetingMethod === 'Zoom' ? 'zoom' : 'teams';
    if (!db.integrationConnections?.[provider]) throw new Error(`${booking.meetingMethod} is not connected.`);
    return {
      provider,
      id: `mock-${crypto.randomUUID()}`,
      url: `https://example.test/${provider}/${booking.id}`,
      hostUrl: `https://example.test/${provider}/host/${booking.id}`
    };
  }
  if (booking.meetingMethod === 'Zoom') return createZoomMeeting(db, booking, ev);
  if (booking.meetingMethod === 'Microsoft Teams') return createTeamsMeeting(db, booking, ev);
  return null;
}

export function integrationConnectUrl(provider, stateId) {
  if (provider === 'zoom') {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: zoomClientId,
      redirect_uri: zoomRedirectUri,
      scope: 'meeting:write:meeting',
      state: stateId
    });
    return `https://zoom.us/oauth/authorize?${params}`;
  }
  if (provider === 'teams') {
    const params = new URLSearchParams({
      client_id: microsoftIntegrationClientId,
      response_type: 'code',
      redirect_uri: microsoftIntegrationRedirectUri,
      response_mode: 'query',
      scope: 'offline_access User.Read OnlineMeetings.ReadWrite',
      state: stateId
    });
    return `https://login.microsoftonline.com/${microsoftIntegrationTenant}/oauth2/v2.0/authorize?${params}`;
  }
  if (provider === 'stripe') {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: stripeConnectClientId,
      scope: 'read_write',
      redirect_uri: stripeConnectRedirectUri,
      state: stateId
    });
    return `https://connect.stripe.com/oauth/authorize?${params}`;
  }
  if (provider === 'linkedin') {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: linkedinClientId,
      redirect_uri: linkedinRedirectUri,
      state: stateId,
      scope: 'openid profile email'
    });
    return `https://www.linkedin.com/oauth/v2/authorization?${params}`;
  }
  return '';
}

export async function exchangeIntegrationCode(provider, code) {
  let response;
  if (provider === 'zoom') {
    response = await fetch('https://zoom.us/oauth/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${zoomClientId}:${zoomClientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: zoomRedirectUri })
    });
  } else if (provider === 'teams') {
    response = await fetch(`https://login.microsoftonline.com/${microsoftIntegrationTenant}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: microsoftIntegrationClientId,
        client_secret: microsoftIntegrationClientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: microsoftIntegrationRedirectUri,
        scope: 'offline_access User.Read OnlineMeetings.ReadWrite'
      })
    });
  } else if (provider === 'linkedin') {
    response = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: linkedinClientId,
        client_secret: linkedinClientSecret,
        redirect_uri: linkedinRedirectUri
      })
    });
  } else {
    response = await fetch('https://connect.stripe.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_secret: stripeSecretKey,
        code,
        grant_type: 'authorization_code'
      })
    });
  }
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(tokens.error_description || tokens.reason || tokens.error?.message || tokens.error || `${provider} connection failed.`);
  return tokens;
}

export async function integrationProfile(provider, accessToken, tokens = {}) {
  if (provider === 'stripe') {
    return {
      accountId: tokens.stripe_user_id || '',
      accountEmail: '',
      metadata: { livemode: tokens.livemode }
    };
  }
  if (provider === 'linkedin') {
    const response = await fetch('https://api.linkedin.com/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const profile = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(profile.message || profile.error_description || 'LinkedIn profile check failed.');
    return {
      accountId: profile.sub || '',
      accountEmail: profile.email || '',
      metadata: {
        displayName: profile.name || `${profile.given_name || ''} ${profile.family_name || ''}`.trim(),
        picture: profile.picture || '',
        emailVerified: Boolean(profile.email_verified)
      }
    };
  }
  const endpoint = provider === 'zoom'
    ? 'https://api.zoom.us/v2/users/me'
    : 'https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userPrincipalName';
  const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${accessToken}` } });
  const profile = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(profile.message || profile.error?.message || `${provider} profile check failed.`);
  return provider === 'zoom'
    ? { accountId: profile.id, accountEmail: profile.email, metadata: { displayName: `${profile.first_name || ''} ${profile.last_name || ''}`.trim() } }
    : { accountId: profile.id, accountEmail: profile.mail || profile.userPrincipalName, metadata: { displayName: profile.displayName } };
}

export async function testIntegration(db, provider) {
  if (integrationOAuthMode === 'mock') return { ok: true, message: `${provider} mock connection is healthy.` };
  if (provider === 'orbit-video') {
    if (!orbitVideoConfigured()) throw new Error('Add the LiveKit server credentials before testing Orbit Video.');
    return { ok: true, message: 'Orbit Video is ready to create secure branded rooms.' };
  }
  if (provider === 'openai') {
    if (!openAiApiKey) throw new Error('Add OPENAI_API_KEY before testing ChatGPT / OpenAI.');
    return { ok: true, message: `OpenAI model ${openAiModel} is configured for Orbit AI.` };
  }
  if (provider === 'claude') {
    if (!anthropicApiKey) throw new Error('Add ANTHROPIC_API_KEY before testing Claude.');
    return { ok: true, message: `Claude model ${anthropicModel} is configured for Orbit AI.` };
  }
  if (provider === 'wispr-flow') return { ok: true, message: 'Wispr Flow is ready as a voice input companion for Orbit AI.' };
  if (provider === 'google-calendar' || provider === 'google-meet') {
    const calendar = await googleCalendarRequest(db, '/calendars/primary?fields=id,summary');
    return { ok: true, message: `${calendar.summary || 'Google Calendar'} is available.` };
  }
  if (provider === 'stripe') {
    if (!stripeSecretKey) throw new Error('Add STRIPE_SECRET_KEY before testing Stripe.');
    const connection = db.integrationConnections?.stripe;
    const response = await fetch('https://api.stripe.com/v1/account', {
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        ...(connection?.accountId ? { 'Stripe-Account': connection.accountId } : {})
      }
    });
    const account = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(account.error?.message || 'Stripe account check failed.');
    return { ok: true, message: `Stripe account ${account.email || account.id} is ready.` };
  }
  if (provider === 'zoom') {
    await refreshIntegrationAccessToken(db, provider);
    const connection = db.integrationConnections[provider];
    connection.lastTestedAt = new Date().toISOString();
    await saveIntegrationConnection(db, provider, connection);
    return { ok: true, message: 'Zoom authorization is ready. Create a test room to verify meeting creation.' };
  }
  const accessToken = await refreshIntegrationAccessToken(db, provider);
  const profile = await integrationProfile(provider, accessToken);
  const connection = db.integrationConnections[provider];
  connection.lastTestedAt = new Date().toISOString();
  await saveIntegrationConnection(db, provider, connection);
  return { ok: true, message: `${profile.accountEmail || profile.accountId} is ready.` };
}
