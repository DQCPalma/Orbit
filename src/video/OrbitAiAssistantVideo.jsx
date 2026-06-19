import React from 'react';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

const C = {
  bg: '#050506',
  panel: '#0d0e10',
  panel2: '#15161a',
  inset: '#09090b',
  border: 'rgba(255,255,255,0.1)',
  text: '#f4f4f3',
  text2: '#b3b3b6',
  muted: '#77777d',
  lime: '#c5f53c',
  limeSoft: 'rgba(197,245,60,0.14)',
  blue: '#7dd3fc',
  pink: '#f0abfc',
};

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease};

function fade(frame, start, duration = 18) {
  return interpolate(frame, [start, start + duration], [0, 1], clamp);
}

function slide(frame, start, from = 34) {
  return interpolate(frame, [start, start + 22], [from, 0], clamp);
}

function Logo() {
  return (
    <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
      <svg width="42" height="42" viewBox="0 0 32 32" fill="none">
        <circle cx="16" cy="16" r="11" stroke={C.lime} strokeWidth="2.6" opacity="0.58" />
        <circle cx="16" cy="16" r="4.6" fill={C.lime} />
        <circle cx="27" cy="11" r="2.8" fill={C.lime} />
      </svg>
      <strong style={{fontSize: 31, letterSpacing: 0}}>Orbit</strong>
    </div>
  );
}

function Icon({type}) {
  const common = {width: 23, height: 23, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round'};
  if (type === 'calendar') return <svg {...common}><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 9h18M8 2v4M16 2v4" /></svg>;
  if (type === 'spark') return <svg {...common}><path d="M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z" /><path d="M19 15l.8 2.7 2.7.8-2.7.8L19 23l-.8-2.7-2.7-.8 2.7-.8L19 15Z" /></svg>;
  if (type === 'check') return <svg {...common}><path d="M20 6 9 17l-5-5" /></svg>;
  if (type === 'send') return <svg {...common}><path d="m22 2-7 20-4-9-9-4 20-7Z" /><path d="M22 2 11 13" /></svg>;
  return <svg {...common}><circle cx="12" cy="12" r="9" /></svg>;
}

function Shell({children}) {
  return (
    <div style={{
      position: 'absolute',
      inset: 54,
      borderRadius: 34,
      border: `1px solid ${C.border}`,
      background: C.panel,
      overflow: 'hidden',
      boxShadow: '0 40px 120px rgba(0,0,0,.48)',
    }}>
      {children}
    </div>
  );
}

function Sidebar() {
  const items = ['Dashboard', 'Event Types', 'Bookings', 'Availability', 'Integrations', 'Settings'];
  return (
    <aside style={{
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: 300,
      borderRight: `1px solid ${C.border}`,
      padding: 34,
      background: '#070708',
    }}>
      <Logo />
      <div style={{height: 64}} />
      {items.map((item, index) => (
        <div key={item} style={{
          display: 'flex',
          alignItems: 'center',
          gap: 13,
          height: 58,
          padding: '0 18px',
          borderRadius: 14,
          color: index === 0 ? C.lime : C.text2,
          background: index === 0 ? C.limeSoft : 'transparent',
          fontSize: 20,
          fontWeight: 800,
          marginBottom: 9,
        }}>
          <Icon type={index === 0 ? 'calendar' : 'dot'} />
          {item}
        </div>
      ))}
    </aside>
  );
}

function Dashboard() {
  const cards = [
    ['Upcoming', '6', 'Meetings'],
    ['Bookings this month', '18', 'Confirmed'],
    ['Revenue', '$2,840', 'Paid sessions'],
  ];
  const events = [
    ['Discovery Call', '30 min', 'Free', C.lime],
    ['Strategy Session', '60 min', '$150', C.blue],
    ['Implementation Call', '90 min', '$250', C.pink],
  ];
  return (
    <main style={{position: 'absolute', left: 300, top: 0, right: 520, bottom: 0, padding: 46}}>
      <h1 style={{margin: 0, fontSize: 47, letterSpacing: 0}}>Schedule command center</h1>
      <p style={{margin: '12px 0 34px', color: C.text2, fontSize: 20}}>Everything you need to run your schedule, in one place.</p>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20}}>
        {cards.map(([label, value, detail]) => (
          <article key={label} style={{border: `1px solid ${C.border}`, borderRadius: 22, padding: 28, background: C.panel2}}>
            <span style={{color: C.muted, fontSize: 18}}>{label}</span>
            <strong style={{display: 'block', marginTop: 22, fontSize: 42}}>{value}</strong>
            <small style={{color: C.text2, fontSize: 16}}>{detail}</small>
          </article>
        ))}
      </div>
      <section style={{marginTop: 28, border: `1px solid ${C.border}`, borderRadius: 24, padding: 30, background: C.panel2}}>
        <h2 style={{margin: '0 0 24px', fontSize: 26}}>Event types</h2>
        {events.map(([name, duration, price, color]) => (
          <div key={name} style={{display: 'grid', gridTemplateColumns: '42px 1fr auto', gap: 18, alignItems: 'center', padding: '16px 0', borderTop: `1px solid ${C.border}`}}>
            <span style={{width: 42, height: 42, borderRadius: 12, background: color, opacity: .9}} />
            <div><strong style={{fontSize: 20}}>{name}</strong><p style={{margin: '4px 0 0', color: C.text2}}>{duration} · {price}</p></div>
            <span style={{color: C.muted}}>•••</span>
          </div>
        ))}
      </section>
      <section style={{marginTop: 28, border: `1px solid ${C.border}`, borderRadius: 24, padding: 30, background: C.panel2}}>
        <h2 style={{margin: '0 0 20px', fontSize: 26}}>Upcoming meetings</h2>
        {['Client check-in with Sofia', 'Paid strategy call with Bright Labs', 'Team implementation review'].map((meeting, index) => (
          <div key={meeting} style={{padding: '14px 0', color: index === 0 ? C.lime : C.text, borderTop: `1px solid ${C.border}`, fontSize: 18, fontWeight: 800}}>{meeting}</div>
        ))}
      </section>
    </main>
  );
}

function AiPanel({frame}) {
  const panelIn = fade(frame, 30, 28);
  const promptIn = fade(frame, 72, 18);
  const thinking = fade(frame, 126, 16);
  const suggestions = fade(frame, 172, 20);
  const applied = fade(frame, 312, 20);
  const cursor = spring({frame: frame - 238, fps: 30, config: {damping: 18, stiffness: 120}});
  const cursorX = interpolate(cursor, [0, 1], [370, 214], clamp);
  const cursorY = interpolate(cursor, [0, 1], [790, 766], clamp);

  return (
    <aside style={{
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      width: 520,
      padding: 34,
      borderLeft: `1px solid ${C.border}`,
      background: 'linear-gradient(180deg, #111315, #080809)',
      opacity: panelIn,
      transform: `translateX(${slide(frame, 30, 70)}px)`,
    }}>
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 13}}>
          <span style={{width: 48, height: 48, borderRadius: 16, display: 'grid', placeItems: 'center', color: C.lime, background: C.limeSoft}}><Icon type="spark" /></span>
          <div><strong style={{fontSize: 26}}>Orbit AI</strong><p style={{margin: 0, color: C.text2}}>Workspace assistant</p></div>
        </div>
        <span style={{color: C.lime, fontWeight: 900}}>Live</span>
      </div>

      <div style={{marginTop: 42, display: 'grid', gap: 18}}>
        <div style={{opacity: promptIn, border: `1px solid ${C.border}`, borderRadius: 20, padding: 22, background: C.inset}}>
          <p style={{margin: '0 0 12px', color: C.text2, fontSize: 17}}>You ask</p>
          <strong style={{fontSize: 25, lineHeight: 1.32}}>Create a paid strategy session for new consulting clients.</strong>
        </div>
        <div style={{opacity: thinking, display: 'flex', alignItems: 'center', gap: 12, color: C.text2, fontSize: 18}}>
          <span style={{width: 10, height: 10, borderRadius: 999, background: C.lime, boxShadow: `0 0 24px ${C.lime}`}} />
          Reading availability, calendar rules, booking questions, and payments...
        </div>
        <div style={{opacity: suggestions, display: 'grid', gap: 13}}>
          {[
            ['Event type', 'Strategy Session · 60 min · $150'],
            ['Booking form', 'Goal, budget range, decision timeline'],
            ['Availability', 'Tue-Thu afternoons with 15 min buffers'],
            ['Automation', 'Confirmation email and reminder draft'],
          ].map(([label, value]) => (
            <div key={label} style={{display: 'grid', gridTemplateColumns: '36px 1fr', gap: 14, alignItems: 'center', padding: 17, borderRadius: 18, border: `1px solid ${C.border}`, background: C.panel2}}>
              <span style={{width: 36, height: 36, borderRadius: 12, display: 'grid', placeItems: 'center', color: C.lime, background: C.limeSoft}}><Icon type="check" /></span>
              <div><small style={{color: C.text2}}>{label}</small><strong style={{display: 'block', marginTop: 3, fontSize: 18}}>{value}</strong></div>
            </div>
          ))}
          <button style={{marginTop: 12, height: 58, border: 0, borderRadius: 16, color: '#111', background: C.lime, fontSize: 19, fontWeight: 950}}>Apply these changes</button>
        </div>
        <div style={{opacity: applied, marginTop: 12, borderRadius: 22, border: `1px solid rgba(197,245,60,.35)`, background: C.limeSoft, padding: 22}}>
          <strong style={{display: 'flex', alignItems: 'center', gap: 10, color: C.lime, fontSize: 23}}><Icon type="check" /> Ready to publish</strong>
          <p style={{margin: '10px 0 0', color: C.text2, fontSize: 17}}>The user stays in control. Orbit AI prepares the workflow; the host approves it.</p>
        </div>
      </div>

      {frame > 238 && frame < 312 ? (
        <div style={{position: 'absolute', left: cursorX, top: cursorY, color: C.text, transform: 'rotate(-14deg)', filter: 'drop-shadow(0 14px 22px rgba(0,0,0,.45))'}}>
          <Icon type="send" />
        </div>
      ) : null}
    </aside>
  );
}

function Caption({frame}) {
  const lines = [
    {start: 18, end: 90, text: 'An assistant that understands your workspace.'},
    {start: 108, end: 185, text: 'It turns plain language into safe scheduling suggestions.'},
    {start: 220, end: 330, text: 'Nothing changes until the user approves.'},
    {start: 350, end: 520, text: 'A faster Orbit, with humans still in control.'},
  ];
  const current = lines.find((line) => frame >= line.start && frame <= line.end) || lines[0];
  const opacity = Math.min(fade(frame, current.start, 12), interpolate(frame, [current.end - 12, current.end], [1, 0], clamp));
  return (
    <div style={{
      position: 'absolute',
      left: 350,
      bottom: 86,
      padding: '18px 26px',
      borderRadius: 999,
      color: C.text,
      background: 'rgba(0,0,0,.48)',
      border: `1px solid ${C.border}`,
      fontSize: 24,
      fontWeight: 850,
      opacity,
    }}>
      {current.text}
    </div>
  );
}

export function OrbitAiAssistantVideo() {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const glow = interpolate(frame, [0, fps * 18], [0, 1], clamp);

  return (
    <AbsoluteFill style={{
      background: C.bg,
      color: C.text,
      fontFamily: 'Inter, Arial, sans-serif',
    }}>
      <div style={{
        position: 'absolute',
        inset: 0,
        background: `radial-gradient(circle at ${68 + glow * 8}% ${12 + glow * 8}%, rgba(197,245,60,.18), transparent 29%), radial-gradient(circle at 20% 90%, rgba(125,211,252,.12), transparent 26%)`,
      }} />
      <Shell>
        <Sidebar />
        <Dashboard />
        <AiPanel frame={frame} />
      </Shell>
      <Caption frame={frame} />
    </AbsoluteFill>
  );
}
