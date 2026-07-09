import crypto from 'node:crypto';
import { appUrl, sessionSecret, resendApiKey, emailFrom } from './config.js';
import { formatBookingDateTime } from './time.js';

export function escapeEmailHtml(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
}

export function emailLayout(title, body) {
  return `
    <div style="font-family:Inter,Arial,sans-serif;background:#0b0d0e;color:#f7f8f8;padding:32px">
      <div style="max-width:620px;margin:0 auto;background:#111315;border:1px solid #25282b;border-radius:16px;padding:28px">
        <div style="font-size:18px;font-weight:700;color:#c5f53c;margin-bottom:24px">Orbit</div>
        <h1 style="font-size:24px;line-height:1.2;margin:0 0 16px">${escapeEmailHtml(title)}</h1>
        <div style="font-size:15px;line-height:1.65;color:#d7dbdf">${body}</div>
      </div>
    </div>`;
}

export function emailSummary(rows) {
  return `
    <div style="background:#0b0d0e;border:1px solid #25282b;border-radius:12px;margin:18px 0;padding:16px">
      ${rows.map(([label, value]) => `
        <div style="display:flex;gap:16px;justify-content:space-between;border-bottom:1px solid #202326;padding:10px 0">
          <span style="color:#8f969e">${escapeEmailHtml(label)}</span>
          <strong style="color:#f7f8f8;text-align:right">${value}</strong>
        </div>
      `).join('')}
    </div>`;
}

export function emailActionLink(label, href) {
  if (!href) return '';
  return `<p style="margin-top:22px"><a href="${escapeEmailHtml(href)}" style="display:inline-block;background:#c5f53c;color:#111315;text-decoration:none;font-weight:700;border-radius:10px;padding:12px 16px">${escapeEmailHtml(label)}</a></p>`;
}

export function emailDeliveryState(result) {
  if (result?.skipped) return 'skipped';
  if (result?.error) return 'failed';
  return 'sent';
}

export function applyBookingEmailStatus(booking, type, results = {}) {
  booking.answers ||= {};
  booking.answers._email ||= {};
  booking.answers._email[type] = {
    guest: emailDeliveryState(results.guest),
    host: emailDeliveryState(results.host),
    guestError: results.guest?.error || '',
    hostError: results.host?.error || '',
    at: new Date().toISOString()
  };
}

export function bookingManageToken(booking) {
  return crypto
    .createHmac('sha256', sessionSecret)
    .update(`${booking.id}:${booking.inviteeEmail}`)
    .digest('hex')
    .slice(0, 32);
}

export function publicBookingManageLink(db, booking) {
  return `${appUrl}/${db.user.slug}?booking=${encodeURIComponent(booking.id)}&token=${bookingManageToken(booking)}`;
}

export function bookingResponseLines(booking) {
  if (Array.isArray(booking.answers?.responses)) {
    return booking.answers.responses
      .filter(r => r?.answer)
      .map(r => `${r.question}: ${r.answer}`);
  }
  return [
    booking.answers?.focus ? `Focus: ${booking.answers.focus}` : '',
    booking.answers?.notes ? `Notes: ${booking.answers.notes}` : ''
  ].filter(Boolean);
}

export async function sendEmail({ to, subject, html }) {
  if (!resendApiKey || !to) return { skipped: true };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ from: emailFrom, to, subject, html })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || data?.error || `Resend failed with ${res.status}`);
    return data;
  } catch (error) {
    console.error('Email send failed:', error.message);
    return { error: error.message };
  }
}

export async function sendBookingEmails(db, booking, ev) {
  const when = formatBookingDateTime(booking, db);
  const eventName = escapeEmailHtml(ev.name);
  const hostName = escapeEmailHtml(db.user.name);
  const inviteeName = escapeEmailHtml(booking.inviteeName);
  const method = escapeEmailHtml(booking.meetingMethod);
  const meetingLink = booking.meetingUrl || booking.googleMeetLink || booking.googleCalendarHtmlLink || '';
  const manageLink = publicBookingManageLink(db, booking);
  const responses = bookingResponseLines(booking);
  const [guest, host] = await Promise.all([
    sendEmail({
      to: booking.inviteeEmail,
      subject: `Confirmed: ${ev.name} with ${db.user.name}`,
      html: emailLayout('Booking confirmed', `
        <p>Hi ${inviteeName},</p>
        <p>Your meeting with ${hostName} is confirmed. We saved the details below so everything is easy to find.</p>
        ${emailSummary([
          ['Event', eventName],
          ['Time', escapeEmailHtml(when)],
          ['Meeting method', method]
        ])}
        ${emailActionLink(booking.meetingUrl || booking.googleMeetLink ? `Join ${booking.meetingMethod}` : 'Open calendar event', meetingLink)}
        <p style="margin-top:18px;color:#a7afb7">Need to make a change? <a href="${escapeEmailHtml(manageLink)}" style="color:#c5f53c">Reschedule or cancel this booking</a>.</p>
      `)
    }),
    sendEmail({
      to: db.user.email,
      subject: `New booking: ${ev.name} with ${booking.inviteeName}`,
      html: emailLayout('New booking received', `
        <p>${inviteeName} booked time with you.</p>
        ${emailSummary([
          ['Event', eventName],
          ['Time', escapeEmailHtml(when)],
          ['Invitee', `${inviteeName}<br><span style="font-weight:400;color:#a7afb7">${escapeEmailHtml(booking.inviteeEmail)}</span>`],
          ['Meeting method', method]
        ])}
        ${responses.length ? `<div style="margin-top:18px"><strong>Invitee answers</strong><ul>${responses.map(line => `<li>${escapeEmailHtml(line)}</li>`).join('')}</ul></div>` : ''}
        ${emailActionLink(booking.meetingUrl || booking.googleMeetLink ? `Join ${booking.meetingMethod}` : 'Open calendar event', meetingLink)}
      `)
    })
  ]);
  return { guest, host };
}

export async function sendBookingUpdateEmails(db, booking, ev, action) {
  const when = formatBookingDateTime(booking, db);
  const actionText = action === 'cancel' ? 'canceled' : 'rescheduled';
  const title = action === 'cancel' ? 'Booking canceled' : 'Booking rescheduled';
  const subject = action === 'cancel'
    ? `Canceled: ${ev.name} with ${db.user.name}`
    : `Rescheduled: ${ev.name} with ${db.user.name}`;
  const [guest, host] = await Promise.all([
    sendEmail({
      to: booking.inviteeEmail,
      subject,
      html: emailLayout(title, `
        <p>Hi ${escapeEmailHtml(booking.inviteeName)},</p>
        <p>Your ${escapeEmailHtml(ev.name)} with ${escapeEmailHtml(db.user.name)} was ${actionText}.</p>
        ${emailSummary([
          ['Event', escapeEmailHtml(ev.name)],
          ['Status', escapeEmailHtml(actionText)],
          ...(action === 'reschedule' ? [['New time', escapeEmailHtml(when)]] : [])
        ])}
        ${action === 'reschedule' ? emailActionLink(booking.meetingUrl || booking.googleMeetLink ? `Join ${booking.meetingMethod}` : 'Open calendar event', booking.meetingUrl || booking.googleMeetLink || booking.googleCalendarHtmlLink) : ''}
      `)
    }),
    sendEmail({
      to: db.user.email,
      subject: `${title}: ${ev.name}`,
      html: emailLayout(title, `
        <p>The booking with ${escapeEmailHtml(booking.inviteeName)} was ${actionText}.</p>
        ${emailSummary([
          ['Event', escapeEmailHtml(ev.name)],
          ['Invitee', `${escapeEmailHtml(booking.inviteeName)}<br><span style="font-weight:400;color:#a7afb7">${escapeEmailHtml(booking.inviteeEmail)}</span>`],
          ['Status', escapeEmailHtml(actionText)],
          ...(action === 'reschedule' ? [['New time', escapeEmailHtml(when)]] : [])
        ])}
        ${emailActionLink('Open calendar event', booking.googleCalendarHtmlLink)}
      `)
    })
  ]);
  return { guest, host };
}

export async function sendBookingReminder(db, booking, ev) {
  const when = formatBookingDateTime(booking, db);
  const meetingLink = booking.meetingUrl || booking.googleMeetLink || booking.googleCalendarHtmlLink || '';
  const result = await sendEmail({
    to: booking.inviteeEmail,
    subject: `Reminder: ${ev.name} with ${db.user.name}`,
    html: emailLayout('Your meeting is coming up', `
      <p>Hi ${escapeEmailHtml(booking.inviteeName)},</p>
      <p>This is a reminder about your upcoming meeting with ${escapeEmailHtml(db.user.name)}.</p>
      ${emailSummary([
        ['Event', escapeEmailHtml(ev.name)],
        ['Time', escapeEmailHtml(when)],
        ['Meeting method', escapeEmailHtml(booking.meetingMethod)]
      ])}
      ${emailActionLink(booking.meetingUrl || booking.googleMeetLink ? `Join ${booking.meetingMethod}` : 'Open calendar event', meetingLink)}
      <p style="margin-top:18px;color:#a7afb7">Need to make a change? <a href="${escapeEmailHtml(publicBookingManageLink(db, booking))}" style="color:#c5f53c">Manage this booking</a>.</p>
    `)
  });
  booking.answers ||= {};
  booking.answers._email ||= {};
  booking.answers._email.reminder = {
    guest: emailDeliveryState(result),
    guestError: result?.error || '',
    at: new Date().toISOString()
  };
  return result;
}
