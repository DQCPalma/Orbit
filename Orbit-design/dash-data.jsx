/* ============================================================
   Orbit dashboard — shared sample data
   All sessions are free (no payments).
   ============================================================ */

const EVENT_TYPES = [
  { id: 'discovery',  name: 'Discovery Call',     dur: 30, color: '#c5f53c', bookings: 42, active: true,
    slug: 'discovery', desc: 'A quick intro to understand your needs and see if we are a good fit.', location: 'Google Meet' },
  { id: 'strategy',   name: 'Strategy Session',   dur: 60, color: '#7dd3fc', bookings: 28, active: true,
    slug: 'strategy', desc: 'A focused session to align on your goals and create a winning plan.', location: 'Zoom' },
  { id: 'impl',       name: 'Implementation Call',dur: 90, color: '#f0abfc', bookings: 15, active: true,
    slug: 'implementation', desc: 'Hands-on working session to get your project shipped.', location: 'Microsoft Teams' },
  { id: 'quick',      name: 'Quick Chat',         dur: 15, color: '#fdba74', bookings: 63, active: false,
    slug: 'quick-chat', desc: 'A short 15-minute catch-up for anything on your mind.', location: 'Google Meet' },
];

const BOOKINGS = [
  { id: 1, date: '2026-06-03', time: '10:00 AM', dur: 60, type: 'Strategy Session', color: '#7dd3fc',
    name: 'Sarah Johnson', email: 'sarah@northwind.co', platform: 'Google Meet', status: 'upcoming' },
  { id: 2, date: '2026-06-03', time: '2:30 PM', dur: 30, type: 'Discovery Call', color: '#c5f53c',
    name: 'Marcus Lee', email: 'marcus@brightlabs.io', platform: 'Zoom', status: 'upcoming' },
  { id: 3, date: '2026-06-04', time: '11:00 AM', dur: 90, type: 'Implementation Call', color: '#f0abfc',
    name: 'Michael Chen', email: 'm.chen@vertex.com', platform: 'Microsoft Teams', status: 'upcoming' },
  { id: 4, date: '2026-06-05', time: '9:00 AM', dur: 15, type: 'Quick Chat', color: '#fdba74',
    name: 'Emily Davis', email: 'emily.d@layerhq.com', platform: 'Google Meet', status: 'upcoming' },
  { id: 5, date: '2026-06-08', time: '1:00 PM', dur: 60, type: 'Strategy Session', color: '#7dd3fc',
    name: 'Priya Nair', email: 'priya@modulo.app', platform: 'Zoom', status: 'upcoming' },
  { id: 6, date: '2026-06-09', time: '4:00 PM', dur: 30, type: 'Discovery Call', color: '#c5f53c',
    name: 'Tom Becker', email: 'tom@fieldwork.studio', platform: 'Google Meet', status: 'upcoming' },
  { id: 7, date: '2026-05-28', time: '10:30 AM', dur: 60, type: 'Strategy Session', color: '#7dd3fc',
    name: 'Lena Hoffmann', email: 'lena@northstar.de', platform: 'Zoom', status: 'past' },
  { id: 8, date: '2026-05-27', time: '3:00 PM', dur: 30, type: 'Discovery Call', color: '#c5f53c',
    name: 'James Wright', email: 'james@orbital.co', platform: 'Google Meet', status: 'past' },
  { id: 9, date: '2026-05-26', time: '11:00 AM', dur: 90, type: 'Implementation Call', color: '#f0abfc',
    name: 'Sofia Rossi', email: 'sofia@altipiano.it', platform: 'Microsoft Teams', status: 'past' },
  { id: 10, date: '2026-05-29', time: '9:30 AM', dur: 30, type: 'Discovery Call', color: '#c5f53c',
    name: 'David Park', email: 'david@kintsugi.io', platform: 'Zoom', status: 'canceled' },
];

const INTEGRATIONS = [
  { id: 'gcal',   name: 'Google Calendar', cat: 'Calendars', color: '#4285f4', t: '31', desc: 'Two-way sync to avoid double bookings.', connected: true },
  { id: 'zoom',   name: 'Zoom',            cat: 'Conferencing', color: '#2d8cff', t: 'Z', desc: 'Auto-generate Zoom links for every meeting.', connected: true },
  { id: 'gmeet',  name: 'Google Meet',     cat: 'Conferencing', color: '#00897b', t: 'M', desc: 'Add Google Meet video to your bookings.', connected: true },
  { id: 'teams',  name: 'Microsoft Teams', cat: 'Conferencing', color: '#4b53bc', t: 'T', desc: 'Create Teams meetings automatically.', connected: true },
  { id: 'outlook',name: 'Outlook Calendar',cat: 'Calendars', color: '#0a6ed1', t: 'O', desc: 'Sync availability with your Outlook calendar.', connected: false },
  { id: 'apple',  name: 'Apple Calendar',  cat: 'Calendars', color: '#9aa0a6', t: '', desc: 'Keep your iCloud calendar in sync.', connected: false },
  { id: 'slack',  name: 'Slack',           cat: 'Notifications', color: '#611f69', t: 'S', desc: 'Get a ping in Slack for every new booking.', connected: false },
  { id: 'hubspot',name: 'HubSpot',         cat: 'CRM', color: '#ff7a59', t: 'H', desc: 'Log meetings as activities on contacts.', connected: false },
  { id: 'zapier', name: 'Zapier',          cat: 'Automation', color: '#ff4f00', t: 'Z', desc: 'Connect Orbit to 6,000+ apps.', connected: false },
  { id: 'notion', name: 'Notion',          cat: 'CRM', color: '#cccccc', t: 'N', desc: 'Push booking notes into a Notion database.', connected: false },
];

const AVAILABILITY = [
  { day: 'Sunday',    short: 'SUN', on: false, ranges: [] },
  { day: 'Monday',    short: 'MON', on: true,  ranges: [['9:00 AM','5:00 PM']] },
  { day: 'Tuesday',   short: 'TUE', on: true,  ranges: [['9:00 AM','12:00 PM'],['1:00 PM','5:00 PM']] },
  { day: 'Wednesday', short: 'WED', on: true,  ranges: [['9:00 AM','5:00 PM']] },
  { day: 'Thursday',  short: 'THU', on: true,  ranges: [['10:00 AM','6:00 PM']] },
  { day: 'Friday',    short: 'FRI', on: true,  ranges: [['9:00 AM','3:00 PM']] },
  { day: 'Saturday',  short: 'SAT', on: false, ranges: [] },
];

const fmtDate = (s) => {
  const d = new Date(s + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};
const fmtDateLong = (s) => {
  const d = new Date(s + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
};
const platformColor = (p) => ({ 'Google Meet': '#00897b', 'Zoom': '#2d8cff', 'Microsoft Teams': '#4b53bc' }[p] || '#888');
const platformTag = (p) => ({ 'Google Meet': 'M', 'Zoom': 'Z', 'Microsoft Teams': 'T' }[p] || '?');

Object.assign(window, { EVENT_TYPES, BOOKINGS, INTEGRATIONS, AVAILABILITY, fmtDate, fmtDateLong, platformColor, platformTag });
