/* ============================================================
   Orbit dashboard — Availability page
   ============================================================ */

const TZ_LIST = [
  '(GMT-7) Pacific Time — Los Angeles',
  '(GMT-6) Mountain Time — Denver',
  '(GMT-5) Central Time — Chicago',
  '(GMT-4) Eastern Time — New York',
  '(GMT+0) London',
  '(GMT+1) Berlin',
];

function DayRow({ day, onToggle, onAdd, onRemove }) {
  return (
    <div className={'av-row' + (day.on ? '' : ' off')}>
      <div className="av-day">
        <Toggle on={day.on} onClick={() => onToggle(day.day)} />
        <span className="av-dayname">{day.day}</span>
      </div>
      <div className="av-ranges">
        {!day.on ? (
          <span className="av-unavail">Unavailable</span>
        ) : (
          <React.Fragment>
            {day.ranges.map((r, i) => (
              <div key={i} className="av-range">
                <span className="av-time">{r[0]}</span>
                <span className="av-dash">–</span>
                <span className="av-time">{r[1]}</span>
                <button className="av-x" onClick={() => onRemove(day.day, i)} title="Remove">{I.x}</button>
              </div>
            ))}
            <button className="av-add" onClick={() => onAdd(day.day)} title="Add interval">{I.plus}</button>
          </React.Fragment>
        )}
      </div>
    </div>
  );
}

function AvailabilityPage() {
  const [days, setDays] = useState(AVAILABILITY);
  const [tz, setTz] = useState(TZ_LIST[0]);

  const onToggle = (d) => setDays(xs => xs.map(x => x.day === d
    ? { ...x, on: !x.on, ranges: !x.on && x.ranges.length === 0 ? [['9:00 AM', '5:00 PM']] : x.ranges }
    : x));
  const onAdd = (d) => setDays(xs => xs.map(x => x.day === d ? { ...x, ranges: [...x.ranges, ['2:00 PM', '4:00 PM']] } : x));
  const onRemove = (d, i) => setDays(xs => xs.map(x => x.day === d ? { ...x, ranges: x.ranges.filter((_, j) => j !== i) } : x));

  const activeDays = days.filter(d => d.on).length;

  return (
    <div className="page">
      <PageHead title="Availability" sub="Set the hours you're open for bookings.">
        <button className="lime-btn head-btn">{I.check} Save changes</button>
      </PageHead>

      <div className="grid-2 av-grid">
        <div className="card av-card">
          <div className="card-head">
            <h3>Weekly hours</h3>
            <span className="muted-tag">{activeDays} days active</span>
          </div>
          <div className="av-list">
            {days.map(d => <DayRow key={d.day} day={d} onToggle={onToggle} onAdd={onAdd} onRemove={onRemove} />)}
          </div>
        </div>

        <div className="av-side">
          <div className="card av-tz">
            <div className="card-head"><h3>Time zone</h3></div>
            <p className="muted-p">Availability and bookings are shown in this time zone.</p>
            <div className="tz-field">
              {I.globe}
              <select value={tz} onChange={e => setTz(e.target.value)}>
                {TZ_LIST.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
          </div>

          <div className="card av-buffer">
            <div className="card-head"><h3>Scheduling rules</h3></div>
            <div className="rule-row">
              <div>
                <div className="rule-label">Buffer before</div>
                <div className="rule-sub">Free time before a meeting</div>
              </div>
              <div className="seg">
                {['None','5m','10m','15m'].map((o, i) => <button key={o} className={'seg-btn' + (i === 2 ? ' active' : '')}>{o}</button>)}
              </div>
            </div>
            <div className="rule-row">
              <div>
                <div className="rule-label">Buffer after</div>
                <div className="rule-sub">Free time after a meeting</div>
              </div>
              <div className="seg">
                {['None','5m','10m','15m'].map((o, i) => <button key={o} className={'seg-btn' + (i === 1 ? ' active' : '')}>{o}</button>)}
              </div>
            </div>
            <div className="rule-row">
              <div>
                <div className="rule-label">Minimum notice</div>
                <div className="rule-sub">Earliest someone can book</div>
              </div>
              <div className="seg">
                {['1h','4h','12h','24h'].map((o, i) => <button key={o} className={'seg-btn' + (i === 3 ? ' active' : '')}>{o}</button>)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { AvailabilityPage });
