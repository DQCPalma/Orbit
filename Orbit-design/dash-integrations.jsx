/* ============================================================
   Orbit dashboard — Integrations page
   ============================================================ */

function IntegrationCard({ it, onToggle }) {
  return (
    <div className={'card it-card' + (it.connected ? ' connected' : '')}>
      <div className="it-top">
        <span className="it-logo" style={{ background: it.color }}>{it.t}</span>
        {it.connected && <span className="it-badge"><span className="dot" /> Connected</span>}
      </div>
      <h3 className="it-name">{it.name}</h3>
      <div className="it-cat">{it.cat}</div>
      <p className="it-desc">{it.desc}</p>
      <button className={it.connected ? 'ghost-btn it-btn' : 'lime-btn it-btn'} onClick={() => onToggle(it.id)}>
        {it.connected ? 'Disconnect' : 'Connect'}
      </button>
    </div>
  );
}

function IntegrationsPage() {
  const [items, setItems] = useState(INTEGRATIONS);
  const [filter, setFilter] = useState('All');
  const onToggle = (id) => setItems(xs => xs.map(x => x.id === id ? { ...x, connected: !x.connected } : x));

  const cats = ['All', ...Array.from(new Set(INTEGRATIONS.map(i => i.cat)))];
  const shown = items.filter(i => filter === 'All' || i.cat === filter);
  const connectedCount = items.filter(i => i.connected).length;

  return (
    <div className="page">
      <PageHead title="Integrations" sub={`${connectedCount} apps connected · sync calendars and conferencing.`} />

      <div className="filter-chips">
        {cats.map(c => (
          <button key={c} className={'chip' + (filter === c ? ' active' : '')} onClick={() => setFilter(c)}>{c}</button>
        ))}
      </div>

      <div className="it-grid">
        {shown.map(it => <IntegrationCard key={it.id} it={it} onToggle={onToggle} />)}
      </div>
    </div>
  );
}

Object.assign(window, { IntegrationsPage });
