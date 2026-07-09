export const profileLanguages = new Set([
  'English', 'Portuguese', 'Spanish', 'French', 'German', 'Italian', 'Dutch', 'Polish', 'Swedish', 'Norwegian', 'Danish', 'Finnish',
  'Irish', 'Czech', 'Slovak', 'Hungarian', 'Romanian', 'Bulgarian', 'Greek', 'Turkish', 'Arabic', 'Hebrew', 'Hindi', 'Bengali',
  'Chinese', 'Japanese', 'Korean', 'Vietnamese', 'Thai', 'Indonesian', 'Malay', 'Filipino', 'Russian', 'Ukrainian', 'Portuguese (Brazil)'
]);

export const defaultSettings = {
  preferences: {
    language: 'English',
    dateFormat: 'Month day, year',
    timeFormat: '24h',
    startOfWeek: 'Monday',
    defaultMeetingMethod: 'Google Meet',
    theme: 'Dark lime',
    bookingWindowDays: 28,
    maxBookingsPerDay: 8,
    allowGuestReschedule: true,
    allowGuestCancel: true,
    cancellationNoticeHours: 4,
    emailConfirmations: true,
    emailReminders: true,
    reminderHoursBefore: 24,
    showPricesOnPublicPage: true,
    collectPhoneNumber: false,
    requireApproval: false
  },
  branding: {
    accentColor: '#c5f53c',
    publicIntro: 'Pick a time that works for you. Orbit will keep calendars, reminders, and meeting links in sync.'
  },
  dateOverrides: [],
  billing: {
    provider: 'stripe',
    mode: 'auto',
    currency: 'USD',
    checkoutReady: false
  },
  ai: {
    plan: 'Launch',
    dailyLimit: 25,
    monthlyLimit: 250,
    day: '',
    month: '',
    usedToday: 0,
    usedThisMonth: 0,
    providerUsage: {}
  }
};

export const seed = {
  user: {
    id: 'usr_daniel',
    name: 'Daniel Carter',
    email: 'daniel@orbit.local',
    title: 'Product Consultant',
    slug: 'daniel',
    timezone: 'Europe/Lisbon',
    country: 'Portugal',
    welcomeMessage: 'Welcome to my scheduling page. Please follow the instructions to add an event to my calendar.',
    googleLoggedIn: false,
    googleCalendarConnected: false
  },
  eventTypes: [
    { id: 'discovery', name: 'Discovery Call', slug: 'discovery', duration: 30, price: 0, active: true, location: 'Google Meet', color: '#c5f53c', eventFormat: 'one-on-one', capacity: 1, description: 'A quick intro to understand your needs and see if we are a good fit.', questions: ['What should we cover?'] },
    { id: 'strategy', name: 'Strategy Session', slug: 'strategy', duration: 60, price: 150, active: true, location: 'Zoom', color: '#7dd3fc', eventFormat: 'one-on-one', capacity: 1, description: 'A focused session to align on your goals and create a winning plan.', questions: ['What would you like to focus on?', 'Anything else we should know?'] },
    { id: 'implementation', name: 'Implementation Call', slug: 'implementation', duration: 90, price: 250, active: true, location: 'Microsoft Teams', color: '#f0abfc', eventFormat: 'collective', capacity: 1, description: 'Hands-on working session to get your project shipped.', questions: ['What are we implementing?'] },
    { id: 'candidate-screen', name: 'Candidate Screen', slug: 'candidate-screen', duration: 30, price: 0, active: true, location: 'Google Meet', color: '#7dd3fc', eventFormat: 'one-on-one', capacity: 1, description: 'A structured first conversation with a candidate.', questions: ['Which role are you applying for?'] },
    { id: 'office-hours', name: 'Office Hours', slug: 'office-hours', duration: 20, price: 0, active: true, location: 'Google Meet', color: '#facc15', eventFormat: 'one-on-one', capacity: 1, description: 'Short focused time for students, clients, or internal teammates.', questions: ['What topic should we focus on?'] },
    { id: 'webinar', name: 'Webinar', slug: 'webinar', duration: 60, price: 0, active: true, location: 'Zoom', color: '#60a5fa', eventFormat: 'group', capacity: 25, description: 'A group event where multiple invitees can join the same time slot.', questions: ['What are you hoping to learn?'] },
    { id: 'panel-interview', name: 'Panel Interview', slug: 'panel-interview', duration: 60, price: 0, active: true, location: 'Microsoft Teams', color: '#a78bfa', eventFormat: 'collective', capacity: 1, description: 'Multiple hosts meet one invitee when everyone is available.', questions: ['Which role is this interview for?'] },
    { id: 'sales-routing', name: 'Sales Routing Call', slug: 'sales-routing', duration: 30, price: 0, active: true, location: 'Zoom', color: '#bef264', eventFormat: 'round-robin', capacity: 1, description: 'Rotate one-on-one meetings across available teammates.', questions: ['Company size', 'What are you evaluating?'] }
  ],
  availability: {
    timezone: 'Europe/Lisbon',
    rules: { bufferBefore: 10, bufferAfter: 5, minimumNoticeHours: 24 },
    weekly: [
      { day: 0, enabled: false, ranges: [] },
      { day: 1, enabled: true, ranges: [['09:00', '17:00']] },
      { day: 2, enabled: true, ranges: [['09:00', '12:00'], ['13:00', '17:00']] },
      { day: 3, enabled: true, ranges: [['09:00', '17:00']] },
      { day: 4, enabled: true, ranges: [['10:00', '18:00']] },
      { day: 5, enabled: true, ranges: [['09:00', '15:00']] },
      { day: 6, enabled: false, ranges: [] }
    ]
  },
  integrations: [
    { id: 'google-calendar', name: 'Google Calendar', category: 'Calendar', connected: false, description: 'Two-way sync to avoid double bookings.' },
    { id: 'zoom', name: 'Zoom', category: 'Video', connected: false, description: 'Auto-generate Zoom links.' },
    { id: 'google-meet', name: 'Google Meet', category: 'Video', connected: false, description: 'Create Meet links through Google Calendar.' },
    { id: 'orbit-video', name: 'Orbit Video', category: 'Video', connected: false, description: 'Run branded video meetings directly inside Orbit.' },
    { id: 'teams', name: 'Microsoft Teams', category: 'Video', connected: false, description: 'Create Teams meetings automatically.' },
    { id: 'stripe', name: 'Stripe', category: 'Payments', connected: false, description: 'Collect deposits and paid appointments.' },
    { id: 'gmail', name: 'Gmail', category: 'Email', connected: false, description: 'Share booking links from email workflows.' },
    { id: 'outlook', name: 'Outlook', category: 'Email', connected: false, description: 'Prepare Outlook add-in and Microsoft inbox workflows.' },
    { id: 'slack', name: 'Slack', category: 'Messaging', connected: false, description: 'Send booking activity into team channels.' },
    { id: 'salesforce', name: 'Salesforce', category: 'Sales & CRM', connected: false, description: 'Route prospects from CRM records into Orbit scheduling.' },
    { id: 'hubspot', name: 'HubSpot', category: 'Sales & CRM', connected: false, description: 'Keep booking actions close to pipeline and service workflows.' },
    { id: 'activecampaign', name: 'ActiveCampaign', category: 'Sales & CRM', connected: false, description: 'Trigger scheduling from marketing automation journeys.' },
    { id: 'linkedin', name: 'LinkedIn', category: 'Sales & CRM', connected: false, description: 'Share scheduling links while prospecting or recruiting.' },
    { id: 'greenhouse', name: 'Greenhouse', category: 'Recruiting', connected: false, description: 'Coordinate candidate screens and panel interviews.' },
    { id: 'zapier', name: 'Zapier', category: 'Automation', connected: false, description: 'Connect Orbit to thousands of workflow destinations.' },
    { id: 'intercom', name: 'Intercom', category: 'Support', connected: false, description: 'Offer meetings directly from customer conversations.' },
    { id: 'notion', name: 'Notion', category: 'Productivity', connected: false, description: 'Keep scheduling playbooks and links near team knowledge.' },
    { id: 'openai', name: 'ChatGPT / OpenAI', category: 'AI', connected: false, description: 'Use OpenAI models for live Orbit AI chat and scheduling drafts.' },
    { id: 'claude', name: 'Claude', category: 'AI', connected: false, description: 'Prepare AI-assisted meeting briefs and follow-up workflows.' },
    { id: 'wispr-flow', name: 'Wispr Flow', category: 'AI', connected: false, description: 'Use polished voice dictation with Orbit AI prompts and scheduling workflows.' },
    { id: 'paypal', name: 'PayPal', category: 'Payments', connected: false, description: 'Add additional global payment options.' },
    { id: 'webex', name: 'Webex', category: 'Video', connected: false, description: 'Support enterprise video conferencing workflows.' },
    { id: 'analytics', name: 'Analytics', category: 'Analytics', connected: false, description: 'Measure booking conversion and operational performance.' },
    { id: 'api', name: 'Orbit API', category: 'Developer', connected: false, description: 'Build custom scheduling flows with endpoints and webhooks.' },
    { id: 'webhooks', name: 'Webhooks', category: 'Developer', connected: false, description: 'Send booking and cancellation events into custom systems.' },
    { id: 'embed', name: 'Website embeds', category: 'Embed', connected: false, description: 'Place booking flows and event links inside websites and campaigns.' },
    { id: 'sso', name: 'SSO', category: 'Security', connected: false, description: 'Prepare identity provider login and enterprise account controls.' },
    { id: 'audit', name: 'Audit readiness', category: 'Security', connected: false, description: 'Track launch, compliance, and operational readiness checks.' },
    { id: 'chrome', name: 'Chrome extension', category: 'Extensions', connected: false, description: 'Use Orbit from Gmail, LinkedIn, CRM pages, and web apps.' },
    { id: 'edge', name: 'Edge extension', category: 'Extensions', connected: false, description: 'Bring Orbit into Microsoft Edge and M365 browser workflows.' },
    { id: 'firefox', name: 'Firefox extension', category: 'Extensions', connected: false, description: 'Prepare Firefox quick scheduling actions.' },
    { id: 'safari', name: 'Safari extension', category: 'Extensions', connected: false, description: 'Prepare Safari and Apple ecosystem scheduling actions.' },
    { id: 'ios-app', name: 'iOS app', category: 'Extensions', connected: false, description: 'Prepare App Store packaging after PWA launch validation.' },
    { id: 'android-app', name: 'Android app', category: 'Extensions', connected: false, description: 'Prepare Google Play packaging after PWA launch validation.' }
  ],
  integrationConnections: {},
  team: {
    name: 'Orbit team',
    members: [],
    invitations: [],
    eventRouting: {}
  },
  settings: defaultSettings,
  bookings: [
    { id: 'bk_seed_1', eventTypeId: 'strategy', date: '2026-06-04', time: '10:00', inviteeName: 'Sarah Johnson', inviteeEmail: 'sarah@northwind.co', meetingMethod: 'Google Meet', status: 'upcoming', paymentStatus: 'paid', answers: { focus: 'Launch plan' }, createdAt: '2026-06-01T09:00:00.000Z' },
    { id: 'bk_seed_2', eventTypeId: 'discovery', date: '2026-06-05', time: '14:30', inviteeName: 'Marcus Lee', inviteeEmail: 'marcus@brightlabs.io', meetingMethod: 'Zoom', status: 'upcoming', paymentStatus: 'free', answers: { focus: 'Intro call' }, createdAt: '2026-06-01T10:00:00.000Z' }
  ]
};
