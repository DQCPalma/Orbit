/* ============================================================
   Orbit dashboard — Event Types page
   ============================================================ */

function Toggle({ on, onClick }) {
  return <button className={'toggle' + (on ? ' on' : '')} onClick={onClick}><span className="knob" /></button>;
}

function EventTypeCard({ ev, onToggle }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="card et-card">
      <div className="et-bar" style={{ background: ev.color }} />
      <div className="et-body">
        <div className="et-top">
          <EventIcon color={ev.color} />
          <Toggle on={ev.active} onClick={() => onToggle(ev.id)} />
        </div>
        <h3 className="et-name">{ev.name}</h3>
        <div className="et-meta">
          <span>{I.clock} {ev.dur} min</span>
          <span className="free">Free</span>
          <span>{I.video} {ev.location}</span>
        </div>
        <p className="et-desc">{ev.desc}</p>
        <div className="et-foot">
          <span className="et-count">{ev.bookings} bookings</span>
          <div className="et-actions">
            <button className="mini-btn" title="Copy link" onClick={() => { copyText('https://orbit.app/daniel/' + ev.slug); setCopied(true); setTimeout(() => setCopied(false), 1400); }}>{copied ? I.check : I.link}</button>
            <button className="mini-btn" title="Edit">{I.edit}</button>
            <button className="mini-btn" title="More">{I.dots}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function EventTypesPage() {
  const [items, setItems] = useState(EVENT_TYPES);
  const onToggle = (id) => setItems(xs => xs.map(x => x.id === id ? { ...x, active: !x.active } : x));
  return (
    <div className="page">
      <PageHead title="Event Types" sub="Create and manage the types of meetings people can book.">
        <button className="lime-btn head-btn">{I.plus} New event type</button>
      </PageHead>
      <div className="et-grid">
        {items.map(ev => <EventTypeCard key={ev.id} ev={ev} onToggle={onToggle} />)}
        <button className="card et-new">
          <span className="et-new-plus">{I.plus}</span>
          <span className="et-new-label">New event type</span>
          <span className="et-new-sub">Set duration, location &amp; availability</span>
        </button>
      </div>
    </div>
  );
}

Object.assign(window, { EventTypesPage, Toggle });
