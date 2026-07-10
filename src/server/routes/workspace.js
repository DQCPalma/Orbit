import crypto from 'node:crypto';
import { databaseProvider, appUrl } from '../config.js';
import { seed } from '../seed.js';
import { isUuid, cents, slugify, schedulingMode, eventFormat, normalizeSettings } from '../util.js';
import { setSession, clearSession } from '../session.js';
import { supabaseRequest } from '../supabase.js';
import {
  escapeEmailHtml, emailLayout, emailActionLink, applyBookingEmailStatus,
  sendEmail, sendBookingUpdateEmails
} from '../email.js';
import {
  readDb, writeDb, accountExport, deleteAccount, workspaceAccess, workspaceCatalog,
  attachWorkspaceContext, normalizeTeam, saveTeamState, writeWorkspaceSettings,
  writeLegacySettingsMirror, writeAuditLog, cleanProfilePicture, cleanLinkedInUrl,
  applyProfilePreferences, updateSupabaseProfile, saveOnboarding, readSupabaseDb
} from '../data.js';
import { send, body } from '../http.js';
import { availableSlots, createBooking, publicState, publicBookingState } from '../scheduling.js';

export async function workspaceRoutes(ctx) {
  const { req, res, url, method } = ctx;
  let { db, userId, actorUserId } = ctx;
    if (method === 'GET' && url.pathname === '/api/state') return send(res, 200, publicState(db));
  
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
  
}
