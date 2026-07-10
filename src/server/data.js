import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import crypto from 'node:crypto';
import {
  dataDir, dbPath, supportRequestsPath,
  googleClientId, googleClientSecret, googleOAuthMode, databaseProvider,
  stripeSecretKey, stripeConnectClientId,
  zoomClientId, zoomClientSecret,
  microsoftIntegrationClientId, microsoftIntegrationClientSecret,
  linkedinClientId, linkedinClientSecret,
  integrationOAuthMode, openAiApiKey, anthropicApiKey,
  livekitUrl, livekitApiKey, livekitApiSecret
} from './config.js';
import { profileLanguages, defaultSettings, seed } from './seed.js';
import { isUuid, cents, slugify, eventFormat, normalizeSettings } from './util.js';
import { encryptToken, decryptToken, setSession, setSupabaseAuthSession, oauthStateStore } from './session.js';
import { supabaseRequest, optionalSupabaseRequest, supabaseAuthRequest } from './supabase.js';

let bookingMeetingColumnsAvailable;

function isSupabaseSchemaDrift(error) {
  const message = String(error?.message || '').toLowerCase();
  return ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(String(error?.code || '')) ||
    message.includes('could not find') ||
    message.includes('relation') ||
    message.includes('column');
}

export async function ensureDb() {
  await mkdir(dataDir, { recursive: true });
  if (!existsSync(dbPath)) await writeFile(dbPath, JSON.stringify(seed, null, 2));
}

export async function readDb(options = {}) {
  if (databaseProvider === 'supabase') return readSupabaseDb(options);
  await ensureDb();
  const db = JSON.parse(await readFile(dbPath, 'utf8'));
  db.customers ||= [];
  db.integrationConnections ||= {};
  db.team = normalizeTeam(db);
  return db;
}

export async function writeDb(db) {
  if (databaseProvider === 'supabase') return writeSupabaseDb(db);
  const serialized = JSON.stringify(db, null, 2);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await writeFile(dbPath, serialized);
      break;
    } catch (error) {
      if (error.code !== 'EBUSY' || attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 120 * (attempt + 1)));
    }
  }
  return db;
}

export function normalizeContacts(db) {
  const contacts = new Map();
  const eventTypes = new Map((db.eventTypes || []).map(event => [event.id, event]));
  const upsert = (email, details = {}) => {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail) return null;
    const current = contacts.get(normalizedEmail) || {
      id: details.id || normalizedEmail,
      name: details.name || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      phone: '',
      notes: '',
      linkedinUrl: '',
      bookingCount: 0,
      upcomingCount: 0,
      canceledCount: 0,
      totalRevenue: 0,
      lastBookingAt: '',
      nextBookingAt: '',
      createdAt: '',
      updatedAt: ''
    };
    contacts.set(normalizedEmail, {
      ...current,
      ...Object.fromEntries(Object.entries(details).filter(([, value]) => value !== undefined && value !== null && value !== '')),
      email: normalizedEmail
    });
    return contacts.get(normalizedEmail);
  };

  for (const customer of db.customers || []) {
    upsert(customer.email, {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      notes: customer.notes,
      linkedinUrl: customer.linkedinUrl || customer.linkedin_url,
      createdAt: customer.createdAt || customer.created_at,
      updatedAt: customer.updatedAt || customer.updated_at
    });
  }

  const now = new Date();
  for (const booking of db.bookings || []) {
    const contact = upsert(booking.inviteeEmail, {
      name: booking.inviteeName,
      phone: booking.answers?.phone,
      linkedinUrl: booking.answers?.linkedinUrl
    });
    if (!contact) continue;
    if (!contact.notes && booking.answers?.notes) contact.notes = booking.answers.notes;
    const event = eventTypes.get(booking.eventTypeId) || {};
    const when = `${booking.date || ''}T${booking.time || '00:00'}:00`;
    const isUpcoming = booking.status === 'upcoming' && new Date(when) >= now;
    contact.bookingCount += 1;
    contact.upcomingCount += isUpcoming ? 1 : 0;
    contact.canceledCount += booking.status === 'canceled' ? 1 : 0;
    if (booking.status !== 'canceled') contact.totalRevenue += Number(event.price || 0);
    if (!contact.lastBookingAt || when > contact.lastBookingAt) contact.lastBookingAt = when;
    if (isUpcoming && (!contact.nextBookingAt || when < contact.nextBookingAt)) contact.nextBookingAt = when;
    if (!contact.updatedAt || booking.createdAt > contact.updatedAt) contact.updatedAt = booking.createdAt;
  }

  return [...contacts.values()]
    .map(contact => ({
      ...contact,
      totalRevenue: Number(contact.totalRevenue || 0)
    }))
    .sort((a, b) => String(b.updatedAt || b.lastBookingAt || '').localeCompare(String(a.updatedAt || a.lastBookingAt || '')));
}

export function accountExport(db) {
  return {
    exportedAt: new Date().toISOString(),
    product: 'Orbit',
    formatVersion: 1,
    profile: {
      name: db.user.name,
      email: db.user.email,
      title: db.user.title,
      slug: db.user.slug,
      timezone: db.user.timezone,
      createdAccountId: db.user.id
    },
    eventTypes: db.eventTypes,
    availability: db.availability,
    bookings: db.bookings,
    contacts: normalizeContacts(db),
    team: db.team,
    settings: db.settings,
    integrations: db.integrations.map(item => ({
      id: item.id,
      name: item.name,
      category: item.category,
      connected: Boolean(item.connected)
    }))
  };
}

export async function deleteAccount(db) {
  if (databaseProvider === 'supabase') {
    const authUserId = db.user.authUserId;
    await supabaseRequest('orbit_users', { method: 'DELETE', query: `?id=eq.${db.user.id}` });
    if (authUserId) {
      await supabaseAuthRequest(`admin/users/${authUserId}`, { method: 'DELETE' }).catch(error => {
        console.error('Supabase Auth account cleanup failed:', error.message);
      });
    }
    return;
  }
  await writeFile(dbPath, JSON.stringify(seed, null, 2));
}

export async function saveSupportRequest(entry) {
  await mkdir(dataDir, { recursive: true });
  let requests = [];
  if (existsSync(supportRequestsPath)) {
    requests = JSON.parse(await readFile(supportRequestsPath, 'utf8'));
  }
  requests.push(entry);
  await writeFile(supportRequestsPath, JSON.stringify(requests.slice(-250), null, 2));
}


export function authProviderName(identity = {}) {
  return identity.provider || identity.identity_data?.provider || 'email';
}

export async function workspaceForSupabaseAuthUser(authUser, { createIfMissing = false, provider = 'email' } = {}) {
  if (!authUser?.id || !authUser.email) throw new Error('The authentication provider did not return a valid user.');
  let user = (await supabaseRequest('orbit_users', {
    query: `?auth_user_id=eq.${authUser.id}&select=*&limit=1`
  }))[0];
  if (!user) {
    user = (await supabaseRequest('orbit_users', {
      query: `?email=eq.${encodeURIComponent(String(authUser.email).toLowerCase())}&select=*&limit=1`
    }))[0];
  }
  if (!user && !createIfMissing) {
    const error = new Error('No Orbit account exists for this address. Sign up first.');
    error.code = 'account_not_found';
    throw error;
  }
  const profile = authUser.user_metadata || {};
  if (!user) {
    [user] = await supabaseRequest('orbit_users', {
      method: 'POST',
      query: '?select=*',
      body: {
        auth_user_id: authUser.id,
        email: String(authUser.email).toLowerCase(),
        name: profile.full_name || profile.name || String(authUser.email).split('@')[0],
        title: 'Scheduling host',
        slug: await uniqueUserSlug(profile.full_name || profile.name || String(authUser.email).split('@')[0]),
        timezone: seed.availability.timezone,
        picture_url: profile.avatar_url || profile.picture || null,
        google_logged_in: provider === 'google',
        google_calendar_connected: false
      }
    });
  } else {
    [user] = await supabaseRequest('orbit_users', {
      method: 'PATCH',
      query: `?id=eq.${user.id}&select=*`,
      body: {
        auth_user_id: authUser.id,
        google_logged_in: provider === 'google' ? true : user.google_logged_in,
        picture_url: user.picture_url || profile.avatar_url || profile.picture || null,
        updated_at: new Date().toISOString()
      }
    });
  }
  await ensureSupabaseUserResources(user.id);
  return readSupabaseDb({ userId: user.id });
}

export async function completeSupabaseAuthentication(res, session, { intent = 'login' } = {}) {
  const authUser = session.user || await supabaseAuthRequest('user', { accessToken: session.access_token });
  const provider = authProviderName(authUser.identities?.[0] || authUser.app_metadata || {});
  const actorDb = await workspaceForSupabaseAuthUser(authUser, {
    createIfMissing: intent === 'signup',
    provider
  });
  const invitedWorkspaceId = await activatePendingWorkspaceInvitations(actorDb.user);
  const nextDb = invitedWorkspaceId
    ? await readSupabaseDb({ userId: invitedWorkspaceId })
    : actorDb;
  await attachWorkspaceContext(nextDb, actorDb.user.id);
  setSession(res, nextDb.user.id, actorDb.user.id);
  setSupabaseAuthSession(res, session);
  return nextDb;
}

export async function workspaceAccess(workspaceOwnerId, actorUserId) {
  if (!workspaceOwnerId || !actorUserId) return null;
  if (workspaceOwnerId === actorUserId) {
    return { role: 'Owner', isOwner: true, canManage: true };
  }
  if (databaseProvider !== 'supabase') return null;
  const [membership] = await supabaseRequest('workspace_members', {
    query: `?workspace_owner_id=eq.${workspaceOwnerId}&member_user_id=eq.${actorUserId}&status=eq.active&select=role,status&limit=1`
  });
  if (!membership) return null;
  const role = membership.role === 'admin' ? 'Admin' : 'Member';
  return { role, isOwner: false, canManage: role === 'Admin' };
}

export async function workspaceCatalog(actorUserId, currentWorkspaceId = actorUserId) {
  if (databaseProvider !== 'supabase') {
    const db = await readDb();
    return [{ id: db.user.id, name: db.user.name, slug: db.user.slug, role: 'Owner', current: true }];
  }
  const [actorRows, memberships] = await Promise.all([
    supabaseRequest('orbit_users', { query: `?id=eq.${actorUserId}&select=id,name,slug&limit=1` }),
    optionalSupabaseRequest('workspace_members', {
      query: `?member_user_id=eq.${actorUserId}&status=eq.active&select=workspace_owner_id,role`
    })
  ]);
  const actor = actorRows[0];
  const membershipRows = memberships || [];
  const ownerIds = [...new Set(membershipRows.map(item => item.workspace_owner_id).filter(id => id !== actorUserId))];
  const sharedOwners = ownerIds.length
    ? await supabaseRequest('orbit_users', {
      query: `?id=in.(${ownerIds.join(',')})&select=id,name,slug`
    })
    : [];
  const roleByOwner = new Map(membershipRows.map(item => [
    item.workspace_owner_id,
    item.role === 'admin' ? 'Admin' : 'Member'
  ]));
  return [
    ...(actor ? [{ ...actor, role: 'Owner' }] : []),
    ...sharedOwners.map(owner => ({ ...owner, role: roleByOwner.get(owner.id) || 'Member' }))
  ].map(workspace => ({ ...workspace, current: workspace.id === currentWorkspaceId }));
}

export async function attachWorkspaceContext(db, actorUserId) {
  const access = await workspaceAccess(db.user.id, actorUserId);
  if (!access) {
    const error = new Error('You no longer have access to this workspace.');
    error.statusCode = 403;
    throw error;
  }
  db.access = {
    workspaceId: db.user.id,
    actorUserId,
    ...access
  };
  db.workspaces = await workspaceCatalog(actorUserId, db.user.id);
  return db;
}

export async function activatePendingWorkspaceInvitations(actorUser) {
  if (databaseProvider !== 'supabase' || !actorUser?.id || !actorUser.email) return null;
  const invitations = await optionalSupabaseRequest('workspace_invitations', {
    query: `?email=eq.${encodeURIComponent(String(actorUser.email).toLowerCase())}&accepted_at=is.null&revoked_at=is.null&select=*&order=created_at.asc`
  });
  if (!invitations) return null;
  const now = Date.now();
  let firstWorkspaceId = null;
  for (const invitation of invitations.filter(item => new Date(item.expires_at).getTime() > now)) {
    const existing = await optionalSupabaseRequest('workspace_members', {
      query: `?workspace_owner_id=eq.${invitation.workspace_owner_id}&member_user_id=eq.${actorUser.id}&select=id&limit=1`
    });
    if (!existing) return firstWorkspaceId;
    const membership = {
      workspace_owner_id: invitation.workspace_owner_id,
      member_user_id: actorUser.id,
      role: invitation.role === 'admin' ? 'admin' : 'member',
      status: 'active',
      updated_at: new Date().toISOString()
    };
    if (existing.length) {
      await supabaseRequest('workspace_members', {
        method: 'PATCH',
        query: `?id=eq.${existing[0].id}`,
        body: membership
      });
    } else {
      await supabaseRequest('workspace_members', { method: 'POST', body: membership });
    }
    await supabaseRequest('workspace_invitations', {
      method: 'PATCH',
      query: `?id=eq.${invitation.id}`,
      body: { accepted_at: new Date().toISOString() }
    });
    const ownerDb = await readSupabaseDb({ userId: invitation.workspace_owner_id });
    ownerDb.team = normalizeTeam(ownerDb);
    const managedMember = ownerDb.team.members.find(member =>
      !member.isOwner && String(member.email).toLowerCase() === String(actorUser.email).toLowerCase()
    );
    if (managedMember) {
      managedMember.userId = actorUser.id;
      managedMember.name = actorUser.name || managedMember.name;
      managedMember.status = 'active';
      managedMember.active = true;
      await saveTeamState(ownerDb);
    }
    firstWorkspaceId ||= invitation.workspace_owner_id;
  }
  return firstWorkspaceId;
}

export async function readPasskeys(db) {
  if (databaseProvider === 'supabase') {
    return await optionalSupabaseRequest('user_passkeys', {
      query: `?owner_user_id=eq.${db.user.id}&select=*&order=created_at.asc`
    }) || [];
  }
  db.passkeys ||= [];
  return db.passkeys.filter(item => item.ownerUserId === db.user.id);
}

export async function savePasskey(db, passkey) {
  if (databaseProvider === 'supabase') {
    const [saved] = await supabaseRequest('user_passkeys', { method: 'POST', query: '?select=*', body: passkey });
    return saved;
  }
  db.passkeys ||= [];
  const saved = {
    ...passkey,
    id: passkey.id || crypto.randomUUID(),
    ownerUserId: db.user.id,
    createdAt: new Date().toISOString()
  };
  db.passkeys.push(saved);
  await writeDb(db);
  return saved;
}

export async function updatePasskeyCounter(db, credentialId, counter) {
  if (databaseProvider === 'supabase') {
    await supabaseRequest('user_passkeys', {
      method: 'PATCH',
      query: `?credential_id=eq.${encodeURIComponent(credentialId)}`,
      body: { counter, last_used_at: new Date().toISOString() }
    });
    return;
  }
  const passkey = (db.passkeys || []).find(item => (item.credentialId || item.credential_id) === credentialId);
  if (passkey) {
    passkey.counter = counter;
    passkey.lastUsedAt = new Date().toISOString();
    await writeDb(db);
  }
}

export async function findPasskey(credentialId) {
  if (databaseProvider === 'supabase') {
    return (await optionalSupabaseRequest('user_passkeys', {
      query: `?credential_id=eq.${encodeURIComponent(credentialId)}&select=*&limit=1`
    }))?.[0] || null;
  }
  const local = await readDb();
  return (local.passkeys || []).find(item => (item.credentialId || item.credential_id) === credentialId) || null;
}

export function passkeyField(passkey, camel, snake) {
  return passkey[camel] ?? passkey[snake];
}

export async function readIntegrationConnections(userId, db = null) {
  if (databaseProvider === 'supabase') {
    const rows = await optionalSupabaseRequest('integration_connections', {
      query: `?owner_user_id=eq.${userId}&select=*`
    });
    return Object.fromEntries((rows || []).map(row => [row.provider, {
      provider: row.provider,
      accountId: row.account_id,
      accountEmail: row.account_email,
      accessToken: decryptToken(row.access_token),
      refreshToken: decryptToken(row.refresh_token),
      expiresAt: Number(row.expires_at || 0),
      scope: row.scope,
      metadata: row.metadata || {},
      lastTestedAt: row.last_tested_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }]));
  }
  return db?.integrationConnections || {};
}

export async function saveIntegrationConnection(db, provider, connection) {
  const normalized = {
    provider,
    accountId: connection.accountId || '',
    accountEmail: connection.accountEmail || '',
    accessToken: connection.accessToken || '',
    refreshToken: connection.refreshToken || '',
    expiresAt: Number(connection.expiresAt || 0),
    scope: connection.scope || '',
    metadata: connection.metadata || {},
    lastTestedAt: connection.lastTestedAt || null,
    updatedAt: new Date().toISOString()
  };
  if (databaseProvider === 'supabase') {
    const existing = await optionalSupabaseRequest('integration_connections', {
      query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(provider)}&select=id&limit=1`
    });
    const row = {
      owner_user_id: db.user.id,
      provider,
      account_id: normalized.accountId,
      account_email: normalized.accountEmail,
      access_token: encryptToken(normalized.accessToken),
      refresh_token: encryptToken(normalized.refreshToken),
      expires_at: normalized.expiresAt,
      scope: normalized.scope,
      metadata: normalized.metadata,
      last_tested_at: normalized.lastTestedAt,
      updated_at: normalized.updatedAt
    };
    if (existing === null) {
      await supabaseRequest('integrations', {
        method: 'PATCH',
        query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(provider)}`,
        body: {
          connected: true,
          metadata: { oauthConnection: row },
          updated_at: normalized.updatedAt
        }
      });
    } else if (existing.length) {
      await supabaseRequest('integration_connections', {
        method: 'PATCH',
        query: `?id=eq.${existing[0].id}`,
        body: row
      });
    } else {
      await supabaseRequest('integration_connections', { method: 'POST', body: row });
    }
    await supabaseRequest('integrations', {
      method: 'PATCH',
      query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(provider)}`,
      body: { connected: true, updated_at: new Date().toISOString() }
    });
  } else {
    db.integrationConnections ||= {};
    db.integrationConnections[provider] = normalized;
    const integration = db.integrations.find(item => item.id === provider);
    if (integration) integration.connected = true;
    await writeDb(db);
  }
  return normalized;
}

export async function deleteIntegrationConnection(db, provider) {
  if (databaseProvider === 'supabase') {
    const deleted = await optionalSupabaseRequest('integration_connections', {
      method: 'DELETE',
      query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(provider)}`
    });
    await supabaseRequest('integrations', {
      method: 'PATCH',
      query: `?owner_user_id=eq.${db.user.id}&provider=eq.${encodeURIComponent(provider)}`,
      body: { connected: false, ...(deleted === null ? { metadata: {} } : {}), updated_at: new Date().toISOString() }
    });
  } else {
    db.integrationConnections ||= {};
    delete db.integrationConnections[provider];
    const integration = db.integrations.find(item => item.id === provider);
    if (integration) integration.connected = false;
    await writeDb(db);
  }
}

export function integrationConfiguration(provider) {
  if (integrationOAuthMode === 'mock') return true;
  const configuration = {
    'google-calendar': Boolean(googleClientId && googleClientSecret),
    'google-meet': Boolean(googleClientId && googleClientSecret),
    'orbit-video': Boolean(livekitUrl && livekitApiKey && livekitApiSecret),
    zoom: Boolean(zoomClientId && zoomClientSecret),
    teams: Boolean(microsoftIntegrationClientId && microsoftIntegrationClientSecret),
    linkedin: Boolean(linkedinClientId && linkedinClientSecret),
    stripe: Boolean(stripeSecretKey),
    openai: Boolean(openAiApiKey),
    claude: Boolean(anthropicApiKey),
    'wispr-flow': true
  };
  return configuration[provider] ?? false;
}

export function mergedIntegrations(db) {
  const items = new Map((seed.integrations || []).map(integration => [integration.id, { ...integration }]));
  for (const integration of db.integrations || []) {
    items.set(integration.id, { ...(items.get(integration.id) || {}), ...integration });
  }
  return [...items.values()];
}

export function decorateIntegrations(db) {
  const connections = db.integrationConnections || {};
  return mergedIntegrations(db).map(integration => {
    const provider = integration.id;
    const connection = connections[provider];
    const connected = provider === 'google-calendar' || provider === 'google-meet'
      ? Boolean(db.user.googleCalendarConnected && (googleOAuthMode === 'mock' || db.googleTokens?.calendar?.accessToken))
      : provider === 'orbit-video'
        ? integrationConfiguration(provider)
      : provider === 'stripe'
        ? Boolean(connection || stripeSecretKey)
        : Boolean(connection);
    return {
      ...integration,
      connected,
      configured: integrationConfiguration(provider),
      accountLabel: connection?.accountEmail || connection?.accountId || (provider === 'stripe' && stripeSecretKey ? 'Platform account' : ''),
      profile: provider === 'linkedin' && connection ? {
        name: String(connection.metadata?.displayName || ''),
        email: String(connection.accountEmail || ''),
        picture: String(connection.metadata?.picture || '')
      } : null,
      lastTestedAt: connection?.lastTestedAt || null,
      connectionMode: provider === 'google-meet' ? 'google-calendar' : provider === 'orbit-video' ? 'platform' : provider === 'stripe' && !stripeConnectClientId ? 'platform' : 'oauth'
    };
  });
}

export function aiPeriodKeys(now = new Date()) {
  return {
    day: now.toISOString().slice(0, 10),
    month: now.toISOString().slice(0, 7)
  };
}

export function normalizeAiUsage(db, now = new Date()) {
  db.settings = normalizeSettings(db.settings);
  const { day, month } = aiPeriodKeys(now);
  const ai = db.settings.ai || {};
  const output = {
    plan: ai.plan || defaultSettings.ai.plan,
    dailyLimit: Math.max(1, Number(ai.dailyLimit || defaultSettings.ai.dailyLimit)),
    monthlyLimit: Math.max(1, Number(ai.monthlyLimit || defaultSettings.ai.monthlyLimit)),
    day,
    month,
    usedToday: ai.day === day ? Math.max(0, Number(ai.usedToday || 0)) : 0,
    usedThisMonth: ai.month === month ? Math.max(0, Number(ai.usedThisMonth || 0)) : 0,
    providerUsage: ai.month === month && ai.providerUsage && typeof ai.providerUsage === 'object' ? ai.providerUsage : {}
  };
  db.settings.ai = output;
  return output;
}

export function aiUsagePublic(db) {
  const usage = normalizeAiUsage(db);
  return {
    plan: usage.plan,
    dailyLimit: usage.dailyLimit,
    monthlyLimit: usage.monthlyLimit,
    usedToday: usage.usedToday,
    usedThisMonth: usage.usedThisMonth,
    remainingToday: Math.max(0, usage.dailyLimit - usage.usedToday),
    remainingThisMonth: Math.max(0, usage.monthlyLimit - usage.usedThisMonth),
    providerUsage: usage.providerUsage
  };
}

export function assertAiUsageAvailable(db) {
  const usage = normalizeAiUsage(db);
  if (usage.usedToday >= usage.dailyLimit) {
    const error = new Error(`Orbit AI daily limit reached for the ${usage.plan} plan. Try again tomorrow or upgrade the AI allowance.`);
    error.statusCode = 429;
    throw error;
  }
  if (usage.usedThisMonth >= usage.monthlyLimit) {
    const error = new Error(`Orbit AI monthly limit reached for the ${usage.plan} plan. Upgrade the AI allowance to continue this month.`);
    error.statusCode = 429;
    throw error;
  }
  return usage;
}

export async function recordAiUsage(db, provider) {
  const usage = normalizeAiUsage(db);
  usage.usedToday += 1;
  usage.usedThisMonth += 1;
  usage.providerUsage[provider] = Math.max(0, Number(usage.providerUsage[provider] || 0)) + 1;
  usage.lastUsedAt = new Date().toISOString();
  if (databaseProvider === 'supabase') {
    await writeLegacySettingsMirror(db.user.id, db.settings);
  } else {
    await writeDb(db);
  }
  return aiUsagePublic(db);
}

export function normalizeTeam(db) {
  const team = db.team || {};
  const owner = {
    id: db.user.id,
    name: db.user.name,
    email: db.user.email,
    role: 'Owner',
    status: 'active',
    active: true,
    isOwner: true,
    createdAt: db.user.createdAt || new Date().toISOString()
  };
  const members = [owner, ...(team.members || []).filter(member => member.id !== owner.id)];
  return {
    name: team.name || `${db.user.name}'s team`,
    members,
    invitations: team.invitations || [],
    eventRouting: team.eventRouting || {}
  };
}

export async function saveTeamState(db) {
  db.team = normalizeTeam(db);
  if (databaseProvider === 'supabase') {
    const existing = await supabaseRequest('integrations', {
      query: `?owner_user_id=eq.${db.user.id}&provider=eq.team&select=id&limit=1`
    });
    const row = {
      owner_user_id: db.user.id,
      provider: 'team',
      name: 'Team workspace',
      category: 'System',
      connected: true,
      description: 'Stores managed hosts, invitations, and event routing.',
      metadata: db.team,
      updated_at: new Date().toISOString()
    };
    if (existing.length) await supabaseRequest('integrations', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: row });
    else await supabaseRequest('integrations', { method: 'POST', body: row });
    const nextDb = await readSupabaseDb({ userId: db.user.id });
    nextDb.access = db.access;
    nextDb.workspaces = db.workspaces;
    return nextDb;
  }
  return writeDb(db);
}

export async function readWorkspaceSettings(userId, legacyMetadata = {}) {
  const [rows, overrideRows] = await Promise.all([
    optionalSupabaseRequest('workspace_settings', { query: `?owner_user_id=eq.${userId}&select=*&limit=1` }),
    optionalSupabaseRequest('availability_overrides', { query: `?owner_user_id=eq.${userId}&select=*&order=override_date.asc` })
  ]);
  if (rows === null || overrideRows === null) return normalizeSettings(legacyMetadata);
  const row = rows[0] || {};
  return normalizeSettings({
    preferences: row.preferences || legacyMetadata.preferences || {},
    branding: row.branding || legacyMetadata.branding || {},
    billing: row.billing || legacyMetadata.billing || {},
    ai: legacyMetadata.ai || {},
    dateOverrides: overrideRows.map(override => ({
      date: override.override_date,
      enabled: override.available,
      ranges: override.ranges || [],
      note: override.note || ''
    }))
  });
}

export async function writeWorkspaceSettings(userId, settings, overrides = []) {
  const normalized = normalizeSettings({ ...settings, dateOverrides: overrides });
  const existing = await optionalSupabaseRequest('workspace_settings', {
    query: `?owner_user_id=eq.${userId}&select=id&limit=1`
  });
  if (existing === null) return false;
  const row = {
    owner_user_id: userId,
    preferences: normalized.preferences,
    branding: normalized.branding,
    billing: normalized.billing,
    updated_at: new Date().toISOString()
  };
  if (existing.length) {
    await supabaseRequest('workspace_settings', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: row });
  } else {
    await supabaseRequest('workspace_settings', { method: 'POST', body: row });
  }

  const existingOverrides = await optionalSupabaseRequest('availability_overrides', {
    query: `?owner_user_id=eq.${userId}&select=id&limit=1`
  });
  if (existingOverrides !== null) {
    await supabaseRequest('availability_overrides', { method: 'DELETE', query: `?owner_user_id=eq.${userId}` });
    if (overrides.length) {
      await supabaseRequest('availability_overrides', {
        method: 'POST',
        body: overrides.filter(override => override.date).map(override => ({
          owner_user_id: userId,
          override_date: override.date,
          available: override.enabled !== false,
          ranges: override.ranges || [],
          note: override.note || ''
        }))
      });
    }
  }
  return true;
}

export async function writeLegacySettingsMirror(userId, settings) {
  const existing = await supabaseRequest('integrations', {
    query: `?owner_user_id=eq.${userId}&provider=eq.settings&select=id&limit=1`
  });
  const body = {
    owner_user_id: userId,
    provider: 'settings',
    name: 'Settings',
    category: 'System',
    connected: true,
    description: 'Stores workspace preferences, branding, and booking policies.',
    metadata: settings,
    updated_at: new Date().toISOString()
  };
  if (existing.length) {
    await supabaseRequest('integrations', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body });
  } else {
    await supabaseRequest('integrations', { method: 'POST', body });
  }
}

export async function upsertSupabaseIntegration(ownerUserId, provider, fields = {}) {
  const now = new Date().toISOString();
  const body = {
    owner_user_id: ownerUserId,
    provider,
    updated_at: now,
    ...fields
  };
  const existing = await supabaseRequest('integrations', {
    query: `?owner_user_id=eq.${ownerUserId}&provider=eq.${encodeURIComponent(provider)}&select=id`
  });
  if (existing.length) {
    await supabaseRequest('integrations', {
      method: 'PATCH',
      query: `?owner_user_id=eq.${ownerUserId}&provider=eq.${encodeURIComponent(provider)}`,
      body
    });
    return;
  }
  await supabaseRequest('integrations', {
    method: 'POST',
    query: '?on_conflict=owner_user_id,provider',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body
  });
}

export async function writeAuditLog(ownerUserId, action, entityType, entityId = null, metadata = {}) {
  if (databaseProvider !== 'supabase' || !isUuid(ownerUserId)) return;
  const actorUserId = metadata.actor === 'guest' ? null : ownerUserId;
  await optionalSupabaseRequest('audit_logs', {
    method: 'POST',
    body: {
      owner_user_id: ownerUserId,
      actor_user_id: actorUserId,
      action,
      entity_type: entityType,
      entity_id: entityId ? String(entityId) : null,
      metadata: { ...metadata, actor: undefined }
    }
  }).catch(error => console.error('Audit log failed:', error.message));
}

export async function resetSupabaseSeed() {
  await supabaseRequest('payments', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('bookings', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('google_calendar_connections', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('integrations', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('availability_rules', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('event_types', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('customers', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  await supabaseRequest('orbit_users', { method: 'DELETE', query: '?id=not.is.null' }).catch(() => null);
  return seedSupabase();
}

export async function seedSupabase() {
  const [user] = await supabaseRequest('orbit_users', {
    method: 'POST',
    query: '?select=*',
    body: {
      email: seed.user.email,
      name: seed.user.name,
      title: seed.user.title,
      slug: seed.user.slug,
      timezone: seed.user.timezone,
      google_logged_in: seed.user.googleLoggedIn,
      google_calendar_connected: seed.user.googleCalendarConnected
    }
  });

  const eventRows = await supabaseRequest('event_types', {
    method: 'POST',
    query: '?select=*',
    body: seed.eventTypes.map(e => ({
      owner_user_id: user.id,
      name: e.name,
      slug: e.slug,
      duration_minutes: e.duration,
      price_cents: cents(e.price),
      active: e.active,
      location: e.location,
      color: e.color,
      description: e.description,
      questions: e.questions || []
    }))
  });
  const eventIdBySeedId = Object.fromEntries(seed.eventTypes.map((e, i) => [e.id, eventRows[i].id]));

  await supabaseRequest('availability_rules', {
    method: 'POST',
    body: {
      owner_user_id: user.id,
      timezone: seed.availability.timezone,
      buffer_before_minutes: seed.availability.rules.bufferBefore,
      buffer_after_minutes: seed.availability.rules.bufferAfter,
      minimum_notice_hours: seed.availability.rules.minimumNoticeHours,
      weekly: seed.availability.weekly
    }
  });

  await supabaseRequest('integrations', {
    method: 'POST',
    body: seed.integrations.map(i => ({
      owner_user_id: user.id,
      provider: i.id,
      name: i.name,
      category: i.category,
      connected: i.connected,
      description: i.description
    }))
  });

  const customerRows = [];
  for (const booking of seed.bookings) {
    const existing = customerRows.find(c => c.email === booking.inviteeEmail);
    if (existing) continue;
    const [customer] = await supabaseRequest('customers', {
      method: 'POST',
      query: '?select=*',
      body: { owner_user_id: user.id, name: booking.inviteeName, email: booking.inviteeEmail }
    });
    customerRows.push(customer);
  }

  await supabaseRequest('bookings', {
    method: 'POST',
    body: seed.bookings.map(b => ({
      owner_user_id: user.id,
      customer_id: customerRows.find(c => c.email === b.inviteeEmail)?.id,
      event_type_id: eventIdBySeedId[b.eventTypeId],
      booking_date: b.date,
      booking_time: b.time,
      invitee_name: b.inviteeName,
      invitee_email: b.inviteeEmail,
      meeting_method: b.meetingMethod,
      status: b.status,
      payment_status: b.paymentStatus,
      answers: b.answers || {}
    }))
  });

  return readSupabaseDb({ userId: user.id });
}

export async function uniqueUserSlug(base) {
  const root = slugify(base, 'user');
  for (let i = 0; i < 50; i++) {
    const slug = i ? `${root}-${i + 1}` : root;
    const existing = await supabaseRequest('orbit_users', { query: `?slug=eq.${encodeURIComponent(slug)}&select=id&limit=1` });
    if (!existing.length) return slug;
  }
  return `${root}-${crypto.randomUUID().slice(0, 8)}`;
}

export async function validateUserSlug(slug, userId) {
  const clean = slugify(slug, 'user');
  if (clean.length < 3) {
    const error = new Error('Booking link must be at least 3 characters.');
    error.statusCode = 400;
    throw error;
  }
  const existing = await supabaseRequest('orbit_users', { query: `?slug=eq.${encodeURIComponent(clean)}&select=id&limit=1` });
  if (existing.length && String(existing[0].id) !== String(userId)) {
    const error = new Error('That booking link is already taken.');
    error.statusCode = 409;
    throw error;
  }
  return clean;
}

export function cleanProfilePicture(value) {
  const picture = String(value || '').trim();
  if (!picture) return '';
  if (!/^data:image\/(png|jpe?g|gif);base64,[a-z0-9+/=\r\n]+$/i.test(picture) && !/^https?:\/\/.+/i.test(picture)) {
    const error = new Error('Profile picture must be a JPG, PNG, GIF, or hosted image URL.');
    error.statusCode = 400;
    throw error;
  }
  if (picture.length > 7_000_000) {
    const error = new Error('Profile picture must be 5MB or smaller.');
    error.statusCode = 400;
    throw error;
  }
  return picture;
}

export function cleanLinkedInUrl(value) {
  const url = String(value || '').trim();
  if (!url) return '';
  if (!/^https:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:in|company)\/[a-z0-9_%./-]+\/?(?:\?.*)?$/i.test(url)) {
    const error = new Error('Enter a valid LinkedIn profile or company URL.');
    error.statusCode = 400;
    throw error;
  }
  return url.slice(0, 500);
}

export function applyProfilePreferences(db, input) {
  const prefs = db.settings?.preferences || {};
  const nextPreferences = { ...prefs };
  if (input.language && profileLanguages.has(String(input.language))) nextPreferences.language = String(input.language);
  if (input.dateFormat) nextPreferences.dateFormat = String(input.dateFormat);
  if (input.timeFormat) nextPreferences.timeFormat = String(input.timeFormat);
  db.settings = normalizeSettings({
    ...(db.settings || {}),
    preferences: nextPreferences
  });
}

export async function updateSupabaseProfile(db, input) {
  const slug = await validateUserSlug(input.slug || db.user.slug, db.user.id);
  const name = String(input.name || '').trim();
  if (!name) {
    const error = new Error('Name is required.');
    error.statusCode = 400;
    throw error;
  }
  const timezone = String(input.timezone || db.user.timezone || seed.availability.timezone).trim();
  const picture = input.picture !== undefined ? cleanProfilePicture(input.picture) : db.user.picture;
  const [user] = await supabaseRequest('orbit_users', {
    method: 'PATCH',
    query: `?id=eq.${db.user.id}&select=*`,
    body: {
      name,
      title: String(input.title || '').trim(),
      slug,
      timezone,
      country: String(input.country || '').trim() || null,
      welcome_message: String(input.welcomeMessage || '').trim() || null,
      picture_url: picture || null,
      updated_at: new Date().toISOString()
    }
  });
  db.user = {
    ...db.user,
    name: user.name,
    title: user.title,
    slug: user.slug,
    timezone: user.timezone,
    country: user.country,
    welcomeMessage: user.welcome_message,
    picture: user.picture_url
  };
  db.availability.timezone = timezone;
  applyProfilePreferences(db, input);
  await Promise.all([
    supabaseRequest('availability_rules', {
      method: 'PATCH',
      query: `?owner_user_id=eq.${db.user.id}`,
      body: { timezone, updated_at: new Date().toISOString() }
    }),
    writeWorkspaceSettings(db.user.id, db.settings, db.settings.dateOverrides || []),
    writeLegacySettingsMirror(db.user.id, db.settings)
  ]);
  return db;
}

export async function saveOnboarding(db, input) {
  const profile = input.profile || {};
  const availability = input.availability || {};
  const selectedEvents = new Set(input.eventTypes || []);
  const nextDb = databaseProvider === 'supabase'
    ? await updateSupabaseProfile(db, {
      name: profile.name,
      title: profile.title,
      slug: profile.slug,
      timezone: profile.timezone
    })
    : ({
      ...db,
      user: {
        ...db.user,
        name: String(profile.name || db.user.name).trim(),
        title: String(profile.title || db.user.title || '').trim(),
        slug: slugify(profile.slug || db.user.slug, db.user.slug),
        timezone: profile.timezone || db.user.timezone
      },
      availability: {
        ...db.availability,
        timezone: profile.timezone || db.availability.timezone
      }
    });

  const start = availability.start || '09:00';
  const end = availability.end || '17:00';
  const days = new Set((availability.days || [1, 2, 3, 4, 5]).map(Number));
  nextDb.availability = {
    ...nextDb.availability,
    timezone: profile.timezone || nextDb.availability.timezone,
    rules: {
      ...nextDb.availability.rules,
      bufferBefore: Number(availability.bufferBefore ?? nextDb.availability.rules.bufferBefore ?? 10),
      bufferAfter: Number(availability.bufferAfter ?? nextDb.availability.rules.bufferAfter ?? 5),
      minimumNoticeHours: Number(availability.minimumNoticeHours ?? nextDb.availability.rules.minimumNoticeHours ?? 24)
    },
    weekly: nextDb.availability.weekly.map(w => ({
      day: w.day,
      enabled: days.has(Number(w.day)),
      ranges: days.has(Number(w.day)) ? [[start, end]] : []
    }))
  };

  if (selectedEvents.size) {
    nextDb.eventTypes = nextDb.eventTypes.map(e => ({ ...e, active: selectedEvents.has(e.slug) }));
  }

  if (databaseProvider === 'supabase') {
    const now = new Date().toISOString();
    const availabilityUpdate = supabaseRequest('availability_rules', {
      method: 'PATCH',
      query: `?owner_user_id=eq.${nextDb.user.id}`,
      body: {
        timezone: nextDb.availability.timezone,
        buffer_before_minutes: nextDb.availability.rules.bufferBefore,
        buffer_after_minutes: nextDb.availability.rules.bufferAfter,
        minimum_notice_hours: nextDb.availability.rules.minimumNoticeHours,
        weekly: nextDb.availability.weekly,
        updated_at: now
      }
    });
    const eventUpdates = nextDb.eventTypes
      .filter(event => isUuid(event.id))
      .map(event => supabaseRequest('event_types', {
        method: 'PATCH',
        query: `?id=eq.${event.id}&owner_user_id=eq.${nextDb.user.id}`,
        body: { active: event.active, updated_at: now }
      }));
    const existing = await supabaseRequest('integrations', { query: `?owner_user_id=eq.${nextDb.user.id}&provider=eq.onboarding&select=id&limit=1` });
    const payload = {
      owner_user_id: nextDb.user.id,
      provider: 'onboarding',
      name: 'Onboarding',
      category: 'System',
      connected: true,
      description: 'Tracks first-run workspace setup.',
      metadata: {
        completed: true,
        completed_at: new Date().toISOString(),
        selected_events: [...selectedEvents]
      },
      updated_at: now
    };
    const onboardingUpdate = existing.length
      ? supabaseRequest('integrations', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: payload })
      : supabaseRequest('integrations', { method: 'POST', body: payload });
    await Promise.all([availabilityUpdate, onboardingUpdate, ...eventUpdates]);
    return readSupabaseDb({ userId: nextDb.user.id });
  }

  nextDb.user.onboardingCompleted = true;
  return writeDb(nextDb);
}

export async function findOrCreateSupabaseGoogleUser(profile, { tokens, calendar = false, createIfMissing = true } = {}) {
  const email = String(profile.email || '').toLowerCase();
  if (!email) throw new Error('Google did not return an email address.');
  let user = (await supabaseRequest('orbit_users', { query: `?email=eq.${encodeURIComponent(email)}&select=*&limit=1` }))[0];
  if (!user && !createIfMissing) {
    const error = new Error('No Orbit account exists for this Google address. Sign up first.');
    error.code = 'account_not_found';
    throw error;
  }
  if (!user) {
    const [created] = await supabaseRequest('orbit_users', {
      method: 'POST',
      query: '?select=*',
      body: {
        email,
        name: profile.name || email.split('@')[0],
        title: 'Scheduling host',
        slug: await uniqueUserSlug(profile.name || email.split('@')[0]),
        timezone: seed.availability.timezone,
        picture_url: profile.picture,
        google_logged_in: true,
        google_calendar_connected: calendar
      }
    });
    user = created;
  } else {
    [user] = await supabaseRequest('orbit_users', {
      method: 'PATCH',
      query: `?id=eq.${user.id}&select=*`,
      body: {
        name: user.name || profile.name,
        picture_url: user.picture_url || profile.picture,
        google_logged_in: true,
        google_calendar_connected: calendar ? true : user.google_calendar_connected,
        updated_at: new Date().toISOString()
      }
    });
  }

  await ensureSupabaseUserResources(user.id);

  if (calendar && tokens) {
    const existing = await supabaseRequest('google_calendar_connections', { query: `?owner_user_id=eq.${user.id}&select=id,refresh_token&limit=1` });
    const tokenBody = {
      owner_user_id: user.id,
      google_email: email,
      access_token: encryptToken(tokens.access_token),
      refresh_token: tokens.refresh_token
        ? encryptToken(tokens.refresh_token)
        : encryptToken(decryptToken(existing[0]?.refresh_token)),
      expires_at: Date.now() + Number(tokens.expires_in || 0) * 1000,
      scope: tokens.scope,
      updated_at: new Date().toISOString()
    };
    await supabaseRequest('google_calendar_connections', {
      method: 'POST',
      query: '?on_conflict=owner_user_id',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: tokenBody
    });
    await upsertSupabaseIntegration(user.id, 'google-calendar', {
      name: 'Google Calendar',
      category: 'Calendar',
      connected: true,
      description: 'Calendar sync, conflict protection, and event creation.'
    });
  }

  return readSupabaseDb({ userId: user.id });
}

export async function ensureSupabaseSeed() {
  const users = await supabaseRequest('orbit_users', { query: '?select=*&limit=1' });
  if (!users.length) {
    await seedSupabase();
  }
}

export async function ensureSupabaseUserResources(userId) {
  const [eventTypes, availabilityRows, integrations] = await Promise.all([
    supabaseRequest('event_types', { query: `?owner_user_id=eq.${userId}&select=id&limit=1` }),
    supabaseRequest('availability_rules', { query: `?owner_user_id=eq.${userId}&select=id&limit=1` }),
    supabaseRequest('integrations', { query: `?owner_user_id=eq.${userId}&select=id,provider` })
  ]);

  if (!eventTypes.length) {
    const eventRows = seed.eventTypes.map(e => ({
      owner_user_id: userId,
      name: e.name,
      slug: e.slug,
      duration_minutes: e.duration,
      price_cents: cents(e.price),
      active: e.active,
      location: e.location,
      color: e.color,
      description: e.description,
      questions: e.questions || [],
      event_format: e.eventFormat || 'one-on-one',
      capacity: Math.max(1, Number(e.capacity || 1))
    }));
    try {
      await supabaseRequest('event_types', { method: 'POST', body: eventRows });
    } catch (error) {
      if (!isSupabaseSchemaDrift(error)) throw error;
      await supabaseRequest('event_types', {
        method: 'POST',
        body: eventRows.map(({ event_format, capacity, ...row }) => row)
      });
    }
  }

  if (!availabilityRows.length) {
    await supabaseRequest('availability_rules', {
      method: 'POST',
      body: {
        owner_user_id: userId,
        timezone: seed.availability.timezone,
        buffer_before_minutes: seed.availability.rules.bufferBefore,
        buffer_after_minutes: seed.availability.rules.bufferAfter,
        minimum_notice_hours: seed.availability.rules.minimumNoticeHours,
        weekly: seed.availability.weekly
      }
    });
  }

  const existingProviders = new Set(integrations.map(item => item.provider));
  const missingIntegrations = seed.integrations.filter(item => !existingProviders.has(item.id));
  if (missingIntegrations.length) {
    await supabaseRequest('integrations', {
      method: 'POST',
      query: '?on_conflict=owner_user_id,provider',
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: missingIntegrations.map(i => ({
        owner_user_id: userId,
        provider: i.id,
        name: i.name,
        category: i.category,
        connected: false,
        description: i.description
      }))
    });
  }

  const settings = await supabaseRequest('integrations', { query: `?owner_user_id=eq.${userId}&provider=eq.settings&select=id&limit=1` });
  if (!settings.length) {
    await supabaseRequest('integrations', {
      method: 'POST',
      query: '?on_conflict=owner_user_id,provider',
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: {
        owner_user_id: userId,
        provider: 'settings',
        name: 'Settings',
        category: 'System',
        connected: true,
        description: 'Stores workspace preferences, branding, and booking policies.',
        metadata: defaultSettings
      }
    });
  }

  const workspaceSettings = await optionalSupabaseRequest('workspace_settings', {
    query: `?owner_user_id=eq.${userId}&select=id&limit=1`
  });
  if (workspaceSettings && !workspaceSettings.length) {
    await writeWorkspaceSettings(userId, defaultSettings, []);
  }
}

export async function readSupabaseDb({ userId, slug } = {}) {
  let users = userId
    ? await supabaseRequest('orbit_users', { query: `?id=eq.${userId}&select=*&limit=1` })
    : slug
      ? await supabaseRequest('orbit_users', { query: `?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1` })
      : await supabaseRequest('orbit_users', { query: '?email=neq.daniel%40orbit.local&select=*&order=updated_at.desc&limit=1' });
  if (!users.length && !userId && !slug) {
    users = await supabaseRequest('orbit_users', { query: '?select=*&order=updated_at.desc&limit=1' });
  }
  const userRow = users[0];
  if (!userRow) {
    const error = new Error(userId ? 'Workspace not found.' : slug ? 'Booking page not found.' : 'No Orbit workspace exists yet.');
    error.statusCode = 404;
    throw error;
  }
  const [eventTypes, availabilityRows, integrations, bookings, customers, calendarConnections, connectionRows] = await Promise.all([
    supabaseRequest('event_types', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=created_at.asc` }),
    supabaseRequest('availability_rules', { query: `?owner_user_id=eq.${userRow.id}&select=*&limit=1` }),
    supabaseRequest('integrations', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=created_at.asc` }),
    supabaseRequest('bookings', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=created_at.asc` }),
    supabaseRequest('customers', { query: `?owner_user_id=eq.${userRow.id}&select=*&order=updated_at.desc` }),
    supabaseRequest('google_calendar_connections', { query: `?owner_user_id=eq.${userRow.id}&select=*&limit=1` }),
    optionalSupabaseRequest('integration_connections', { query: `?owner_user_id=eq.${userRow.id}&select=*` }).catch(() => [])
  ]);
  const availability = availabilityRows[0] || {};
  const calendar = calendarConnections[0];
  const onboarding = integrations.find(i => i.provider === 'onboarding');
  const teamRecord = integrations.find(i => i.provider === 'team');
  const settings = await readWorkspaceSettings(userRow.id, integrations.find(i => i.provider === 'settings')?.metadata || {});
  const result = {
    user: {
      id: userRow.id,
      authUserId: userRow.auth_user_id,
      name: userRow.name,
      email: userRow.email,
      title: userRow.title,
      slug: userRow.slug,
      timezone: userRow.timezone,
      country: userRow.country || '',
      welcomeMessage: userRow.welcome_message || '',
      picture: userRow.picture_url,
      googleLoggedIn: userRow.google_logged_in,
      googleCalendarConnected: userRow.google_calendar_connected,
      onboardingCompleted: Boolean(onboarding?.metadata?.completed)
    },
    eventTypes: eventTypes.map(e => ({
      id: e.id,
      name: e.name,
      slug: e.slug,
      duration: e.duration_minutes,
      price: Number(e.price_cents || 0) / 100,
      active: e.active,
      location: e.location,
      color: e.color,
      description: e.description,
      questions: e.questions || [],
      eventFormat: e.event_format || 'one-on-one',
      capacity: Math.max(1, Number(e.capacity || 1))
    })),
    availability: {
      timezone: availability.timezone || seed.availability.timezone,
      rules: {
        bufferBefore: availability.buffer_before_minutes ?? seed.availability.rules.bufferBefore,
        bufferAfter: availability.buffer_after_minutes ?? seed.availability.rules.bufferAfter,
        minimumNoticeHours: availability.minimum_notice_hours ?? seed.availability.rules.minimumNoticeHours
      },
      weekly: availability.weekly || seed.availability.weekly,
      overrides: settings.dateOverrides || []
    },
    settings,
    integrations: integrations.filter(i => !['onboarding', 'settings', 'team'].includes(i.provider)).map(i => ({
      id: i.provider,
      name: i.name,
      category: i.category,
      connected: i.connected,
      description: i.description
    })),
    integrationConnections: Object.fromEntries(((connectionRows === null
      ? integrations.map(item => item.metadata?.oauthConnection).filter(Boolean)
      : connectionRows) || []).map(row => [row.provider, {
      provider: row.provider,
      accountId: row.account_id,
      accountEmail: row.account_email,
      accessToken: decryptToken(row.access_token),
      refreshToken: decryptToken(row.refresh_token),
      expiresAt: Number(row.expires_at || 0),
      scope: row.scope,
      metadata: row.metadata || {},
      lastTestedAt: row.last_tested_at
    }])),
    customers: customers.map(customer => ({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      notes: customer.notes,
      linkedinUrl: customer.linkedin_url || '',
      createdAt: customer.created_at,
      updatedAt: customer.updated_at
    })),
    bookings: bookings.map(b => ({
      id: b.id,
      eventTypeId: b.event_type_id,
      date: b.booking_date,
      time: String(b.booking_time).slice(0, 5),
      inviteeName: b.invitee_name,
      inviteeEmail: b.invitee_email,
      meetingMethod: b.meeting_method,
      status: b.status,
      paymentStatus: b.payment_status,
      answers: b.answers || {},
      googleCalendarEventId: b.google_calendar_event_id,
      googleCalendarHtmlLink: b.google_calendar_html_link,
      googleMeetLink: b.google_meet_link,
      meetingUrl: b.meeting_url || b.answers?._meeting?.url,
      externalMeetingId: b.external_meeting_id || b.answers?._meeting?.id,
      externalMeetingProvider: b.external_meeting_provider || b.answers?._meeting?.provider,
      assignedMemberId: b.assigned_member_id || b.answers?._assignment?.memberId,
      assignedMemberName: b.assigned_member_name || b.answers?._assignment?.name,
      assignedMemberEmail: b.assigned_member_email || b.answers?._assignment?.email,
      calendarSyncStatus: b.calendar_sync_status,
      calendarSyncError: b.calendar_sync_error,
      createdAt: b.created_at
    })),
    googleTokens: calendar ? {
      calendar: {
        accessToken: decryptToken(calendar.access_token),
        refreshToken: decryptToken(calendar.refresh_token),
        expiresAt: calendar.expires_at,
        scope: calendar.scope,
        email: calendar.google_email
      }
    } : {},
    oauthStates: Object.fromEntries(oauthStateStore)
  };
  result.team = normalizeTeam({ user: result.user, team: teamRecord?.metadata || {} });
  return result;
}

export async function writeSupabaseDb(db) {
  if (!isUuid(db.user?.id)) return resetSupabaseSeed();
  await supabaseRequest('orbit_users', {
    method: 'PATCH',
    query: `?id=eq.${db.user.id}`,
    body: {
      email: db.user.email,
      name: db.user.name,
      title: db.user.title,
      slug: db.user.slug,
      timezone: db.user.timezone,
      country: db.user.country || null,
      welcome_message: db.user.welcomeMessage || null,
      picture_url: db.user.picture,
      google_logged_in: db.user.googleLoggedIn,
      google_calendar_connected: db.user.googleCalendarConnected,
      updated_at: new Date().toISOString()
    }
  });

  for (const e of db.eventTypes) {
    const row = {
      owner_user_id: db.user.id,
      name: e.name,
      slug: e.slug,
      duration_minutes: e.duration,
      price_cents: cents(e.price),
      active: e.active,
      location: e.location,
      color: e.color,
      description: e.description,
      questions: e.questions || [],
      event_format: e.eventFormat || 'one-on-one',
      capacity: Math.max(1, Number(e.capacity || 1)),
      updated_at: new Date().toISOString()
    };
    if (isUuid(e.id)) {
      const existing = await supabaseRequest('event_types', { query: `?id=eq.${e.id}&select=id&limit=1` });
      if (existing.length) await supabaseRequest('event_types', { method: 'PATCH', query: `?id=eq.${e.id}`, body: row });
      else await supabaseRequest('event_types', { method: 'POST', body: { id: e.id, ...row } });
    } else {
      const [inserted] = await supabaseRequest('event_types', { method: 'POST', query: '?select=*', body: row });
      e.id = inserted.id;
    }
  }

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

  for (const i of db.integrations.filter(item => !['team', 'settings', 'onboarding'].includes(item.id))) {
    const body = { owner_user_id: db.user.id, provider: i.id, connected: i.connected, name: i.name, category: i.category, description: i.description, updated_at: new Date().toISOString() };
    await upsertSupabaseIntegration(db.user.id, i.id, body);
  }

  if (db.googleTokens?.calendar) {
    const body = {
      owner_user_id: db.user.id,
      google_email: db.googleTokens.calendar.email,
      access_token: encryptToken(db.googleTokens.calendar.accessToken),
      refresh_token: encryptToken(db.googleTokens.calendar.refreshToken),
      expires_at: db.googleTokens.calendar.expiresAt,
      scope: db.googleTokens.calendar.scope,
      updated_at: new Date().toISOString()
    };
    await supabaseRequest('google_calendar_connections', {
      method: 'POST',
      query: '?on_conflict=owner_user_id',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body
    });
  }

  if (db.settings) {
    const settings = normalizeSettings({
      ...db.settings,
      dateOverrides: db.availability?.overrides || db.settings.dateOverrides || []
    });
    await writeWorkspaceSettings(db.user.id, settings, settings.dateOverrides || []);
    // Keep the legacy metadata mirror during the migration window.
    await writeLegacySettingsMirror(db.user.id, settings);
  }

  for (const b of db.bookings) {
    const customerBody = {
      owner_user_id: db.user.id,
      name: b.inviteeName,
      email: String(b.inviteeEmail || '').trim().toLowerCase(),
      phone: b.answers?.phone || null,
      notes: b.answers?.notes || null,
      ...(b.answers?.linkedinUrl ? { linkedin_url: cleanLinkedInUrl(b.answers.linkedinUrl) } : {}),
      updated_at: new Date().toISOString()
    };
    let customer = (await supabaseRequest('customers', { query: `?owner_user_id=eq.${db.user.id}&email=eq.${encodeURIComponent(customerBody.email)}&select=id,phone,notes&limit=1` }))[0];
    if (!customer) {
      [customer] = await supabaseRequest('customers', {
        method: 'POST',
        query: '?select=*',
        body: customerBody
      });
    } else if (customerBody.phone || customerBody.notes || b.inviteeName) {
      await supabaseRequest('customers', {
        method: 'PATCH',
        query: `?id=eq.${customer.id}`,
        body: {
          name: b.inviteeName,
          phone: customer.phone || customerBody.phone,
          notes: customer.notes || customerBody.notes,
          ...(customerBody.linkedin_url ? { linkedin_url: customerBody.linkedin_url } : {}),
          updated_at: customerBody.updated_at
        }
      });
    }
    if (b.meetingUrl || b.externalMeetingId) {
      b.answers ||= {};
      b.answers._meeting = {
        url: b.meetingUrl || '',
        id: b.externalMeetingId || '',
        provider: b.externalMeetingProvider || ''
      };
    }
    const row = {
      owner_user_id: db.user.id,
      customer_id: customer.id,
      event_type_id: b.eventTypeId,
      booking_date: b.date,
      booking_time: b.time,
      invitee_name: b.inviteeName,
      invitee_email: b.inviteeEmail,
      meeting_method: b.meetingMethod,
      status: b.status,
      payment_status: b.paymentStatus,
      answers: b.answers || {},
      google_calendar_event_id: b.googleCalendarEventId,
      google_calendar_html_link: b.googleCalendarHtmlLink,
      google_meet_link: b.googleMeetLink,
      calendar_sync_status: b.calendarSyncStatus,
      calendar_sync_error: b.calendarSyncError,
      updated_at: new Date().toISOString()
    };
    if (bookingMeetingColumnsAvailable === undefined) {
      bookingMeetingColumnsAvailable = (await optionalSupabaseRequest('bookings', {
        query: '?select=meeting_url,external_meeting_id,external_meeting_provider&limit=1'
      })) !== null;
    }
    if (bookingMeetingColumnsAvailable) {
      row.meeting_url = b.meetingUrl;
      row.external_meeting_id = b.externalMeetingId;
      row.external_meeting_provider = b.externalMeetingProvider;
    }
    if (isUuid(b.id)) {
      const existing = await supabaseRequest('bookings', { query: `?id=eq.${b.id}&select=id&limit=1` });
      if (existing.length) await supabaseRequest('bookings', { method: 'PATCH', query: `?id=eq.${b.id}`, body: row });
      else await supabaseRequest('bookings', { method: 'POST', body: { id: b.id, ...row } });
    }
    else {
      const [inserted] = await supabaseRequest('bookings', { method: 'POST', query: '?select=*', body: row });
      b.id = inserted.id;
    }
  }
  const nextDb = await readSupabaseDb({ userId: db.user.id });
  nextDb.access = db.access;
  nextDb.workspaces = db.workspaces;
  return nextDb;
}
