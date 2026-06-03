/* ============================================================
   Orbit dashboard — shared chrome: icons, logo, sidebar, topbar
   ============================================================ */
const { useState, useEffect, useMemo, useRef } = React;

const I = {
  home:  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/></svg>,
  events:<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>,
  book:  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="m9 14 2 2 4-4"/></svg>,
  avail: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12h4M12 8v4"/></svg>,
  integ: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>,
  bell:  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>,
  plus:  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>,
  ext:   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>,
  copy:  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>,
  check: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>,
  chevR: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m9 6 6 6-6 6"/></svg>,
  chevL: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m15 6-6 6 6 6"/></svg>,
  dots:  <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>,
  clock: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>,
  video: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="6" width="13" height="12" rx="2"/><path d="m22 8-7 4 7 4V8Z"/></svg>,
  globe: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/></svg>,
  cal:   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>,
  trend: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 17 6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>,
  search:<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>,
  link:  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/></svg>,
  edit:  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>,
  user:  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>,
  x:     <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>,
};

const NAV = [
  { id: 'home',   label: 'Dashboard',   icon: I.home },
  { id: 'events', label: 'Event Types', icon: I.events },
  { id: 'book',   label: 'Bookings',    icon: I.book },
  { id: 'avail',  label: 'Availability',icon: I.avail },
  { id: 'integ',  label: 'Integrations',icon: I.integ },
];

function Logo() {
  return (
    <div className="d-logo">
      <svg viewBox="0 0 32 32" fill="none" width="30" height="30">
        <circle cx="16" cy="16" r="11" stroke="var(--lime)" strokeWidth="2.4" opacity="0.55"/>
        <circle cx="16" cy="16" r="4.5" fill="var(--lime)"/>
        <circle cx="27" cy="11" r="2.6" fill="var(--lime)"/>
      </svg>
      <span>Orbit</span>
    </div>
  );
}

function Sidebar({ page, setPage }) {
  return (
    <nav className="sidebar">
      <Logo />
      <div className="nav-list">
        {NAV.map(n => (
          <button key={n.id} className={'nav-item' + (page === n.id ? ' active' : '')} onClick={() => setPage(n.id)}>
            <span className="nav-ico">{n.icon}</span>{n.label}
          </button>
        ))}
      </div>
      <div className="side-link">
        <div className="side-link-label">Public booking link</div>
        <div className="side-link-url"><span>orbit.app/daniel</span></div>
        <a className="ghost-btn side-link-btn" href="Booking Page.html" target="_blank" rel="noreferrer">View booking page</a>
      </div>
      <div className="side-foot">
        <image-slot id="dash-avatar" class="side-avatar" shape="circle" placeholder=""></image-slot>
        <div className="side-foot-txt">
          <div className="side-name">Daniel Carter</div>
          <div className="side-sub">View profile</div>
        </div>
      </div>
    </nav>
  );
}

function TopActions() {
  return (
    <div className="top-actions">
      <button className="icon-btn" title="Notifications">{I.bell}<span className="bell-dot" /></button>
      <image-slot id="dash-avatar-top" class="top-avatar" shape="circle" placeholder=""></image-slot>
    </div>
  );
}

function PageHead({ title, sub, children }) {
  return (
    <header className="page-top">
      <div>
        <h1 className="page-title">{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      <div className="page-top-right">
        {children}
        <TopActions />
      </div>
    </header>
  );
}

/* small reusable bits */
function StatCard({ label, value, unit, icon }) {
  return (
    <div className="stat card">
      <div className="stat-top"><span className="stat-label">{label}</span><span className="stat-ico">{icon}</span></div>
      <div className="stat-value">{value}</div>
      <div className="stat-unit">{unit}</div>
    </div>
  );
}

function EventIcon({ color }) {
  return <span className="ev-ico" style={{ background: color + '22', color }}>{I.clock}</span>;
}

function Avatar({ name, size = 32, color = 'var(--lime)' }) {
  const initials = name.split(' ').map(w => w[0]).slice(0, 2).join('');
  return <span className="mono" style={{ width: size, height: size, fontSize: size * 0.4 }}>{initials}</span>;
}

function copyText(t) { navigator.clipboard && navigator.clipboard.writeText(t).catch(() => {}); }

Object.assign(window, { I, NAV, Logo, Sidebar, TopActions, PageHead, StatCard, EventIcon, Avatar, copyText,
  useState, useEffect, useMemo, useRef });
