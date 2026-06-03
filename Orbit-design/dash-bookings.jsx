/* ============================================================
   Orbit dashboard — Bookings page
   ============================================================ */

function BookingsPage() {
  const [tab, setTab] = useState('upcoming');
  const [q, setQ] = useState('');
  const tabs = [
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'past', label: 'Past' },
    { id: 'canceled', label: 'Canceled' },
  ];
  const counts = {
    upcoming: BOOKINGS.filter(b => b.status === 'upcoming').length,
    past: BOOKINGS.filter(b => b.status === 'past').length,
    canceled: BOOKINGS.filter(b => b.status === 'canceled').length,
  };
  const list = BOOKINGS.filter(b => b.status === tab)
    .filter(b => !q || (b.name + b.email + b.type).toLowerCase().includes(q.toLowerCase()));

  // group by date
  const groups = {};
  list.forEach(b => { (groups[b.date] = groups[b.date] || []).push(b); });
  const dates = Object.keys(groups).sort((a, b) => tab === 'past' ? b.localeCompare(a) : a.localeCompare(b));

  return (
    <div className="page">
      <PageHead title="Bookings" sub="Every scheduled meeting in one place.">
        <div className="search-box">
          {I.search}
          <input placeholder="Search bookings…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
      </PageHead>

      <div className="tabs">
        {tabs.map(t => (
          <button key={t.id} className={'tab' + (tab === t.id ? ' active' : '')} onClick={() => setTab(t.id)}>
            {t.label}<span className="tab-count">{counts[t.id]}</span>
          </button>
        ))}
      </div>

      {dates.length === 0 ? (
        <div className="empty card">No {tab} bookings{q ? ' match your search' : ''}.</div>
      ) : dates.map(date => (
        <div key={date} className="book-group">
          <div className="book-date">{fmtDateLong(date)}</div>
          <div className="card book-list">
            {groups[date].map(b => (
              <div key={b.id} className="book-row">
                <div className="book-time">
                  <span className="bt-main">{b.time}</span>
                  <span className="bt-dur">{b.dur} min</span>
                </div>
                <span className="book-bar" style={{ background: b.color }} />
                <div className="book-mid">
                  <div className="book-type">{b.type}</div>
                  <div className="book-who">
                    <Avatar name={b.name} size={22} />
                    <span className="book-name">{b.name}</span>
                    <span className="book-email">{b.email}</span>
                  </div>
                </div>
                <span className="book-plat" style={{ color: platformColor(b.platform) }}>{I.video}{b.platform}</span>
                {b.status === 'upcoming' ? (
                  <div className="book-actions">
                    <button className="ghost-btn sm">Reschedule</button>
                    <button className="ghost-btn sm danger">Cancel</button>
                  </div>
                ) : (
                  <span className={'book-status ' + b.status}>{b.status === 'past' ? 'Completed' : 'Canceled'}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

Object.assign(window, { BookingsPage });
