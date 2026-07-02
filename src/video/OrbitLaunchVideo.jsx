import React from 'react';
import {Audio} from '@remotion/media';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

const C = {
  bg: '#050506',
  panel: '#0d0e10',
  panel2: '#15161a',
  panel3: '#1d1e23',
  inset: '#09090b',
  border: 'rgba(255,255,255,0.08)',
  border2: 'rgba(255,255,255,0.14)',
  text: '#f4f4f3',
  text2: '#b3b3b6',
  muted: '#76767c',
  lime: '#c5f53c',
  limeSoft: 'rgba(197,245,60,0.14)',
  onLime: '#0c1400',
  blue: '#7dd3fc',
  pink: '#f0abfc',
};

const eventTypes = [
  {name: 'Discovery Call', duration: '30 min', price: 'Free', color: C.lime},
  {name: 'Strategy Session', duration: '60 min', price: '$150', color: C.blue},
  {name: 'Implementation Call', duration: '90 min', price: '$250', color: C.pink},
];

const bookings = [
  {time: '9:00 AM', dur: '60 min', type: 'Strategy Session', name: 'Alex Morgan', email: 'alex@example.com', method: 'Google Meet', color: C.blue},
  {time: '2:30 PM', dur: '30 min', type: 'Discovery Call', name: 'Marcus Lee', email: 'marcus@brightlabs.io', method: 'Zoom', color: C.lime},
  {time: '4:00 PM', dur: '90 min', type: 'Implementation Call', name: 'Priya Shah', email: 'priya@studio.dev', method: 'Teams', color: C.pink},
];

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease};

function sec(n, fps) {
  return n * fps;
}

function fade(frame, fps, start, duration = 0.45) {
  return interpolate(frame, [sec(start, fps), sec(start + duration, fps)], [0, 1], clamp);
}

function inOut(frame, fps, start, end) {
  return Math.min(
    interpolate(frame, [sec(start, fps), sec(start + 0.45, fps)], [0, 1], clamp),
    interpolate(frame, [sec(end - 0.45, fps), sec(end, fps)], [1, 0], clamp)
  );
}

function localFrame(frame, fps, start) {
  return frame - sec(start, fps);
}

function pointPath(frame, points) {
  const frames = points.map((point) => point.frame);
  return {
    x: interpolate(frame, frames, points.map((point) => point.x), clamp),
    y: interpolate(frame, frames, points.map((point) => point.y), clamp),
  };
}

const Icon = ({type, size = 24}) => {
  const common = {width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round'};
  if (type === 'calendar') return <svg {...common}><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="m9 14 2 2 4-4"/></svg>;
  if (type === 'clock') return <svg {...common}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>;
  if (type === 'video') return <svg {...common}><rect x="2" y="6" width="13" height="12" rx="2"/><path d="m22 8-7 4 7 4V8Z"/></svg>;
  if (type === 'check') return <svg {...common}><path d="M20 6 9 17l-5-5"/></svg>;
  if (type === 'search') return <svg {...common}><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>;
  if (type === 'bell') return <svg {...common}><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>;
  return <svg {...common}><path d="M12 5v14M5 12h14"/></svg>;
};

const Logo = ({large = false}) => (
  <div style={{display: 'flex', alignItems: 'center', gap: large ? 18 : 12}}>
    <svg viewBox="0 0 32 32" width={large ? 58 : 34} height={large ? 58 : 34}>
      <circle cx="16" cy="16" r="11" stroke={C.lime} strokeWidth="2.4" opacity="0.55"/>
      <circle cx="16" cy="16" r="4.5" fill={C.lime}/>
      <circle cx="27" cy="11" r="2.6" fill={C.lime}/>
    </svg>
    <span style={{fontSize: large ? 46 : 24, fontWeight: 800, color: C.text}}>Orbit</span>
  </div>
);

const Button = ({children, kind = 'lime', active = false, style}) => (
  <div style={{
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 52,
    padding: '0 24px',
    borderRadius: 12,
    fontSize: 17,
    fontWeight: 700,
    background: kind === 'lime' ? C.lime : active ? C.limeSoft : C.panel2,
    color: kind === 'lime' ? C.onLime : active ? C.lime : C.text,
    border: kind === 'lime' ? 'none' : `1px solid ${active ? 'rgba(197,245,60,0.35)' : C.border2}`,
    boxShadow: active ? `0 0 0 7px ${C.limeSoft}` : 'none',
    transform: active ? 'scale(0.96)' : 'scale(1)',
    ...style,
  }}>{children}</div>
);

const Cursor = ({x, y, click = 0}) => (
  <div style={{position: 'absolute', left: x, top: y, transform: `translate(-8px, -6px) scale(${1 - click * 0.08})`, zIndex: 80}}>
    {click > 0 && <div style={{
      position: 'absolute',
      left: -25,
      top: -25,
      width: 58,
      height: 58,
      borderRadius: 999,
      border: `3px solid ${C.lime}`,
      opacity: 0.45 * click,
      transform: `scale(${1.1 + (1 - click) * 0.8})`,
    }}/>}
    <svg width="42" height="48" viewBox="0 0 42 48" fill="none">
      <path d="M6 4l25 25-14 2-7 13L6 4Z" fill={C.text} stroke={C.bg} strokeWidth="3" strokeLinejoin="round"/>
    </svg>
  </div>
);

function Hero() {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const intro = spring({frame, fps, config: {damping: 18, stiffness: 90}});
  return (
    <AbsoluteFill style={{background: C.bg, overflow: 'hidden'}}>
      <BackgroundGrid />
      <div style={{position: 'absolute', left: 118, top: 92, opacity: fade(frame, fps, 0.1)}}><Logo large /></div>
      <div style={{
        position: 'absolute',
        left: 120,
        top: 252,
        width: 780,
        transform: `translateY(${(1 - intro) * 40}px)`,
        opacity: fade(frame, fps, 0.2),
      }}>
        <div style={{fontSize: 26, color: C.lime, fontWeight: 700, marginBottom: 22}}>Booking, without the back-and-forth</div>
        <div style={{fontSize: 82, lineHeight: 0.98, fontWeight: 850, color: C.text, letterSpacing: 0}}>
          Let clients book time. Keep hosts in control.
        </div>
        <div style={{fontSize: 25, lineHeight: 1.4, color: C.text2, marginTop: 30, width: 650}}>
          Orbit turns a public booking page, smart availability, reminders, payments, and a host dashboard into one clean workflow.
        </div>
      </div>
      <div style={{position: 'absolute', right: 110, top: 160, transform: `translateX(${(1 - intro) * 60}px) scale(0.88)`, opacity: fade(frame, fps, 0.55)}}>
        <BookingScreen frame={frame} compact />
      </div>
    </AbsoluteFill>
  );
}

function BackgroundGrid() {
  return (
    <>
      <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(circle at 72% 24%, rgba(197,245,60,0.13), transparent 28%), radial-gradient(circle at 10% 80%, rgba(125,211,252,0.10), transparent 25%)'}} />
      <div style={{position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)', backgroundSize: '64px 64px', maskImage: 'linear-gradient(to bottom, transparent, black 18%, black 72%, transparent)'}} />
    </>
  );
}

function BookingScene() {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const lf = localFrame(frame, fps, 6);
  const cursor = pointPath(lf, [
    {frame: 0, x: 420, y: 170},
    {frame: 48, x: 300, y: 348},
    {frame: 100, x: 722, y: 398},
    {frame: 150, x: 1530, y: 286},
    {frame: 215, x: 735, y: 471},
    {frame: 285, x: 1169, y: 617},
  ]);
  const click = Math.max(
    pulse(lf, 48),
    pulse(lf, 100),
    pulse(lf, 150),
    pulse(lf, 215),
    pulse(lf, 285)
  );
  return (
    <SceneShell eyebrow="For guests" title="Book in seconds" subtitle="Choose a meeting, grab a time, add details, and confirm.">
      <div style={{position: 'absolute', left: 96, right: 96, top: 220, bottom: 62}}>
        <BookingScreen frame={frame} stepFrame={lf} />
        <Cursor x={cursor.x} y={cursor.y} click={click} />
      </div>
    </SceneShell>
  );
}

function pulse(frame, at) {
  return interpolate(Math.abs(frame - at), [0, 9], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
}

function SceneShell({eyebrow, title, subtitle, children}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const op = fade(frame, fps, 0.05);
  return (
    <AbsoluteFill style={{background: C.bg, opacity: op, overflow: 'hidden'}}>
      <BackgroundGrid />
      <div style={{position: 'absolute', left: 82, top: 54}}><Logo /></div>
      <div style={{position: 'absolute', right: 82, top: 66, color: C.muted, fontSize: 18}}>Launch video</div>
      <div style={{position: 'absolute', left: 96, top: 126}}>
        <div style={{color: C.lime, fontSize: 18, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 2}}>{eyebrow}</div>
        <div style={{fontSize: 58, fontWeight: 850, color: C.text, marginTop: 12}}>{title}</div>
        <div style={{fontSize: 22, color: C.text2, marginTop: 10}}>{subtitle}</div>
      </div>
      {children}
    </AbsoluteFill>
  );
}

function BookingScreen({frame, stepFrame = 0, compact = false}) {
  const selectedEvent = stepFrame >= 48 ? 1 : 0;
  const selectedDay = stepFrame >= 100;
  const selectedSlot = stepFrame >= 150;
  const selectedMeet = stepFrame >= 215;
  const confirmed = stepFrame >= 285;
  const schedulerShift = compact ? 0 : interpolate(stepFrame, [165, 190], [0, -300], clamp);
  const scale = compact ? 0.86 : 1;
  return (
    <div style={{
      width: compact ? 880 : 1728,
      height: compact ? 820 : 790,
      border: `1px solid ${C.border}`,
      borderRadius: 24,
      background: C.panel,
      boxShadow: '0 40px 90px rgba(0,0,0,0.45)',
      overflow: 'hidden',
      transformOrigin: 'top right',
      transform: `scale(${scale})`,
      display: 'grid',
      gridTemplateColumns: compact ? '360px 520px' : '610px 1fr',
    }}>
      <section style={{padding: compact ? 34 : 46, borderRight: `1px solid ${C.border}`, background: C.bg}}>
        <Logo />
        <div style={{display: 'flex', alignItems: 'center', gap: 18, marginTop: 44}}>
          <Avatar name="DC" size={compact ? 54 : 68} />
          <div><div style={{fontSize: compact ? 22 : 28, fontWeight: 800}}>Daniel Carter</div><div style={{fontSize: 16, color: C.muted}}>Product Consultant</div></div>
        </div>
        <Label>Event type</Label>
        <div style={{display: 'grid', gap: 12}}>
          {eventTypes.map((e, i) => <EventChoice key={e.name} event={e} active={selectedEvent === i} compact={compact} />)}
        </div>
        <h1 style={{fontSize: compact ? 34 : 50, lineHeight: 1, margin: '34px 0 12px', color: C.text}}>Strategy Session</h1>
        <div style={{display: 'flex', gap: 16, color: C.text2, fontSize: 16, flexWrap: 'wrap'}}>
          <Meta icon="clock">60 min</Meta><Meta icon="video">Zoom</Meta><span style={{color: C.lime, fontWeight: 800}}>$150</span>
        </div>
        {!compact && <p style={{fontSize: 18, lineHeight: 1.5, color: C.text2, marginTop: 24}}>A focused session to align on goals and create a winning plan.</p>}
      </section>
      <section style={{position: 'relative', overflow: 'hidden'}}>
        <div style={{padding: compact ? 34 : 42, transform: `translateY(${schedulerShift}px)`}}>
          <div style={{fontSize: compact ? 30 : 38, fontWeight: 850, marginBottom: 22}}>Select a date & time</div>
          <Label>Time zone</Label>
          <Field>Europe/Lisbon</Field>
          <div style={{display: compact ? 'block' : 'grid', gridTemplateColumns: '1fr 310px', gap: 30, marginTop: 24}}>
            <Calendar selected={selectedDay} compact={compact} />
            <Slots selected={selectedSlot} compact={compact} />
          </div>
          {!compact && <BookingForm selectedMeet={selectedMeet} confirmed={confirmed} />}
        </div>
        {confirmed && !compact && <Confirmation />}
      </section>
    </div>
  );
}

function Label({children}) {
  return <div style={{fontSize: 13, color: C.muted, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1.3, margin: '24px 0 9px'}}>{children}</div>;
}

function Field({children}) {
  return <div style={{height: 46, border: `1px solid ${C.border2}`, borderRadius: 12, background: C.inset, color: C.text2, display: 'flex', alignItems: 'center', padding: '0 16px', fontSize: 16}}>{children}</div>;
}

function EventChoice({event, active, compact}) {
  return <div style={{height: compact ? 54 : 64, borderRadius: 14, border: `1px solid ${active ? event.color : C.border}`, background: active ? `${event.color}18` : C.panel2, display: 'flex', alignItems: 'center', gap: 14, padding: '0 16px', boxShadow: active ? `0 0 0 6px ${event.color}18` : 'none'}}>
    <span style={{width: 14, height: 14, borderRadius: 999, background: event.color}} />
    <div style={{flex: 1}}><div style={{fontSize: compact ? 16 : 18, fontWeight: 800}}>{event.name}</div><div style={{fontSize: 13, color: C.muted}}>{event.duration} · {event.price}</div></div>
  </div>;
}

function Meta({icon, children}) {
  return <span style={{display: 'flex', alignItems: 'center', gap: 7}}><Icon type={icon} size={18}/>{children}</span>;
}

function Calendar({selected, compact}) {
  const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const nums = Array.from({length: compact ? 21 : 28}, (_, i) => i + 1);
  return <div style={{background: C.inset, border: `1px solid ${C.border}`, borderRadius: 18, padding: compact ? 18 : 24}}>
    <div style={{fontSize: compact ? 18 : 22, fontWeight: 850, marginBottom: 18}}>June 2026</div>
    <div style={{display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: compact ? 7 : 10}}>
      {days.map(d => <div key={d} style={{fontSize: 12, color: C.muted, textAlign: 'center', fontWeight: 800}}>{d}</div>)}
      {nums.map(n => {
        const isSelected = selected && n === 8;
        return <div key={n} style={{height: compact ? 38 : 48, borderRadius: 12, background: isSelected ? C.lime : n > 6 ? C.panel2 : 'transparent', color: isSelected ? C.onLime : n > 6 ? C.text : C.muted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: compact ? 14 : 17, fontWeight: 800, boxShadow: isSelected ? `0 0 0 8px ${C.limeSoft}` : 'none'}}>{n}</div>;
      })}
    </div>
  </div>;
}

function Slots({selected, compact}) {
  const slots = ['9:00 AM', '10:00 AM', '11:30 AM', '2:00 PM'];
  return <div style={{marginTop: compact ? 18 : 0}}>
    <div style={{fontSize: 18, fontWeight: 800, marginBottom: 14}}>Monday, June 8</div>
    <div style={{display: 'grid', gap: 11}}>
      {slots.map((s, i) => <div key={s} style={{height: compact ? 42 : 52, borderRadius: 13, border: `1px solid ${selected && i === 0 ? C.lime : C.border2}`, background: selected && i === 0 ? C.limeSoft : C.panel2, color: selected && i === 0 ? C.lime : C.text, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: compact ? 15 : 17, fontWeight: 800, boxShadow: selected && i === 0 ? `0 0 0 6px ${C.limeSoft}` : 'none'}}>{s}</div>)}
    </div>
  </div>;
}

function BookingForm({selectedMeet, confirmed}) {
  return <div style={{marginTop: 26, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18}}>
    <div><Label>Full name</Label><Field>Alex Morgan</Field></div>
    <div><Label>Email</Label><Field>alex@example.com</Field></div>
    <div style={{gridColumn: '1 / -1'}}>
      <Label>How would you like to meet?</Label>
      <div style={{display: 'flex', gap: 12}}>
        {['Google Meet', 'Zoom', 'Microsoft Teams'].map((m, i) => <Button key={m} kind="ghost" active={selectedMeet && i === 0} style={{height: 46, fontSize: 15}}>{m}</Button>)}
      </div>
    </div>
    <div style={{gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: C.inset, border: `1px solid ${C.border}`, borderRadius: 14, padding: '18px 20px'}}>
      <div style={{fontSize: 17, color: C.text2}}>Strategy Session · Mon, Jun 8 · 9:00 AM</div>
      <div style={{fontSize: 19, color: C.lime, fontWeight: 850}}>$150</div>
    </div>
    <Button style={{gridColumn: '1 / -1', width: '100%', height: 58, fontSize: 18, boxShadow: confirmed ? `0 0 0 8px ${C.limeSoft}` : 'none'}}>Confirm booking</Button>
  </div>;
}

function Confirmation() {
  return <div style={{position: 'absolute', right: 150, bottom: 74, width: 430, padding: 28, borderRadius: 20, background: C.panel3, border: `1px solid ${C.border2}`, boxShadow: '0 28px 70px rgba(0,0,0,0.55)'}}>
    <div style={{width: 58, height: 58, borderRadius: 999, background: C.lime, color: C.onLime, display: 'flex', alignItems: 'center', justifyContent: 'center'}}><Icon type="check" size={30}/></div>
    <div style={{fontSize: 30, fontWeight: 850, marginTop: 18}}>Booking confirmed</div>
    <div style={{fontSize: 17, color: C.text2, lineHeight: 1.45, marginTop: 10}}>Calendar invite, meeting link, and reschedule options are on the way.</div>
  </div>;
}

function DashboardScene() {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const lf = localFrame(frame, fps, 18);
  const cursor = pointPath(lf, [
    {frame: 0, x: 410, y: 680},
    {frame: 46, x: 125, y: 312},
    {frame: 100, x: 1196, y: 64},
    {frame: 165, x: 1472, y: 274},
    {frame: 225, x: 1635, y: 274},
  ]);
  const click = Math.max(pulse(lf, 46), pulse(lf, 100), pulse(lf, 165), pulse(lf, 225));
  const page = lf >= 46 ? 'bookings' : 'home';
  return (
    <SceneShell eyebrow="For hosts" title="Manage every booking" subtitle="New meetings appear in the dashboard with search, tabs, reschedule, and cancel controls.">
      <div style={{position: 'absolute', left: 96, right: 96, top: 218, bottom: 62}}>
        <DashboardScreen page={page} lf={lf} />
        <Cursor x={cursor.x} y={cursor.y} click={click} />
      </div>
    </SceneShell>
  );
}

function DashboardScreen({page, lf}) {
  const searched = lf >= 100;
  const rescheduled = lf >= 165;
  const canceled = lf >= 232;
  const reschedulePressed = lf >= 160 && lf <= 174;
  const cancelPressed = lf >= 220 && lf <= 231;
  return <div style={{width: 1728, height: 792, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 24, overflow: 'hidden', display: 'flex', boxShadow: '0 40px 90px rgba(0,0,0,0.45)'}}>
    <aside style={{width: 250, borderRight: `1px solid ${C.border}`, padding: 28, display: 'flex', flexDirection: 'column'}}>
      <Logo />
      <nav style={{display: 'grid', gap: 7, marginTop: 36, flex: 1}}>
        {['Dashboard', 'Event Types', 'Bookings', 'Availability', 'Integrations', 'Guest Page'].map((n) => <div key={n} style={{height: 48, borderRadius: 12, padding: '0 14px', display: 'flex', alignItems: 'center', gap: 12, color: (page === 'home' && n === 'Dashboard') || (page === 'bookings' && n === 'Bookings') ? C.lime : C.text2, background: (page === 'home' && n === 'Dashboard') || (page === 'bookings' && n === 'Bookings') ? C.limeSoft : 'transparent', fontSize: 16, fontWeight: 750}}><Icon type={n === 'Bookings' ? 'calendar' : 'clock'} size={19}/>{n}</div>)}
      </nav>
      <div style={{padding: 16, borderRadius: 14, background: C.panel, border: `1px solid ${C.border}`}}>
        <div style={{fontSize: 12, color: C.muted, fontWeight: 800, marginBottom: 9}}>PUBLIC BOOKING LINK</div>
        <div style={{fontSize: 14, color: C.text2, background: C.inset, borderRadius: 8, padding: 10}}>orbit.app/daniel</div>
      </div>
    </aside>
    <main style={{flex: 1, padding: '42px 52px'}}>
      {page === 'home' ? <DashboardHome /> : <BookingsPage searched={searched} rescheduled={rescheduled} canceled={canceled} reschedulePressed={reschedulePressed} cancelPressed={cancelPressed} />}
    </main>
  </div>;
}

function DashboardHome() {
  return <>
    <Top title="Schedule command center" sub="Everything you need to run your schedule, in one place." />
    <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20, marginTop: 28}}>
      <Stat label="Upcoming" value="2" unit="Meetings" />
      <Stat label="Bookings this month" value="3" unit="Confirmed" />
      <Stat label="Revenue" value="$300" unit="Mock payments" />
    </div>
    <div style={{display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 22, marginTop: 24}}>
      <Panel title="Availability"><AvailabilityGrid /></Panel>
      <Panel title="Your booking page">
        <div style={{fontSize: 17, color: C.text2, marginBottom: 20}}>Share this link to let people book time with you.</div>
        <Field>orbit.app/daniel</Field>
        <div style={{display: 'grid', gap: 12, marginTop: 18}}>
          {['Open booking page', 'Customize page', 'Booking form', 'Notifications & reminders'].map(x => <div key={x} style={{height: 48, borderRadius: 12, background: C.panel2, border: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', padding: '0 16px', fontWeight: 750}}>{x}</div>)}
        </div>
      </Panel>
    </div>
  </>;
}

function Top({title, sub, search}) {
  return <div style={{display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between'}}>
    <div><div style={{fontSize: 40, color: C.text, fontWeight: 850}}>{title}</div><div style={{fontSize: 18, color: C.muted, marginTop: 8}}>{sub}</div></div>
    <div style={{display: 'flex', gap: 14, alignItems: 'center'}}>{search}<Button kind="ghost" active style={{height: 44, fontSize: 14}}><span style={{width: 8, height: 8, borderRadius: 99, background: '#5fdc7e'}}/> Google Calendar connected</Button><Avatar name="DC" size={42}/></div>
  </div>;
}

function Stat({label, value, unit}) {
  return <div style={{padding: 24, background: C.panel, border: `1px solid ${C.border}`, borderRadius: 16}}>
    <div style={{display: 'flex', justifyContent: 'space-between', color: C.muted, fontSize: 15, fontWeight: 700}}>{label}<Icon type="calendar" size={20}/></div>
    <div style={{fontSize: 48, fontWeight: 850, marginTop: 16}}>{value}</div>
    <div style={{fontSize: 15, color: C.muted, marginTop: 6}}>{unit}</div>
  </div>;
}

function Panel({title, children}) {
  return <div style={{background: C.panel, border: `1px solid ${C.border}`, borderRadius: 16, padding: 24}}>
    <div style={{fontSize: 20, fontWeight: 850, marginBottom: 18}}>{title}</div>
    {children}
  </div>;
}

function AvailabilityGrid() {
  return <div style={{display: 'grid', gridTemplateColumns: '54px repeat(7, 1fr)', gap: 8}}>
    <div />
    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <div key={d} style={{color: C.text2, fontSize: 13, textAlign: 'center', fontWeight: 800}}>{d}</div>)}
    {['9 AM', '12 PM', '3 PM', '6 PM'].map((t, r) => <React.Fragment key={t}>
      <div style={{color: C.muted, fontSize: 13, height: 40, display: 'flex', alignItems: 'center'}}>{t}</div>
      {Array.from({length: 7}, (_, c) => <div key={c} style={{height: 40, borderRadius: 10, background: c < 5 && !(r === 3 && c === 2) ? C.limeSoft : C.inset, border: `1px solid ${c < 5 ? 'rgba(197,245,60,0.25)' : C.border}`}} />)}
    </React.Fragment>)}
  </div>;
}

function BookingsPage({searched, rescheduled, canceled, reschedulePressed, cancelPressed}) {
  return <>
    <Top title="Bookings" sub="Every scheduled meeting in one place." search={<div style={{height: 44, width: 300, borderRadius: 12, background: C.panel, border: `1px solid ${searched ? C.lime : C.border}`, display: 'flex', alignItems: 'center', gap: 12, padding: '0 14px', boxShadow: searched ? `0 0 0 6px ${C.limeSoft}` : 'none'}}><Icon type="search" size={18}/><span style={{color: searched ? C.text : C.muted, fontSize: 16}}>{searched ? 'Alex Morgan' : 'Search bookings...'}</span></div>} />
    <div style={{display: 'flex', gap: 8, marginTop: 28}}>
      {['Upcoming 2', 'Past 0', 'Canceled 1'].map((t, i) => <Button key={t} kind="ghost" active={i === 0} style={{height: 42, fontSize: 15}}>{t}</Button>)}
    </div>
    <div style={{fontSize: 16, color: C.text2, fontWeight: 800, marginTop: 28, marginBottom: 12}}>Monday, June 8</div>
    <div style={{background: C.panel, border: `1px solid ${C.border}`, borderRadius: 16, padding: '8px 10px'}}>
      {bookings.map((b, i) => <BookingRow key={b.email} booking={b} faded={searched && i !== 0} rescheduled={rescheduled && i === 0} canceled={canceled && i === 0} reschedulePressed={reschedulePressed && i === 0} cancelPressed={cancelPressed && i === 0} />)}
    </div>
    {rescheduled && <Toast text="Booking rescheduled" y={690} />}
    {canceled && <Toast text="Booking canceled" y={746} danger />}
  </>;
}

function BookingRow({booking, faded, rescheduled, canceled, reschedulePressed, cancelPressed}) {
  return <div style={{height: 92, display: 'flex', alignItems: 'center', gap: 18, padding: '0 18px', borderBottom: `1px solid ${C.border}`, opacity: faded ? 0.25 : 1, background: rescheduled || canceled ? C.limeSoft : 'transparent', borderRadius: 12}}>
    <div style={{width: 88}}><div style={{fontSize: 20, fontWeight: 850}}>{rescheduled ? '11:30 AM' : booking.time}</div><div style={{fontSize: 13, color: C.muted}}>{booking.dur}</div></div>
    <span style={{width: 5, height: 48, borderRadius: 99, background: booking.color}} />
    <div style={{flex: 1}}><div style={{fontSize: 18, fontWeight: 850}}>{booking.type} with {booking.name}</div><div style={{display: 'flex', gap: 10, alignItems: 'center', marginTop: 7, color: C.text2, fontSize: 15}}><Avatar name={booking.name.split(' ').map(x => x[0]).join('')} size={24}/>{booking.name}<span style={{color: C.muted}}>{booking.email}</span></div></div>
    <div style={{width: 130, color: booking.method === 'Zoom' ? '#2d8cff' : '#00897b', fontWeight: 750}}>{booking.method}</div>
    {canceled ? <div style={{color: '#ff9b9b', background: 'rgba(255,122,122,0.13)', borderRadius: 999, padding: '8px 15px', fontWeight: 800}}>Canceled</div> : <><Button kind="ghost" active={reschedulePressed} style={{height: 38, fontSize: 14}}>Reschedule</Button><Button kind="ghost" active={cancelPressed} style={{height: 38, fontSize: 14, color: '#ff9b9b'}}>Cancel</Button></>}
  </div>;
}

function Toast({text, y, danger = false}) {
  return <div style={{position: 'absolute', right: 156, top: y, background: danger ? 'rgba(255,122,122,0.16)' : C.limeSoft, color: danger ? '#ff9b9b' : C.lime, border: `1px solid ${danger ? 'rgba(255,122,122,0.35)' : 'rgba(197,245,60,0.35)'}`, borderRadius: 14, padding: '14px 18px', fontSize: 17, fontWeight: 850}}>{text}</div>;
}

function Avatar({name, size}) {
  return <div style={{width: size, height: size, borderRadius: 999, background: `linear-gradient(140deg, ${C.lime}, #a9d62f)`, color: C.onLime, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.38, fontWeight: 850, flex: 'none'}}>{name}</div>;
}

function Outro() {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame: frame - sec(27, fps), fps, config: {damping: 16, stiffness: 95}});
  return <AbsoluteFill style={{background: C.bg, overflow: 'hidden'}}>
    <BackgroundGrid />
    <div style={{position: 'absolute', left: 0, right: 0, top: 210, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: fade(frame, fps, 27)}}>
      <div style={{transform: `scale(${0.85 + pop * 0.15})`}}><Logo large /></div>
      <div style={{fontSize: 76, lineHeight: 1, fontWeight: 850, color: C.text, marginTop: 48, textAlign: 'center'}}>Your schedule has an orbit now.</div>
      <div style={{fontSize: 27, color: C.text2, marginTop: 26, textAlign: 'center'}}>Book faster. Manage smarter. Show up prepared.</div>
      <Button style={{marginTop: 54, height: 62, fontSize: 21}}>Launch Orbit</Button>
    </div>
  </AbsoluteFill>;
}

export function OrbitLaunchVideo() {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return (
    <AbsoluteFill style={{fontFamily: 'Inter, Onest, Arial, sans-serif', background: C.bg, color: C.text}}>
      <Audio
        src={staticFile('audio/orbit-music.wav')}
        volume={(audioFrame) => interpolate(audioFrame, [0, fps, 25 * fps, 30 * fps], [0, 0.34, 0.34, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })}
      />
      {[228, 280, 330, 395, 465, 586, 640, 705, 765].map((from) => (
        <Sequence key={from} from={from} durationInFrames={12}>
          <Audio src={staticFile('audio/ui-click.wav')} volume={0.55} />
        </Sequence>
      ))}
      <Sequence from={465} durationInFrames={35}>
        <Audio src={staticFile('audio/success.wav')} volume={0.5} />
      </Sequence>
      {frame < sec(6, fps) && <Hero />}
      {frame >= sec(6, fps) && frame < sec(18, fps) && <BookingScene />}
      {frame >= sec(18, fps) && frame < sec(27, fps) && <DashboardScene />}
      {frame >= sec(27, fps) && <Outro />}
    </AbsoluteFill>
  );
}
