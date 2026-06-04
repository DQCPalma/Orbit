const $ = (q, el = document) => el.querySelector(q);
const app = $('#app');
let state;
const publicSlug = location.pathname.split('/').filter(Boolean)[0] || '';
const isPublicBookingPage = Boolean(publicSlug);
let page = isPublicBookingPage ? 'guest' : (location.hash.replace('#', '') || 'home');
let modal = '';

const workspaceParam = new URLSearchParams(location.search).get('workspace');
if (!isPublicBookingPage && workspaceParam) {
  localStorage.setItem('orbit_workspace_id', workspaceParam);
  history.replaceState(null, '', `${location.pathname}${location.hash || '#home'}`);
}

const I = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/></svg>',
  events: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="m9 14 2 2 4-4"/></svg>',
  avail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M8 12h4M12 8v4"/></svg>',
  integ: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="13" height="12" rx="2"/><path d="m22 8-7 4 7 4V8Z"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>',
  trend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 17 6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>',
};

const api = async (url, options = {}) => {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const workspaceId = state?.user?.id || localStorage.getItem('orbit_workspace_id');
  if (!isPublicBookingPage && workspaceId) headers['X-Orbit-User-Id'] = workspaceId;
  const res = await fetch(url, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  if (!isPublicBookingPage && data?.user?.id) localStorage.setItem('orbit_workspace_id', data.user.id);
  if (!isPublicBookingPage && data?.state?.user?.id) localStorage.setItem('orbit_workspace_id', data.state.user.id);
  return data;
};

const fmtDate = s => new Date(`${s}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const fmtDateLong = s => new Date(`${s}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const fmtTime = t => new Date(`2026-01-01T${t}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const money = n => Number(n) > 0 ? `$${Number(n).toFixed(0)}` : 'Free';
const initials = name => name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase();
const eventById = id => state.eventTypes.find(e => e.id === id) || {};
const platformColor = p => ({ 'Google Meet': '#00897b', Zoom: '#2d8cff', 'Microsoft Teams': '#4b53bc' }[p] || '#888');
const platformTag = p => ({ 'Google Meet': 'M', Zoom: 'Z', 'Microsoft Teams': 'T' }[p] || '?');
const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

function toast(message) {
  const t = $('#toast');
  t.textContent = message;
  t.hidden = false;
  setTimeout(() => { t.hidden = true; }, 1600);
}

function go(next) {
  page = next;
  location.hash = next;
  render();
}

function logo() {
  return `
    <div class="d-logo">
      <svg viewBox="0 0 32 32" fill="none" width="30" height="30">
        <circle cx="16" cy="16" r="11" stroke="var(--lime)" stroke-width="2.4" opacity="0.55"></circle>
        <circle cx="16" cy="16" r="4.5" fill="var(--lime)"></circle>
        <circle cx="27" cy="11" r="2.6" fill="var(--lime)"></circle>
      </svg>
      <span>Orbit</span>
    </div>`;
}

function avatar(name, size = 32) {
  return `<span class="mono" style="width:${size}px;height:${size}px;font-size:${size * .4}px">${initials(name)}</span>`;
}

function sidebar() {
  const nav = [
    ['home', 'Dashboard', I.home],
    ['events', 'Event Types', I.events],
    ['bookings', 'Bookings', I.book],
    ['availability', 'Availability', I.avail],
    ['integrations', 'Integrations', I.integ],
    ['guest', 'Guest Page', I.ext],
    ['profile', 'Profile', I.edit],
  ];
  return `
    <nav class="sidebar">
      ${logo()}
      <div class="nav-list">
        ${nav.map(n => `<button data-nav="${n[0]}" class="nav-item${page === n[0] ? ' active' : ''}"><span class="nav-ico">${n[2]}</span>${n[1]}</button>`).join('')}
      </div>
      <div class="side-link">
        <div class="side-link-label">Public booking link</div>
        <div class="side-link-url"><span>${location.origin}/${state.user.slug}</span></div>
        <button class="ghost-btn side-link-btn" data-nav="guest">View booking page</button>
      </div>
      <div class="side-foot">
        ${avatar(state.user.name, 36)}
        <div class="side-foot-txt" data-nav="profile">
          <div class="side-name">${state.user.name}</div>
          <div class="side-sub">View profile</div>
        </div>
      </div>
    </nav>`;
}

function shell(content) {
  app.innerHTML = isPublicBookingPage
    ? `${content}${modal}`
    : `<div class="app">${sidebar()}<main class="main">${content}</main></div>${modal}`;
  bind();
}

function pageHead(title, sub, children = '') {
  return `
    <header class="page-top">
      <div>
        <h1 class="page-title">${title}</h1>
        ${sub ? `<p class="page-sub">${sub}</p>` : ''}
      </div>
      <div class="page-top-right">
        ${children}
        <div class="top-actions">
          <button class="icon-btn" title="Notifications">${I.bell}<span class="bell-dot"></span></button>
          ${state.user.googleLoggedIn
            ? `<button class="auth-card connected" data-action="google-login"><span class="dot"></span> Google account</button>`
            : `<button class="auth-card" data-action="google-login">Login with Google</button>`}
          <button class="auth-card${state.user.googleCalendarConnected ? ' connected' : ''}" data-action="connect-calendar">
            <span class="dot"></span> ${state.user.googleCalendarConnected ? 'Google Calendar connected' : 'Connect Google Calendar'}
          </button>
          ${avatar(state.user.name, 40)}
        </div>
      </div>
    </header>`;
}

function statCard(label, value, unit, icon) {
  return `<div class="stat card"><div class="stat-top"><span class="stat-label">${label}</span><span class="stat-ico">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-unit">${unit}</div></div>`;
}

function eventIcon(color) {
  return `<span class="ev-ico" style="background:${color}22;color:${color}">${I.clock}</span>`;
}

function home() {
  const upcoming = state.bookings.filter(b => b.status === 'upcoming');
  const revenue = state.bookings.reduce((sum, b) => sum + (b.status !== 'canceled' ? eventById(b.eventTypeId).price || 0 : 0), 0);
  shell(`
    <div class="page">
      ${pageHead('Schedule command center', 'Everything you need to run your schedule, in one place.')}
      <div class="stat-row">
        ${statCard('Upcoming', upcoming.length, 'Meetings', I.cal)}
        ${statCard('Bookings this month', state.bookings.length, 'Confirmed', I.trend)}
        ${statCard('Revenue', `$${revenue}`, 'Mock payments', I.globe)}
      </div>
      <div class="grid-2">
        ${availabilityChart()}
        ${bookingPageCard()}
      </div>
      <div class="grid-2">
        ${eventTypesMini()}
        ${upcomingMini()}
      </div>
      ${integrationsStrip()}
    </div>`);
}

function availabilityChart() {
  const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const rows = ['9 AM','12 PM','3 PM','6 PM'];
  const grid = [
    [1,1,1,1,1,0,0],
    [1,1,1,1,1,0,0],
    [1,1,1,1,1,0,0],
    [1,1,0,1,1,0,0],
  ];
  return `
    <div class="avail-chart card">
      <div class="card-head"><h3>Availability</h3><span class="muted-tag">Weekly</span></div>
      <div class="agrid">
        <div class="agrid-corner"></div>
        ${days.map(d => `<div class="agrid-day">${d}</div>`).join('')}
        ${rows.map((r, ri) => `
          <div class="agrid-time">${r}</div>
          ${days.map((_, ci) => `<div class="agrid-cell${grid[ri][ci] ? ' on' : ''}">${grid[ri][ci] ? '' : '-'}</div>`).join('')}
        `).join('')}
      </div>
      <div class="chart-legend"><span><i class="lg lg-avail"></i> Available</span><span><i class="lg lg-booked"></i> Unavailable</span></div>
    </div>`;
}

function bookingPageCard() {
  return `
    <div class="bookingpage card">
      <div class="card-head"><h3>Your booking page</h3></div>
      <p class="muted-p">Share this link to let people book time with you.</p>
      <div class="link-box">
        <span class="link-url">${location.origin}/${state.user.slug}</span>
        <button class="copy-btn" data-action="copy-link">${I.copy}</button>
      </div>
      <div class="bp-rows">
        <button class="bp-row" data-nav="guest"><span class="bp-ico">${I.ext}</span><span class="bp-label">Open booking page</span><span class="bp-chev">${I.chevR}</span></button>
        <button class="bp-row"><span class="bp-ico">${I.edit}</span><span class="bp-label">Customize page</span><span class="bp-chev">${I.chevR}</span></button>
        <button class="bp-row"><span class="bp-ico">${I.events}</span><span class="bp-label">Booking form</span><span class="bp-badge">3</span><span class="bp-chev">${I.chevR}</span></button>
        <button class="bp-row"><span class="bp-ico">${I.bell}</span><span class="bp-label">Notifications & reminders</span><span class="bp-chev">${I.chevR}</span></button>
      </div>
    </div>`;
}

function eventTypesMini() {
  return `
    <div class="card mini-card">
      <div class="card-head"><h3>Event types</h3><button class="link-btn" data-new-event>${I.plus} New event type</button></div>
      <div class="mini-list">
        ${state.eventTypes.slice(0, 3).map(e => `
          <button class="ev-row" data-nav="events">
            ${eventIcon(e.color)}
            <div class="ev-row-txt"><div class="ev-name">${e.name}</div><div class="ev-sub">${e.duration} min · <span class="free">${money(e.price)}</span></div></div>
            <span class="ev-dots">${I.dots}</span>
          </button>`).join('')}
      </div>
    </div>`;
}

function upcomingMini() {
  return `
    <div class="card mini-card">
      <div class="card-head"><h3>Upcoming meetings</h3><button class="link-btn" data-nav="bookings">View all</button></div>
      <div class="mini-list">
        ${state.bookings.filter(b => b.status === 'upcoming').slice(0, 3).map(b => {
          const e = eventById(b.eventTypeId);
          return `<div class="up-row"><div class="up-when">${fmtDate(b.date)} · ${fmtTime(b.time)}</div><div class="up-title">${e.name}</div><div class="up-foot">${avatar(b.inviteeName, 22)}<span class="up-name">${b.inviteeName}</span><span class="up-plat" style="color:${platformColor(b.meetingMethod)}">${I.video}${b.meetingMethod}</span></div></div>`;
        }).join('')}
      </div>
    </div>`;
}

function integrationsStrip() {
  return `
    <div class="card integ-strip">
      <div class="card-head"><h3>Integrations</h3><button class="link-btn" data-nav="integrations">Manage</button></div>
      <div class="integ-row">
        ${state.integrations.filter(i => i.connected).slice(0, 4).map(i => `<div class="integ-pill"><span class="integ-logo" style="background:${integrationColor(i.id)}">${integrationTag(i.name)}</span><div><div class="integ-name">${i.name}</div><div class="integ-status"><span class="dot"></span> Connected</div></div></div>`).join('')}
      </div>
    </div>`;
}

function events() {
  shell(`
    <div class="page">
      ${pageHead('Event Types', 'Create and manage the types of meetings people can book.', `<button class="lime-btn head-btn" data-new-event>${I.plus} New event type</button>`)}
      <div class="et-grid">
        ${state.eventTypes.map(eventTypeCard).join('')}
        <button class="card et-new" data-new-event><span class="et-new-plus">${I.plus}</span><span class="et-new-label">New event type</span><span class="et-new-sub">Set duration, price, location & availability</span></button>
      </div>
    </div>`);
}

function eventTypeCard(e) {
  return `
    <div class="card et-card">
      <div class="et-bar" style="background:${e.color}"></div>
      <div class="et-body">
        <div class="et-top">${eventIcon(e.color)}<button class="toggle${e.active ? ' on' : ''}" data-toggle-event="${e.id}"><span class="knob"></span></button></div>
        <h3 class="et-name">${e.name}</h3>
        <div class="et-meta"><span>${I.clock} ${e.duration} min</span><span class="free">${money(e.price)}</span><span>${I.video} ${e.location}</span></div>
        <p class="et-desc">${e.description}</p>
        <div class="et-foot">
          <span class="et-count">${state.bookings.filter(b => b.eventTypeId === e.id).length} bookings</span>
          <div class="et-actions">
            <button class="mini-btn" title="Copy link" data-copy-event="${e.slug}">${I.link}</button>
            <button class="mini-btn" title="Edit" data-edit-event="${e.id}">${I.edit}</button>
            <button class="mini-btn" title="More">${I.dots}</button>
          </div>
        </div>
      </div>
    </div>`;
}

function bookings() {
  const active = sessionStorage.getItem('bookingTab') || 'upcoming';
  const tabs = ['upcoming', 'past', 'canceled'];
  const q = sessionStorage.getItem('bookingSearch') || '';
  const list = state.bookings
    .filter(b => b.status === active)
    .filter(b => !q || `${b.inviteeName} ${b.inviteeEmail} ${eventById(b.eventTypeId).name}`.toLowerCase().includes(q.toLowerCase()));
  const groups = {};
  list.forEach(b => { (groups[b.date] ||= []).push(b); });
  const dates = Object.keys(groups).sort((a, b) => active === 'past' ? b.localeCompare(a) : a.localeCompare(b));
  shell(`
    <div class="page">
      ${pageHead('Bookings', 'Every scheduled meeting in one place.', `<div class="search-box">${I.search}<input id="bookingSearch" placeholder="Search bookings..." value="${escapeHtml(q)}"></div>`)}
      <div class="tabs">${tabs.map(t => `<button class="tab${active === t ? ' active' : ''}" data-tab="${t}">${cap(t)}<span class="tab-count">${state.bookings.filter(b => b.status === t).length}</span></button>`).join('')}</div>
      ${dates.length ? dates.map(d => `<div class="book-group"><div class="book-date">${fmtDateLong(d)}</div><div class="card book-list">${groups[d].map(bookingRow).join('')}</div></div>`).join('') : `<div class="empty card">No ${active} bookings${q ? ' match your search' : ''}.</div>`}
    </div>`);
}

function bookingEmailStatus(b) {
  const email = b.answers?._email || {};
  const latest = email.reschedule || email.cancel || email.confirmation;
  if (!latest) return '';
  const states = [latest.guest, latest.host].filter(Boolean);
  if (states.includes('failed')) return ' · Email failed';
  if (states.includes('sent')) return ' · Email sent';
  if (states.length && states.every(s => s === 'skipped')) return ' · Email skipped';
  return '';
}

function bookingRow(b) {
  const e = eventById(b.eventTypeId);
  const email = bookingEmailStatus(b);
  const sync = b.calendarSyncStatus === 'synced' ? ' · Calendar synced' : b.calendarSyncStatus === 'failed' ? ' · Calendar sync failed' : '';
  return `
    <div class="book-row">
      <div class="book-time"><span class="bt-main">${fmtTime(b.time)}</span><span class="bt-dur">${e.duration} min</span></div>
      <span class="book-bar" style="background:${e.color}"></span>
      <div class="book-mid">
        <div class="book-type">${e.name} with ${b.inviteeName}</div>
        <div class="book-who">${avatar(b.inviteeName, 22)}<span class="book-name">${b.inviteeName}</span><span class="book-email">${b.inviteeEmail}</span></div>
        ${b.googleCalendarHtmlLink ? `<div class="book-who"><a class="link-btn" href="${b.googleCalendarHtmlLink}" target="_blank" rel="noreferrer">Open Google Calendar event</a></div>` : ''}
      </div>
      <span class="book-plat" style="color:${platformColor(b.meetingMethod)}">${I.video}${b.meetingMethod}${sync}${email}</span>
      ${b.status === 'upcoming'
        ? `<div class="book-actions"><button class="ghost-btn sm" data-reschedule="${b.id}">Reschedule</button><button class="ghost-btn sm danger" data-cancel="${b.id}">Cancel</button></div>`
        : `<span class="book-status ${b.status}">${b.status === 'past' ? 'Completed' : 'Canceled'}</span>`}
    </div>`;
}

function availability() {
  shell(`
    <div class="page">
      ${pageHead('Availability', `Set the hours you're open for bookings.`, `<button class="lime-btn head-btn" data-save-availability>${I.check} Save changes</button>`)}
      <div class="grid-2 av-grid">
        <div class="card av-card">
          <div class="card-head"><h3>Weekly hours</h3><span class="muted-tag">${state.availability.weekly.filter(d => d.enabled).length} days active</span></div>
          <div class="av-list">
            ${state.availability.weekly.map(dayRow).join('')}
          </div>
        </div>
        <div class="av-side">
          <div class="card av-tz">
            <div class="card-head"><h3>Time zone</h3></div>
            <p class="muted-p">Availability and bookings are shown in this time zone.</p>
            <div class="tz-field">${I.globe}<select id="timezone">${['Europe/Lisbon','America/Los_Angeles','America/New_York','Europe/London'].map(t => `<option>${t}</option>`).join('')}</select></div>
          </div>
          <div class="card av-buffer">
            <div class="card-head"><h3>Scheduling rules</h3></div>
            ${ruleRow('Buffer before', 'Free time before a meeting', 'bufferBefore', state.availability.rules.bufferBefore)}
            ${ruleRow('Buffer after', 'Free time after a meeting', 'bufferAfter', state.availability.rules.bufferAfter)}
            ${ruleRow('Minimum notice', 'Earliest someone can book', 'minimumNoticeHours', state.availability.rules.minimumNoticeHours)}
          </div>
        </div>
      </div>
    </div>`);
  $('#timezone').value = state.availability.timezone;
}

function dayRow(w) {
  return `
    <div class="av-row${w.enabled ? '' : ' off'}" data-day="${w.day}">
      <div class="av-day"><button class="toggle${w.enabled ? ' on' : ''}" data-av-toggle="${w.day}"><span class="knob"></span></button><span class="av-dayname">${dayNames[w.day]}</span></div>
      <div class="av-ranges">
        ${w.enabled
          ? (w.ranges.length ? w.ranges : [['09:00','17:00']]).map(r => `<div class="av-range"><input class="inline-input" data-start value="${r[0]}"><span class="av-dash">-</span><input class="inline-input" data-end value="${r[1]}"><button class="av-x" data-remove-range="${w.day}">${I.x}</button></div>`).join('') + `<button class="av-add" data-add-range="${w.day}" title="Add interval">${I.plus}</button>`
          : '<span class="av-unavail">Unavailable</span>'}
      </div>
    </div>`;
}

function ruleRow(label, sub, id, value) {
  return `<div class="rule-row"><div><div class="rule-label">${label}</div><div class="rule-sub">${sub}</div></div><input class="inline-input" id="${id}" type="number" min="0" value="${value}" style="max-width:95px"></div>`;
}

function integrations() {
  const cats = ['All', ...new Set(state.integrations.map(i => i.category))];
  const filter = sessionStorage.getItem('integrationFilter') || 'All';
  const shown = state.integrations.filter(i => filter === 'All' || i.category === filter);
  shell(`
    <div class="page">
      ${pageHead('Integrations', `${state.integrations.filter(i => i.connected).length} apps connected · sync calendars, conferencing, payments and automations.`)}
      <div class="filter-chips">${cats.map(c => `<button class="chip${filter === c ? ' active' : ''}" data-filter="${c}">${c}</button>`).join('')}</div>
      <div class="it-grid">
        ${shown.map(i => `
          <div class="card it-card${i.connected ? ' connected' : ''}">
            <div class="it-top"><span class="it-logo" style="background:${integrationColor(i.id)}">${integrationTag(i.name)}</span>${i.connected ? '<span class="it-badge"><span class="dot"></span> Connected</span>' : ''}</div>
            <h3 class="it-name">${i.name}</h3>
            <div class="it-cat">${i.category}</div>
            <p class="it-desc">${i.description}</p>
            <button class="${i.connected ? 'ghost-btn' : 'lime-btn'} it-btn" data-toggle-integration="${i.id}">${i.connected ? 'Disconnect' : 'Connect'}</button>
          </div>`).join('')}
      </div>
    </div>`);
}

function profile() {
  const timezones = ['Europe/Lisbon','America/Los_Angeles','America/New_York','Europe/London','Europe/Paris','UTC'];
  shell(`
    <div class="page">
      ${pageHead('Profile', 'Set how your public booking page appears to guests.', `<button class="lime-btn head-btn" data-save-profile>${I.check} Save profile</button>`)}
      <div class="grid-2 av-grid">
        <form id="profileForm" class="card av-card form-stack">
          <div class="card-head"><h3>Public identity</h3><span class="muted-tag">Workspace</span></div>
          <label>Name<input class="form-input" name="name" required value="${escapeHtml(state.user.name)}"></label>
          <label>Title<input class="form-input" name="title" value="${escapeHtml(state.user.title || '')}" placeholder="Product Consultant"></label>
          <label>Booking link<input class="form-input" name="slug" required value="${escapeHtml(state.user.slug)}"></label>
          <label>Timezone<select class="form-select" name="timezone">${timezones.map(t => `<option>${t}</option>`).join('')}</select></label>
        </form>
        <div class="av-side">
          <div class="card bookingpage">
            <div class="card-head"><h3>Public page</h3></div>
            <p class="muted-p">Guests use this link to book your available event types.</p>
            <div class="link-box"><span class="link-url">${location.origin}/${state.user.slug}</span><button class="copy-btn" data-action="copy-link">${I.copy}</button></div>
            <button class="lime-btn head-btn" data-open-public>${I.ext} Open public page</button>
          </div>
          <div class="card mini-card">
            <div class="card-head"><h3>Google</h3></div>
            <div class="integ-row">
              <div class="integ-pill"><span class="integ-logo" style="background:#34a853">G</span><div><div class="integ-name">Google account</div><div class="integ-status"><span class="dot"></span> ${state.user.googleLoggedIn ? 'Connected' : 'Not connected'}</div></div></div>
              <div class="integ-pill"><span class="integ-logo" style="background:#4285f4">31</span><div><div class="integ-name">Google Calendar</div><div class="integ-status"><span class="dot"></span> ${state.user.googleCalendarConnected ? 'Connected' : 'Not connected'}</div></div></div>
            </div>
          </div>
        </div>
      </div>
    </div>`);
  $('[name="timezone"]').value = state.user.timezone || state.availability.timezone;
}

function onboarding() {
  const timezones = ['Europe/Lisbon','America/Los_Angeles','America/New_York','Europe/London','Europe/Paris','UTC'];
  const weekdays = [1, 2, 3, 4, 5];
  const enabledDays = new Set((state.availability.weekly || []).filter(w => w.enabled).map(w => Number(w.day)));
  const firstRange = state.availability.weekly.find(w => w.enabled)?.ranges?.[0] || ['09:00', '17:00'];
  shell(`
    <div class="booking-page">
      <div class="page" style="max-width:1120px;margin:0 auto">
        <header class="page-top">
          <div>
            <h1 class="page-title">Set up your workspace</h1>
            <p class="page-sub">A quick pass so your booking page feels like yours before guests see it.</p>
          </div>
          <button class="auth-card${state.user.googleCalendarConnected ? ' connected' : ''}" data-action="connect-calendar">
            <span class="dot"></span> ${state.user.googleCalendarConnected ? 'Google Calendar connected' : 'Connect Google Calendar'}
          </button>
        </header>
        <form id="onboardingForm" class="grid-2 av-grid">
          <section class="card av-card form-stack">
            <div class="card-head"><h3>Profile</h3><span class="muted-tag">Step 1</span></div>
            <label>Name<input class="form-input" name="name" required value="${escapeHtml(state.user.name)}"></label>
            <label>Title<input class="form-input" name="title" value="${escapeHtml(state.user.title || '')}" placeholder="Consultant, Coach, Founder"></label>
            <label>Booking link<input class="form-input" name="slug" required value="${escapeHtml(state.user.slug)}"></label>
            <label>Timezone<select class="form-select" name="timezone">${timezones.map(t => `<option>${t}</option>`).join('')}</select></label>
          </section>
          <section class="av-side">
            <div class="card av-buffer form-stack">
              <div class="card-head"><h3>Availability</h3><span class="muted-tag">Step 2</span></div>
              <div class="filter-chips">
                ${weekdays.map(day => `<button type="button" class="chip${enabledDays.has(day) ? ' active' : ''}" data-onboard-day="${day}">${dayNames[day].slice(0, 3)}</button>`).join('')}
              </div>
              <div class="form-2">
                <label>Start<input class="form-input" name="start" type="time" value="${firstRange[0]}"></label>
                <label>End<input class="form-input" name="end" type="time" value="${firstRange[1]}"></label>
              </div>
              <div class="form-2">
                <label>Buffer<input class="form-input" name="bufferBefore" type="number" min="0" value="${state.availability.rules.bufferBefore}"></label>
                <label>Notice hours<input class="form-input" name="minimumNoticeHours" type="number" min="0" value="${state.availability.rules.minimumNoticeHours}"></label>
              </div>
            </div>
            <div class="card mini-card">
              <div class="card-head"><h3>Starter event types</h3><span class="muted-tag">Step 3</span></div>
              <div class="mini-list">
                ${state.eventTypes.slice(0, 3).map(e => `
                  <label class="ev-row" style="cursor:pointer">
                    ${eventIcon(e.color)}
                    <div class="ev-row-txt"><div class="ev-name">${e.name}</div><div class="ev-sub">${e.duration} min · ${money(e.price)}</div></div>
                    <input type="checkbox" name="eventTypes" value="${e.slug}" ${e.active ? 'checked' : ''}>
                  </label>`).join('')}
              </div>
              <button class="lime-btn confirm-btn" data-complete-onboarding>${I.check} Finish setup</button>
            </div>
          </section>
        </form>
      </div>
    </div>`);
  $('[name="timezone"]').value = state.user.timezone || state.availability.timezone;
}

async function guest(eventTypeId, selectedDate = '2026-06-08', selectedTime = '') {
  const ev = state.eventTypes.find(e => e.id === eventTypeId) || state.eventTypes.find(e => e.active) || state.eventTypes[0];
  const slotUrl = isPublicBookingPage
    ? `/api/public/${state.user.slug}/slots?eventTypeId=${ev.id}&date=${selectedDate}`
    : `/api/slots?eventTypeId=${ev.id}&date=${selectedDate}`;
  const { slots } = await api(slotUrl);
  selectedTime ||= slots[0] || '';
  const dates = Array.from({ length: 28 }, (_, i) => {
    const d = new Date('2026-06-08T00:00:00');
    d.setDate(d.getDate() + i);
    return d.toISOString().slice(0, 10);
  });
  shell(`
    <div class="booking-page">
      <div class="booking-shell">
        <section class="identity">
          <div class="logo">
            <svg class="logo-mark" viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="11" stroke="var(--lime)" stroke-width="2.4" opacity="0.55"></circle><circle cx="16" cy="16" r="4.5" fill="var(--lime)"></circle><circle cx="27" cy="11" r="2.6" fill="var(--lime)"></circle></svg>
            <div class="logo-word">Orbit</div>
          </div>
          <div class="profile-row"><div class="profile-pic">${avatar(state.user.name, 62)}</div><div><div class="profile-name">${state.user.name}</div><div class="profile-title">${state.user.title}</div></div></div>
          <label class="field-label">Event type</label>
          <select id="guestEvent" class="form-select">${state.eventTypes.filter(e => e.active).map(e => `<option value="${e.id}">${e.name} · ${money(e.price)}</option>`).join('')}</select>
          <h1 class="event-title">${ev.name}</h1>
          <div class="event-meta"><span>${I.clock} ${ev.duration} min</span><span class="price">${money(ev.price)}</span><span>${I.video} ${ev.location}</span></div>
          <p class="event-desc">${ev.description}</p>
          <div class="included">
            <h4>Included</h4>
            <ul>
              <li><span class="check">${I.check}</span> Calendar invite with reschedule and cancellation options</li>
              <li><span class="check">${I.check}</span> Automatic reminders and video meeting link</li>
              <li><span class="check">${I.check}</span> Secure mock payment for paid appointments</li>
            </ul>
          </div>
        </section>
        <section class="scheduler">
          <div class="sched-head"><h2>Select a date & time</h2></div>
          <label class="field-label">Time zone</label>
          <select class="tz-select" id="guestTz"><option>${state.availability.timezone}</option><option>America/New_York</option><option>America/Los_Angeles</option><option>Europe/London</option></select>
          <div class="cal">
            <div class="cal-head"><div class="cal-title">June 2026</div></div>
            <div class="cal-grid">
              ${['SUN','MON','TUE','WED','THU','FRI','SAT'].map(d => `<div class="cal-dow">${d}</div>`).join('')}
              ${dates.map(d => `<button class="cal-day avail${d === selectedDate ? ' selected' : ''}" data-guest-date="${d}">${new Date(`${d}T00:00:00`).getDate()}</button>`).join('')}
            </div>
          </div>
          <div class="slots-title">${fmtDateLong(selectedDate)}</div>
          <div class="slots">${slots.length ? slots.map(s => `<button class="slot${s === selectedTime ? ' selected' : ''}" data-guest-time="${s}">${fmtTime(s)}</button>`).join('') : '<p class="muted-p">No slots available for this day.</p>'}</div>
          <div class="divider"></div>
          <form id="bookingForm" class="form-grid">
            <div class="form-head"><span class="badge">${I.home}</span><h3>Your information</h3></div>
            <div class="row-2"><label><span class="field-label">Full name</span><input class="form-input" name="inviteeName" required value="Alex Morgan"></label><label><span class="field-label">Email</span><input class="form-input" name="inviteeEmail" type="email" required value="alex@example.com"></label></div>
            <label><span class="field-label">What would you like to focus on?</span><select class="form-select" name="focus"><option>Project planning</option><option>Sales process</option><option>Hiring</option></select></label>
            <label><span class="field-label">Anything else we should know?</span><textarea class="form-textarea" name="notes">Looking forward to the call.</textarea></label>
            <div>
              <label class="field-label">How would you like to meet?</label>
              <div class="meet-opts">${['Google Meet','Zoom','Microsoft Teams'].map((m, i) => `<button type="button" class="meet${i === 0 ? ' selected' : ''}" data-meet="${m}"><span class="ico" style="background:${platformColor(m)}">${platformTag(m)}</span>${m}</button>`).join('')}</div>
            </div>
            <div class="summary"><div class="summary-line"><span>${ev.name}</span><strong>${money(ev.price)}</strong></div><div class="summary-line"><span>${fmtDate(selectedDate)} · ${selectedTime ? fmtTime(selectedTime) : 'No time selected'}</span><span>${ev.duration} min</span></div></div>
            <button class="lime lime-btn confirm-btn" ${selectedTime ? '' : 'disabled'}>Confirm booking</button>
            <div class="confirm-note">We'll send a calendar invite with reschedule and cancellation options.</div>
          </form>
        </section>
      </div>
    </div>`);
  $('#guestEvent').value = ev.id;
  $('#guestEvent').onchange = e => guest(e.target.value, selectedDate);
  document.querySelectorAll('[data-guest-date]').forEach(b => b.onclick = () => guest(ev.id, b.dataset.guestDate));
  document.querySelectorAll('[data-guest-time]').forEach(b => b.onclick = () => {
    selectedTime = b.dataset.guestTime;
    document.querySelectorAll('[data-guest-time]').forEach(x => x.classList.remove('selected'));
    b.classList.add('selected');
    const confirm = $('#bookingForm .confirm-btn');
    if (confirm) confirm.disabled = false;
  });
  document.querySelectorAll('[data-meet]').forEach(b => b.onclick = () => {
    document.querySelectorAll('[data-meet]').forEach(x => x.classList.remove('selected'));
    b.classList.add('selected');
  });
  $('#bookingForm').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const bookingUrl = isPublicBookingPage ? `/api/public/${state.user.slug}/bookings` : '/api/bookings';
    const result = await api(bookingUrl, { method: 'POST', body: {
      eventTypeId: ev.id,
      date: selectedDate,
      time: selectedTime,
      inviteeName: fd.get('inviteeName'),
      inviteeEmail: fd.get('inviteeEmail'),
      meetingMethod: $('[data-meet].selected').dataset.meet,
      answers: { focus: fd.get('focus'), notes: fd.get('notes') }
    }});
    state = result.state;
    toast('Booking confirmed');
    modal = `<div class="modal-backdrop"><div class="modal confirmation"><div class="conf-check">${I.check}</div><h2 class="conf-h">Booking confirmed</h2><p class="conf-sub">A calendar invite is on its way to <b>${fd.get('inviteeEmail')}</b> with the meeting link and options to reschedule or cancel.</p><button class="lime-btn head-btn" data-close-modal>Done</button></div></div>`;
    guest(ev.id, selectedDate);
  };
}

function openEventModal(id) {
  const ev = state.eventTypes.find(e => e.id === id) || { name: '', duration: 30, price: 0, location: 'Google Meet', description: '' };
  modal = `
    <div class="modal-backdrop">
      <div class="modal">
        <h2>${id ? 'Edit' : 'New'} event type</h2>
        <form id="eventForm" data-id="${id || ''}" class="form-stack">
          <label>Name<input name="name" required value="${escapeHtml(ev.name)}"></label>
          <div class="form-2"><label>Duration<input name="duration" type="number" required value="${ev.duration}"></label><label>Price<input name="price" type="number" value="${ev.price || 0}"></label></div>
          <label>Location<select name="location"><option>Google Meet</option><option>Zoom</option><option>Microsoft Teams</option></select></label>
          <label>Description<textarea name="description">${escapeHtml(ev.description || '')}</textarea></label>
          <div class="modal-actions"><button type="button" class="ghost-btn head-btn" data-close-modal>Cancel</button><button class="lime lime-btn head-btn">Save</button></div>
        </form>
      </div>
    </div>`;
  render();
  $('[name="location"]').value = ev.location || 'Google Meet';
}

async function saveEvent(e) {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  const id = e.currentTarget.dataset.id;
  const payload = Object.fromEntries(fd.entries());
  state = await api(id ? `/api/event-types/${id}` : '/api/event-types', { method: id ? 'PATCH' : 'POST', body: payload });
  modal = '';
  toast('Event type saved');
  render();
}

async function saveAvailability() {
  const weekly = state.availability.weekly.map(w => {
    const row = $(`[data-day="${w.day}"]`);
    return {
      day: w.day,
      enabled: row.querySelector('.toggle').classList.contains('on'),
      ranges: [...row.querySelectorAll('.av-range')].map(r => [r.querySelector('[data-start]').value, r.querySelector('[data-end]').value])
    };
  });
  state = await api('/api/availability', { method: 'PUT', body: {
    timezone: $('#timezone').value,
    rules: {
      bufferBefore: Number($('#bufferBefore').value),
      bufferAfter: Number($('#bufferAfter').value),
      minimumNoticeHours: Number($('#minimumNoticeHours').value)
    },
    weekly
  }});
  toast('Availability saved');
  render();
}

async function saveProfile(e) {
  e?.preventDefault();
  const form = $('#profileForm');
  const fd = new FormData(form);
  try {
    state = await api('/api/profile', { method: 'PATCH', body: Object.fromEntries(fd.entries()) });
    toast('Profile saved');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function completeOnboarding(e) {
  e?.preventDefault();
  const form = $('#onboardingForm');
  const fd = new FormData(form);
  const days = [...document.querySelectorAll('[data-onboard-day].active')].map(b => Number(b.dataset.onboardDay));
  const eventTypes = fd.getAll('eventTypes');
  try {
    state = await api('/api/onboarding', { method: 'POST', body: {
      profile: {
        name: fd.get('name'),
        title: fd.get('title'),
        slug: fd.get('slug'),
        timezone: fd.get('timezone')
      },
      availability: {
        days,
        start: fd.get('start'),
        end: fd.get('end'),
        bufferBefore: Number(fd.get('bufferBefore')),
        bufferAfter: Number(fd.get('bufferBefore')),
        minimumNoticeHours: Number(fd.get('minimumNoticeHours'))
      },
      eventTypes
    }});
    page = 'home';
    location.hash = 'home';
    toast('Workspace ready');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function googleOAuthReady() {
  try {
    const status = await api('/api/oauth/google/status');
    return status.clientIdConfigured && status.clientSecretConfigured;
  } catch {
    return false;
  }
}

async function startGoogleLogin() {
  if (await googleOAuthReady()) {
    window.location.href = '/api/auth/google';
    return;
  }
  state = await api('/api/auth/google', { method: 'POST' });
  toast('Google Client Secret needed for real login');
  render();
}

async function startGoogleCalendarConnect() {
  if (await googleOAuthReady()) {
    window.location.href = '/api/integrations/google-calendar';
    return;
  }
  state = await api('/api/integrations/google-calendar/connect', { method: 'POST' });
  toast('Google Client Secret needed for real calendar sync');
  render();
}

function bind() {
  document.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => go(b.dataset.nav));
  document.querySelectorAll('[data-action="google-login"]').forEach(b => b.onclick = startGoogleLogin);
  document.querySelectorAll('[data-action="connect-calendar"]').forEach(b => b.onclick = startGoogleCalendarConnect);
  document.querySelectorAll('[data-action="copy-link"]').forEach(b => b.onclick = async () => { await navigator.clipboard?.writeText(`${location.origin}/${state.user.slug}`); toast('Booking link copied'); });
  document.querySelectorAll('[data-copy-event]').forEach(b => b.onclick = async () => { await navigator.clipboard?.writeText(`${location.origin}/${state.user.slug}`); toast('Event link copied'); });
  document.querySelectorAll('[data-new-event]').forEach(b => b.onclick = () => openEventModal());
  document.querySelectorAll('[data-edit-event]').forEach(b => b.onclick = () => openEventModal(b.dataset.editEvent));
  document.querySelectorAll('[data-toggle-event]').forEach(b => b.onclick = async () => { const ev = state.eventTypes.find(e => e.id === b.dataset.toggleEvent); state = await api(`/api/event-types/${ev.id}`, { method: 'PATCH', body: { active: !ev.active } }); toast('Event updated'); render(); });
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { sessionStorage.setItem('bookingTab', b.dataset.tab); render(); });
  const search = $('#bookingSearch');
  if (search) search.oninput = () => { sessionStorage.setItem('bookingSearch', search.value); bookings(); };
  document.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => { state = await api(`/api/bookings/${b.dataset.cancel}`, { method: 'PATCH', body: { action: 'cancel' } }); toast('Booking canceled'); render(); });
  document.querySelectorAll('[data-reschedule]').forEach(b => b.onclick = async () => { state = await api(`/api/bookings/${b.dataset.reschedule}`, { method: 'PATCH', body: { action: 'reschedule', date: '2026-06-09', time: '09:00' } }); toast('Booking rescheduled'); render(); });
  document.querySelectorAll('[data-av-toggle]').forEach(b => b.onclick = () => { const day = state.availability.weekly.find(w => w.day === Number(b.dataset.avToggle)); day.enabled = !day.enabled; if (day.enabled && !day.ranges.length) day.ranges = [['09:00','17:00']]; render(); });
  document.querySelectorAll('[data-add-range]').forEach(b => b.onclick = () => { const day = state.availability.weekly.find(w => w.day === Number(b.dataset.addRange)); day.ranges.push(['14:00','16:00']); render(); });
  document.querySelectorAll('[data-remove-range]').forEach(b => b.onclick = () => { const day = state.availability.weekly.find(w => w.day === Number(b.dataset.removeRange)); day.ranges.pop(); render(); });
  document.querySelectorAll('[data-save-availability]').forEach(b => b.onclick = saveAvailability);
  document.querySelectorAll('[data-save-profile]').forEach(b => b.onclick = saveProfile);
  document.querySelectorAll('[data-open-public]').forEach(b => b.onclick = () => window.open(`/${state.user.slug}`, '_blank'));
  document.querySelectorAll('[data-onboard-day]').forEach(b => b.onclick = () => b.classList.toggle('active'));
  document.querySelectorAll('[data-complete-onboarding]').forEach(b => b.onclick = completeOnboarding);
  document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { sessionStorage.setItem('integrationFilter', b.dataset.filter); render(); });
  document.querySelectorAll('[data-toggle-integration]').forEach(b => b.onclick = async () => { state = await api('/api/integrations/toggle', { method: 'POST', body: { id: b.dataset.toggleIntegration } }); toast('Integration updated'); render(); });
  document.querySelectorAll('[data-close-modal]').forEach(b => b.onclick = () => { modal = ''; render(); });
  const eventForm = $('#eventForm');
  if (eventForm) eventForm.onsubmit = saveEvent;
  const profileForm = $('#profileForm');
  if (profileForm) profileForm.onsubmit = saveProfile;
  const onboardingForm = $('#onboardingForm');
  if (onboardingForm) onboardingForm.onsubmit = completeOnboarding;
}

function render() {
  if (!isPublicBookingPage && state.user.googleLoggedIn && !state.user.onboardingCompleted && page !== 'onboarding') {
    page = 'onboarding';
    location.hash = 'onboarding';
  }
  if (page === 'onboarding') return onboarding();
  if (page === 'home') return home();
  if (page === 'events') return events();
  if (page === 'bookings') return bookings();
  if (page === 'availability') return availability();
  if (page === 'integrations') return integrations();
  if (page === 'guest') return guest();
  if (page === 'profile') return profile();
  return home();
}

function integrationTag(name) {
  if (name.includes('Google Calendar')) return '31';
  if (name.includes('Google Meet')) return 'M';
  if (name.includes('Microsoft')) return 'T';
  return name[0];
}

function integrationColor(id) {
  return {
    'google-calendar': '#4285f4',
    zoom: '#2d8cff',
    'google-meet': '#00897b',
    teams: '#4b53bc',
    stripe: '#635bff'
  }[id] || '#777';
}

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
}

window.addEventListener('hashchange', () => {
  page = location.hash.replace('#', '') || 'home';
  render();
});

state = await api(isPublicBookingPage ? `/api/public/${publicSlug}/state` : '/api/state');
render();
