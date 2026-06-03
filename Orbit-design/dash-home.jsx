/* ============================================================
   Orbit dashboard — Home page
   ============================================================ */

const GRID_DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const GRID_ROWS = ['9 AM','12 PM','3 PM','6 PM'];
const GRID = [
  [1,1,1,1,1,0,0],
  [1,1,1,1,1,0,0],
  [1,1,1,1,1,0,0],
  [1,1,0,1,1,0,0],
];

function AvailabilityChart() {
  return (
    <div className="avail-chart card">
      <div className="card-head"><h3>Availability</h3><span className="muted-tag">Weekly</span></div>
      <div className="agrid">
        <div className="agrid-corner" />
        {GRID_DAYS.map(d => <div key={d} className="agrid-day">{d}</div>)}
        {GRID_ROWS.map((r, ri) => (
          <React.Fragment key={r}>
            <div className="agrid-time">{r}</div>
            {GRID_DAYS.map((d, ci) => (
              <div key={ci} className={'agrid-cell' + (GRID[ri][ci] ? ' on' : '')}>{GRID[ri][ci] ? '' : '–'}</div>
            ))}
          </React.Fragment>
        ))}
      </div>
      <div className="chart-legend">
        <span><i className="lg lg-avail" /> Available</span>
        <span><i className="lg lg-booked" /> Unavailable</span>
      </div>
    </div>
  );
}

function BookingPageCard() {
  const [copied, setCopied] = useState(false);
  const rows = [
    { label: 'Open booking page', icon: I.ext, href: 'Booking Page.html' },
    { label: 'Customize page', icon: I.edit },
    { label: 'Booking form', icon: I.events, badge: '3' },
    { label: 'Notifications & reminders', icon: I.bell },
  ];
  return (
    <div className="bookingpage card">
      <div className="card-head"><h3>Your booking page</h3></div>
      <p className="muted-p">Share this link to let people book time with you.</p>
      <div className="link-box">
        <span className="link-url">orbit.app/daniel</span>
        <button className="copy-btn" onClick={() => { copyText('https://orbit.app/daniel'); setCopied(true); setTimeout(() => setCopied(false), 1400); }}>
          {copied ? I.check : I.copy}
        </button>
      </div>
      <div className="bp-rows">
        {rows.map(r => {
          const inner = (<React.Fragment>
            <span className="bp-ico">{r.icon}</span>
            <span className="bp-label">{r.label}</span>
            {r.badge && <span className="bp-badge">{r.badge}</span>}
            <span className="bp-chev">{I.chevR}</span>
          </React.Fragment>);
          return r.href
            ? <a key={r.label} className="bp-row" href={r.href} target="_blank" rel="noreferrer">{inner}</a>
            : <button key={r.label} className="bp-row">{inner}</button>;
        })}
      </div>
    </div>
  );
}

function EventTypesMini({ setPage }) {
  return (
    <div className="card mini-card">
      <div className="card-head">
        <h3>Event types</h3>
        <button className="link-btn" onClick={() => setPage('events')}>{I.plus} New event type</button>
      </div>
      <div className="mini-list">
        {EVENT_TYPES.slice(0, 3).map(e => (
          <button key={e.id} className="ev-row" onClick={() => setPage('events')}>
            <EventIcon color={e.color} />
            <div className="ev-row-txt">
              <div className="ev-name">{e.name}</div>
              <div className="ev-sub">{e.dur} min · <span className="free">Free</span></div>
            </div>
            <span className="ev-dots">{I.dots}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function UpcomingMini({ setPage }) {
  const list = BOOKINGS.filter(b => b.status === 'upcoming').slice(0, 3);
  return (
    <div className="card mini-card">
      <div className="card-head">
        <h3>Upcoming meetings</h3>
        <button className="link-btn" onClick={() => setPage('book')}>View all</button>
      </div>
      <div className="mini-list">
        {list.map(b => (
          <div key={b.id} className="up-row">
            <div className="up-when">{fmtDate(b.date)} · {b.time}</div>
            <div className="up-title">{b.type}</div>
            <div className="up-foot">
              <Avatar name={b.name} size={22} />
              <span className="up-name">{b.name}</span>
              <span className="up-plat" style={{ color: platformColor(b.platform) }}>{I.video}{b.platform}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function IntegrationsStrip({ setPage }) {
  const connected = INTEGRATIONS.filter(i => i.connected);
  return (
    <div className="card integ-strip">
      <div className="card-head">
        <h3>Integrations</h3>
        <button className="link-btn" onClick={() => setPage('integ')}>Manage</button>
      </div>
      <div className="integ-row">
        {connected.map(i => (
          <div key={i.id} className="integ-pill">
            <span className="integ-logo" style={{ background: i.color }}>{i.t}</span>
            <div>
              <div className="integ-name">{i.name}</div>
              <div className="integ-status"><span className="dot" /> Connected</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function HomePage({ setPage }) {
  return (
    <div className="page">
      <PageHead title="Schedule command center" sub="Everything you need to run your schedule, in one place." />
      <div className="stat-row">
        <StatCard label="Upcoming" value="6" unit="Meetings" icon={I.cal} />
        <StatCard label="Bookings this month" value="24" unit="Confirmed" icon={I.trend} />
        <StatCard label="Time zone" value="PDT" unit="Los Angeles" icon={I.globe} />
      </div>
      <div className="grid-2">
        <AvailabilityChart />
        <BookingPageCard />
      </div>
      <div className="grid-2">
        <EventTypesMini setPage={setPage} />
        <UpcomingMini setPage={setPage} />
      </div>
      <IntegrationsStrip setPage={setPage} />
    </div>
  );
}

Object.assign(window, { HomePage });
