const $ = (q, el = document) => el.querySelector(q);
const app = $('#app');
let state;
const pathParts = location.pathname.split('/').filter(Boolean);
const pathSlug = pathParts[0] || '';
const detailSlug = pathParts[1] || '';
const marketingRoutes = new Set(['', 'pricing', 'features', 'solutions', 'resources', 'integrations', 'company', 'downloads', 'contact', 'terms', 'privacy', 'login', 'signup', 'forgot-password', 'reset-password', 'auth']);
const isMarketingPage = marketingRoutes.has(pathSlug) && (pathSlug || !location.hash);
const publicSlug = marketingRoutes.has(pathSlug) ? '' : pathSlug;
const isPublicBookingPage = Boolean(publicSlug);
let page = isMarketingPage ? (pathSlug || 'landing') : isPublicBookingPage ? 'guest' : (location.hash.replace('#', '') || 'home');
let modal = '';
let signedOut = false;
let installPrompt = null;
let pendingRequests = 0;
let networkIndicatorTimer = null;
let pendingAiEventDraft = null;
let pendingAiBookingDraft = null;
let createMenuOpen = false;
const productEvents = [];
let sidebarCollapsed = localStorage.getItem('orbit_sidebar_collapsed') === 'true';
const showFutureFeatures = localStorage.getItem('orbit_e2e_full_product') === 'true';

function trackProductEvent(name, detail = {}) {
  const event = { name, detail, at: new Date().toISOString() };
  productEvents.push(event);
  if (productEvents.length > 100) productEvents.shift();
  window.dispatchEvent(new CustomEvent('orbit:analytics', { detail: event }));
}

const I = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/></svg>',
  events: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="m9 14 2 2 4-4"/></svg>',
  avail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M8 12h4M12 8v4"/></svg>',
  integ: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="13" height="12" rx="2"/><path d="m22 8-7 4 7 4V8Z"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>',
  trend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 17 6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1A2 2 0 1 1 4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1A2 2 0 1 1 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1A2 2 0 1 1 19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1Z"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z"/><path d="M19 15l.8 2.7 2.7.8-2.7.8L19 23l-.8-2.7-2.7-.8 2.7-.8L19 15Z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  orbit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="8"/><circle cx="11" cy="11" r="2.6" fill="currentColor" stroke="none"/><circle cx="20" cy="6" r="1.7" fill="currentColor" stroke="none"/></svg>',
  utensils: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M6 12v9"/><path d="M17 3c-1.7 0-3 2-3 5s1.3 4 3 4v9"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 20s-7-4.4-9.2-8.6C1.3 8.5 2.6 5 6 5c2 0 3.2 1.3 4 2.5C10.8 6.3 12 5 14 5c3.4 0 4.7 3.5 3.2 6.4C19 15.6 12 20 12 20Z"/></svg>',
};

const api = async (url, options = {}) => {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeout || 20000);
  pendingRequests += 1;
  clearTimeout(networkIndicatorTimer);
  networkIndicatorTimer = setTimeout(() => {
    if (pendingRequests > 0) document.body.classList.add('is-requesting');
  }, 180);
  try {
    const res = await fetch(url, {
      ...options,
      headers,
      signal: options.signal || controller.signal,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(data.error || `Request failed (${res.status})`);
      error.statusCode = res.status;
      error.requestId = data.requestId;
      throw error;
    }
    if (data?.user && state?.access && !data.access) data.access = state.access;
    if (data?.user && state?.workspaces && !data.workspaces) data.workspaces = state.workspaces;
    return data;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Orbit took too long to respond. Please try again.');
    if (error instanceof TypeError) throw new Error('Orbit could not reach the server. Check your connection and try again.');
    throw error;
  } finally {
    clearTimeout(timeout);
    pendingRequests = Math.max(0, pendingRequests - 1);
    if (!pendingRequests) {
      clearTimeout(networkIndicatorTimer);
      document.body.classList.remove('is-requesting');
    }
  }
};

const fmtDate = s => new Date(`${s}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const fmtDateLong = s => new Date(`${s}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const fmtTime = t => new Date(`2026-01-01T${t}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const money = n => Number(n) > 0 ? `$${Number(n).toFixed(0)}` : 'Free';
const initials = name => name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase();
const eventById = id => state.eventTypes.find(e => e.id === id) || {};
const platformColor = p => ({ 'Orbit Video': '#beff28', 'Google Meet': '#00897b', Zoom: '#2d8cff', 'Microsoft Teams': '#4b53bc' }[p] || '#888');
const platformTag = p => ({ 'Orbit Video': 'O', 'Google Meet': 'M', Zoom: 'Z', 'Microsoft Teams': 'T' }[p] || '?');
const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const integrationAssets = {
  'google-calendar': ['/integrations/googlecalendar.svg', 'Google Calendar'],
  'google-meet': ['/integrations/googlemeet.svg', 'Google Meet'],
  'orbit-video': ['/integrations/orbit-video.svg', 'Orbit Video'],
  zoom: ['/integrations/zoom.svg', 'Zoom'],
  teams: ['/integrations/microsoftteams.svg', 'Microsoft Teams'],
  stripe: ['/integrations/stripe.svg', 'Stripe'],
  salesforce: ['/integrations/salesforce.svg', 'Salesforce'],
  slack: ['/integrations/slack.svg', 'Slack'],
  gmail: ['/integrations/gmail.svg', 'Gmail'],
  outlook: ['/integrations/outlook.svg', 'Outlook'],
  chrome: ['/integrations/chrome.svg', 'Chrome'],
  edge: ['/integrations/edge.svg', 'Microsoft Edge'],
  firefox: ['/integrations/firefox.svg', 'Firefox'],
  safari: ['/integrations/safari.svg', 'Safari'],
  webex: ['/integrations/webex.svg', 'Webex'],
  hubspot: ['/integrations/hubspot.svg', 'HubSpot'],
  zapier: ['/integrations/zapier.svg', 'Zapier'],
  greenhouse: ['/integrations/greenhouse.svg', 'Greenhouse'],
  linkedin: ['/integrations/linkedin.svg', 'LinkedIn'],
  notion: ['/integrations/notion.svg', 'Notion'],
  intercom: ['/integrations/intercom.svg', 'Intercom'],
  activecampaign: ['/integrations/activecampaign.svg', 'ActiveCampaign'],
  paypal: ['/integrations/paypal.svg', 'PayPal'],
  microsoft: ['/integrations/microsoft.svg', 'Microsoft'],
  google: ['/integrations/google.svg', 'Google'],
  apple: ['/integrations/apple.svg', 'Apple'],
  android: ['/integrations/android.svg', 'Google Play'],
  windows: ['/integrations/windows.svg', 'Windows'],
  macos: ['/integrations/apple.svg', 'macOS'],
  api: ['/integrations/api.svg', 'API'],
  analytics: ['/integrations/analytics.svg', 'Analytics'],
  openai: ['/integrations/openai.svg', 'ChatGPT / OpenAI'],
  claude: ['/integrations/claude.svg', 'Claude'],
  'wispr-flow': ['/integrations/wispr-flow.svg', 'Wispr Flow'],
  webhooks: ['/integrations/api.svg', 'Webhooks'],
  embed: ['/integrations/api.svg', 'Website embeds'],
  sso: ['/integrations/microsoft.svg', 'SSO'],
  audit: ['/integrations/analytics.svg', 'Audit readiness'],
  'ios-app': ['/integrations/apple.svg', 'iOS app'],
  'android-app': ['/integrations/android.svg', 'Android app'],
  'windows-app': ['/integrations/windows.svg', 'Windows app'],
  'macos-app': ['/integrations/apple.svg', 'macOS app']
};

const languageOptions = [
  'English','Portuguese','Spanish','French','German','Italian','Dutch','Polish','Swedish','Norwegian','Danish','Finnish',
  'Irish','Czech','Slovak','Hungarian','Romanian','Bulgarian','Greek','Turkish','Arabic','Hebrew','Hindi','Bengali',
  'Chinese','Japanese','Korean','Vietnamese','Thai','Indonesian','Malay','Filipino','Russian','Ukrainian','Portuguese (Brazil)'
];

const countryOptions = [
  'Portugal','United States','United Kingdom','Canada','Australia','Spain','France','Germany','Italy','Netherlands','Belgium','Ireland',
  'Switzerland','Austria','Sweden','Norway','Denmark','Finland','Poland','Czech Republic','Slovakia','Hungary','Romania','Brazil',
  'Mexico','Argentina','Chile','Colombia','India','Singapore','Japan','South Korea','China','United Arab Emirates','South Africa'
];

const profileDateFormats = ['Month day, year', 'Day month year', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'ISO date'];
const profileTimeFormats = ['24h', '12h'];

const i18n = {
  Portuguese: {
    Dashboard: 'Painel', 'Event Types': 'Tipos de evento', Bookings: 'Reservas', Contacts: 'Contactos', Availability: 'Disponibilidade', Team: 'Equipa', Integrations: 'Integrações', Extensions: 'Extensões', 'Guest Page': 'Página pública', Profile: 'Perfil', Settings: 'Definições',
    'Save settings': 'Guardar definições', 'Workspace preferences': 'Preferências do workspace', Preferences: 'Preferências', 'Booking policy': 'Política de reservas', Notifications: 'Notificações', Branding: 'Marca', Payments: 'Pagamentos', Security: 'Segurança', Data: 'Dados', Readiness: 'Preparação',
    Language: 'Idioma', 'Date format': 'Formato de data', 'Start of week': 'Início da semana', 'Default meeting method': 'Método de reunião padrão', 'Booking window days': 'Janela de reserva em dias', 'Max bookings/day': 'Máximo de reservas/dia', 'Cancel notice hours': 'Aviso para cancelar em horas',
    'Allow guests to reschedule': 'Permitir reagendamento', 'Allow guests to cancel': 'Permitir cancelamento', 'Require host approval': 'Exigir aprovação', 'Collect phone number': 'Recolher telefone', 'Send confirmation emails': 'Enviar confirmações por email', 'Send reminder emails': 'Enviar lembretes por email',
    'Public page branding': 'Marca da página pública', 'Accent color': 'Cor principal', Theme: 'Tema', Currency: 'Moeda', Provider: 'Fornecedor', General: 'Geral', Guests: 'Convidados', Email: 'Email', Design: 'Design', 'Stripe-ready': 'Preparado para Stripe'
  },
  Spanish: { Dashboard: 'Panel', 'Event Types': 'Tipos de evento', Bookings: 'Reservas', Contacts: 'Contactos', Availability: 'Disponibilidad', Team: 'Equipo', Integrations: 'Integraciones', Extensions: 'Extensiones', 'Guest Page': 'Página pública', Profile: 'Perfil', Settings: 'Configuración', 'Save settings': 'Guardar configuración', Language: 'Idioma', 'Workspace preferences': 'Preferencias del espacio', 'Booking policy': 'Política de reservas', Notifications: 'Notificaciones', Branding: 'Marca', Payments: 'Pagos', Security: 'Seguridad', Data: 'Datos', Readiness: 'Preparación' },
  French: { Dashboard: 'Tableau de bord', 'Event Types': "Types d'événements", Bookings: 'Réservations', Contacts: 'Contacts', Availability: 'Disponibilités', Team: 'Équipe', Integrations: 'Intégrations', Extensions: 'Extensions', 'Guest Page': 'Page publique', Profile: 'Profil', Settings: 'Paramètres', 'Save settings': 'Enregistrer', Language: 'Langue', 'Workspace preferences': 'Préférences', 'Booking policy': 'Règles de réservation', Notifications: 'Notifications', Branding: 'Marque', Payments: 'Paiements', Security: 'Sécurité', Data: 'Données', Readiness: 'Préparation' },
  German: { Dashboard: 'Dashboard', 'Event Types': 'Terminarten', Bookings: 'Buchungen', Contacts: 'Kontakte', Availability: 'Verfügbarkeit', Team: 'Team', Integrations: 'Integrationen', Extensions: 'Erweiterungen', 'Guest Page': 'Öffentliche Seite', Profile: 'Profil', Settings: 'Einstellungen', 'Save settings': 'Speichern', Language: 'Sprache', 'Workspace preferences': 'Arbeitsbereich', 'Booking policy': 'Buchungsregeln', Notifications: 'Benachrichtigungen', Branding: 'Branding', Payments: 'Zahlungen', Security: 'Sicherheit', Data: 'Daten', Readiness: 'Bereitschaft' },
  Italian: { Dashboard: 'Dashboard', 'Event Types': 'Tipi di evento', Bookings: 'Prenotazioni', Contacts: 'Contatti', Availability: 'Disponibilità', Team: 'Team', Integrations: 'Integrazioni', Extensions: 'Estensioni', 'Guest Page': 'Pagina pubblica', Profile: 'Profilo', Settings: 'Impostazioni', 'Save settings': 'Salva', Language: 'Lingua' },
  Dutch: { Dashboard: 'Dashboard', 'Event Types': 'Afspraaktypen', Bookings: 'Boekingen', Contacts: 'Contacten', Availability: 'Beschikbaarheid', Team: 'Team', Integrations: 'Integraties', Extensions: 'Extensies', 'Guest Page': 'Publieke pagina', Profile: 'Profiel', Settings: 'Instellingen', 'Save settings': 'Opslaan', Language: 'Taal' },
  Polish: { Dashboard: 'Panel', 'Event Types': 'Typy wydarzeń', Bookings: 'Rezerwacje', Contacts: 'Kontakty', Availability: 'Dostępność', Team: 'Zespół', Integrations: 'Integracje', Extensions: 'Rozszerzenia', 'Guest Page': 'Strona publiczna', Profile: 'Profil', Settings: 'Ustawienia', 'Save settings': 'Zapisz', Language: 'Język' },
  Arabic: { Dashboard: 'لوحة التحكم', 'Event Types': 'أنواع الاجتماعات', Bookings: 'الحجوزات', Contacts: 'جهات الاتصال', Availability: 'التوفر', Team: 'الفريق', Integrations: 'التكاملات', Extensions: 'الإضافات', 'Guest Page': 'الصفحة العامة', Profile: 'الملف الشخصي', Settings: 'الإعدادات', 'Save settings': 'حفظ الإعدادات', Language: 'اللغة' },
  Chinese: { Dashboard: '仪表盘', 'Event Types': '活动类型', Bookings: '预约', Contacts: '联系人', Availability: '可用时间', Team: '团队', Integrations: '集成', Extensions: '浏览器扩展', 'Guest Page': '公开页面', Profile: '资料', Settings: '设置', 'Save settings': '保存设置', Language: '语言' },
  Japanese: { Dashboard: 'ダッシュボード', 'Event Types': 'イベントタイプ', Bookings: '予約', Contacts: '連絡先', Availability: '空き時間', Team: 'チーム', Integrations: '連携', Extensions: '拡張機能', 'Guest Page': '公開ページ', Profile: 'プロフィール', Settings: '設定', 'Save settings': '設定を保存', Language: '言語' },
  Korean: { Dashboard: '대시보드', 'Event Types': '이벤트 유형', Bookings: '예약', Contacts: '연락처', Availability: '가능 시간', Team: '팀', Integrations: '연동', Extensions: '확장 프로그램', 'Guest Page': '공개 페이지', Profile: '프로필', Settings: '설정', 'Save settings': '설정 저장', Language: '언어' }
};

Object.assign(i18n, {
  Swedish: { Dashboard: 'Oversikt', 'Event Types': 'Eventtyper', Bookings: 'Bokningar', Contacts: 'Kontakter', Availability: 'Tillganglighet', Team: 'Team', Integrations: 'Integrationer', Extensions: 'Tillagg', 'Guest Page': 'Publik sida', Profile: 'Profil', Settings: 'Installningar', 'Save settings': 'Spara installningar', Language: 'Sprak' },
  Norwegian: { Dashboard: 'Oversikt', 'Event Types': 'Arrangementstyper', Bookings: 'Bookinger', Contacts: 'Kontakter', Availability: 'Tilgjengelighet', Team: 'Team', Integrations: 'Integrasjoner', Extensions: 'Utvidelser', 'Guest Page': 'Offentlig side', Profile: 'Profil', Settings: 'Innstillinger', 'Save settings': 'Lagre innstillinger', Language: 'Sprak' },
  Danish: { Dashboard: 'Oversigt', 'Event Types': 'Eventtyper', Bookings: 'Bookinger', Contacts: 'Kontakter', Availability: 'Tilgaengelighed', Team: 'Team', Integrations: 'Integrationer', Extensions: 'Udvidelser', 'Guest Page': 'Offentlig side', Profile: 'Profil', Settings: 'Indstillinger', 'Save settings': 'Gem indstillinger', Language: 'Sprog' },
  Finnish: { Dashboard: 'Hallintapaneeli', 'Event Types': 'Tapahtumatyypit', Bookings: 'Varaukset', Contacts: 'Yhteystiedot', Availability: 'Saatavuus', Team: 'Tiimi', Integrations: 'Integraatiot', Extensions: 'Laajennukset', 'Guest Page': 'Julkinen sivu', Profile: 'Profiili', Settings: 'Asetukset', 'Save settings': 'Tallenna asetukset', Language: 'Kieli' },
  Irish: { Dashboard: 'Painéal', 'Event Types': 'Cineálacha imeachta', Bookings: 'Áirithintí', Contacts: 'Teagmhálacha', Availability: 'Infhaighteacht', Team: 'Foireann', Integrations: 'Comhtháthuithe', Extensions: 'Síntí', 'Guest Page': 'Leathanach poiblí', Profile: 'Próifíl', Settings: 'Socruithe', 'Save settings': 'Sábháil socruithe', Language: 'Teanga' },
  Czech: { Dashboard: 'Prehled', 'Event Types': 'Typy udalosti', Bookings: 'Rezervace', Contacts: 'Kontakty', Availability: 'Dostupnost', Team: 'Tym', Integrations: 'Integrace', Extensions: 'Rozsireni', 'Guest Page': 'Verejna stranka', Profile: 'Profil', Settings: 'Nastaveni', 'Save settings': 'Ulozit nastaveni', Language: 'Jazyk' },
  Slovak: { Dashboard: 'Prehlad', 'Event Types': 'Typy udalosti', Bookings: 'Rezervacie', Contacts: 'Kontakty', Availability: 'Dostupnost', Team: 'Tim', Integrations: 'Integracie', Extensions: 'Rozsirenia', 'Guest Page': 'Verejna stranka', Profile: 'Profil', Settings: 'Nastavenia', 'Save settings': 'Ulozit nastavenia', Language: 'Jazyk' },
  Hungarian: { Dashboard: 'Iranyitopult', 'Event Types': 'Esemenytipusok', Bookings: 'Foglalasok', Contacts: 'Kapcsolatok', Availability: 'Elerhetoseg', Team: 'Csapat', Integrations: 'Integraciok', Extensions: 'Bovitmenyek', 'Guest Page': 'Nyilvanos oldal', Profile: 'Profil', Settings: 'Beallitasok', 'Save settings': 'Beallitasok mentese', Language: 'Nyelv' },
  Romanian: { Dashboard: 'Panou', 'Event Types': 'Tipuri de evenimente', Bookings: 'Rezervari', Contacts: 'Contacte', Availability: 'Disponibilitate', Team: 'Echipa', Integrations: 'Integrari', Extensions: 'Extensii', 'Guest Page': 'Pagina publica', Profile: 'Profil', Settings: 'Setari', 'Save settings': 'Salveaza setarile', Language: 'Limba' },
  Bulgarian: { Dashboard: 'Tablo', 'Event Types': 'Tipove sabitiya', Bookings: 'Rezervatsii', Contacts: 'Kontakti', Availability: 'Nalichnost', Team: 'Ekip', Integrations: 'Integratsii', Extensions: 'Razshirenia', 'Guest Page': 'Publichna stranitsa', Profile: 'Profil', Settings: 'Nastroyki', 'Save settings': 'Zapazi nastroykite', Language: 'Ezik' },
  Greek: { Dashboard: 'Pinakas', 'Event Types': 'Typoi ekdiloseon', Bookings: 'Kratiseis', Contacts: 'Epafes', Availability: 'Diathesimotita', Team: 'Omada', Integrations: 'Ensomatoseis', Extensions: 'Epektaseis', 'Guest Page': 'Dimosia selida', Profile: 'Profil', Settings: 'Rythmiseis', 'Save settings': 'Apothikefsi rythmiseon', Language: 'Glossa' },
  Turkish: { Dashboard: 'Panel', 'Event Types': 'Etkinlik turleri', Bookings: 'Rezervasyonlar', Contacts: 'Kisiler', Availability: 'Uygunluk', Team: 'Ekip', Integrations: 'Entegrasyonlar', Extensions: 'Uzantilar', 'Guest Page': 'Herkese acik sayfa', Profile: 'Profil', Settings: 'Ayarlar', 'Save settings': 'Ayarlari kaydet', Language: 'Dil' },
  Hebrew: { Dashboard: 'Dashboard', 'Event Types': 'Event types', Bookings: 'Bookings', Contacts: 'Contacts', Availability: 'Availability', Team: 'Team', Integrations: 'Integrations', Extensions: 'Extensions', 'Guest Page': 'Public page', Profile: 'Profile', Settings: 'Settings', 'Save settings': 'Save settings', Language: 'Language' },
  Hindi: { Dashboard: 'Dashboard', 'Event Types': 'Event types', Bookings: 'Bookings', Contacts: 'Contacts', Availability: 'Availability', Team: 'Team', Integrations: 'Integrations', Extensions: 'Extensions', 'Guest Page': 'Public page', Profile: 'Profile', Settings: 'Settings', 'Save settings': 'Save settings', Language: 'Language' },
  Bengali: { Dashboard: 'Dashboard', 'Event Types': 'Event types', Bookings: 'Bookings', Contacts: 'Contacts', Availability: 'Availability', Team: 'Team', Integrations: 'Integrations', Extensions: 'Extensions', 'Guest Page': 'Public page', Profile: 'Profile', Settings: 'Settings', 'Save settings': 'Save settings', Language: 'Language' },
  Vietnamese: { Dashboard: 'Bang dieu khien', 'Event Types': 'Loai su kien', Bookings: 'Lich hen', Contacts: 'Lien he', Availability: 'Thoi gian ranh', Team: 'Nhom', Integrations: 'Tich hop', Extensions: 'Tien ich', 'Guest Page': 'Trang cong khai', Profile: 'Ho so', Settings: 'Cai dat', 'Save settings': 'Luu cai dat', Language: 'Ngon ngu' },
  Thai: { Dashboard: 'Dashboard', 'Event Types': 'Event types', Bookings: 'Bookings', Contacts: 'Contacts', Availability: 'Availability', Team: 'Team', Integrations: 'Integrations', Extensions: 'Extensions', 'Guest Page': 'Public page', Profile: 'Profile', Settings: 'Settings', 'Save settings': 'Save settings', Language: 'Language' },
  Indonesian: { Dashboard: 'Dasbor', 'Event Types': 'Jenis acara', Bookings: 'Pemesanan', Contacts: 'Kontak', Availability: 'Ketersediaan', Team: 'Tim', Integrations: 'Integrasi', Extensions: 'Ekstensi', 'Guest Page': 'Halaman publik', Profile: 'Profil', Settings: 'Pengaturan', 'Save settings': 'Simpan pengaturan', Language: 'Bahasa' },
  Malay: { Dashboard: 'Papan pemuka', 'Event Types': 'Jenis acara', Bookings: 'Tempahan', Contacts: 'Kenalan', Availability: 'Ketersediaan', Team: 'Pasukan', Integrations: 'Integrasi', Extensions: 'Sambungan', 'Guest Page': 'Halaman awam', Profile: 'Profil', Settings: 'Tetapan', 'Save settings': 'Simpan tetapan', Language: 'Bahasa' },
  Filipino: { Dashboard: 'Dashboard', 'Event Types': 'Mga uri ng event', Bookings: 'Mga booking', Contacts: 'Mga contact', Availability: 'Availability', Team: 'Team', Integrations: 'Integrations', Extensions: 'Extensions', 'Guest Page': 'Public page', Profile: 'Profile', Settings: 'Settings', 'Save settings': 'I-save ang settings', Language: 'Wika' },
  Russian: { Dashboard: 'Panel', 'Event Types': 'Tipy sobytiy', Bookings: 'Bronirovaniya', Contacts: 'Kontakty', Availability: 'Dostupnost', Team: 'Komanda', Integrations: 'Integratsii', Extensions: 'Rasshireniya', 'Guest Page': 'Publichnaya stranitsa', Profile: 'Profil', Settings: 'Nastroyki', 'Save settings': 'Sokhranit nastroyki', Language: 'Yazyk' },
  Ukrainian: { Dashboard: 'Panel', 'Event Types': 'Typy podii', Bookings: 'Broniuvannia', Contacts: 'Kontakty', Availability: 'Dostupnist', Team: 'Komanda', Integrations: 'Intehratsii', Extensions: 'Rozshyrennia', 'Guest Page': 'Publichna storinka', Profile: 'Profil', Settings: 'Nalashtuvannia', 'Save settings': 'Zberehty nalashtuvannia', Language: 'Mova' },
  'Portuguese (Brazil)': { Dashboard: 'Painel', 'Event Types': 'Tipos de evento', Bookings: 'Reservas', Contacts: 'Contatos', Availability: 'Disponibilidade', Team: 'Equipe', Integrations: 'Integracoes', Extensions: 'Extensoes', 'Guest Page': 'Pagina publica', Profile: 'Perfil', Settings: 'Configuracoes', 'Save settings': 'Salvar configuracoes', Language: 'Idioma' }
});

const languageMeta = {
  English: ['en', 'ltr'], Portuguese: ['pt', 'ltr'], Spanish: ['es', 'ltr'], French: ['fr', 'ltr'],
  German: ['de', 'ltr'], Italian: ['it', 'ltr'], Dutch: ['nl', 'ltr'], Polish: ['pl', 'ltr'],
  Swedish: ['sv', 'ltr'], Norwegian: ['no', 'ltr'], Danish: ['da', 'ltr'], Finnish: ['fi', 'ltr'],
  Irish: ['ga', 'ltr'], Czech: ['cs', 'ltr'], Slovak: ['sk', 'ltr'], Hungarian: ['hu', 'ltr'],
  Romanian: ['ro', 'ltr'], Bulgarian: ['bg', 'ltr'], Greek: ['el', 'ltr'], Turkish: ['tr', 'ltr'],
  Arabic: ['ar', 'rtl'], Hebrew: ['he', 'rtl'], Hindi: ['hi', 'ltr'], Bengali: ['bn', 'ltr'],
  Chinese: ['zh', 'ltr'], Japanese: ['ja', 'ltr'], Korean: ['ko', 'ltr'], Vietnamese: ['vi', 'ltr'],
  Thai: ['th', 'ltr'], Indonesian: ['id', 'ltr'], Malay: ['ms', 'ltr'], Filipino: ['fil', 'ltr'],
  Russian: ['ru', 'ltr'], Ukrainian: ['uk', 'ltr'], 'Portuguese (Brazil)': ['pt-BR', 'ltr']
};

const marketingTools = [
  ['zoom', 'Zoom'], ['salesforce', 'Salesforce'], ['google-calendar', 'Google Calendar'], ['slack', 'Slack'],
  ['teams', 'Microsoft Teams'], ['gmail', 'Gmail'], ['outlook', 'Outlook'], ['chrome', 'Chrome'],
  ['webex', 'Webex'], ['hubspot', 'HubSpot'], ['zapier', 'Zapier'], ['greenhouse', 'Greenhouse'],
  ['linkedin', 'LinkedIn'], ['stripe', 'Stripe'], ['notion', 'Notion'], ['intercom', 'Intercom'],
  ['activecampaign', 'ActiveCampaign'], ['paypal', 'PayPal'], ['openai', 'ChatGPT'], ['wispr-flow', 'Wispr Flow']
];

const browserExtensions = [
  { id: 'chrome', name: 'Chrome extension', browser: 'Chrome', status: 'Package ready', href: '/downloads/chrome-extension', copy: 'Share Orbit links from Gmail, LinkedIn, Salesforce, and any webpage.' },
  { id: 'edge', name: 'Microsoft Edge add-on', browser: 'Edge', status: 'Package ready', href: '/downloads/edge-extension', copy: 'Use Orbit directly inside Microsoft 365, Outlook web, and your daily browser.' },
  { id: 'firefox', name: 'Firefox extension', browser: 'Firefox', status: 'Store prep', href: '/downloads/firefox-extension', copy: 'Quick copy booking links and create meetings without opening the dashboard.' },
  { id: 'safari', name: 'Safari extension', browser: 'Safari', status: 'Planned', href: '/downloads/safari-extension', copy: 'Prepare Orbit links for Apple users across Safari and iOS workflows.' },
  { id: 'outlook', name: 'Outlook add-in', browser: 'Outlook', status: 'Spec ready', href: '/downloads/outlook-add-in', copy: 'Insert booking links directly inside Outlook compose windows.' }
];

const featureCatalog = [
  ['scheduling-automation', 'Scheduling automation', 'Let guests book while Orbit handles rules, conflicts, notifications, and follow-up actions.', ['Real-time availability windows', 'Buffers, notice periods, and booking limits', 'Self-service guest rescheduling']],
  ['meeting-assistant', 'Meeting assistant', 'Prepare notes, meeting context, and next actions around every scheduled conversation.', ['Invitee questions before the meeting', 'Customer history in one place', 'AI-ready handoff fields for tools like Claude']],
  ['contacts', 'Contacts', 'Turn every invitee into a useful customer record with booking history and internal notes.', ['Automatic customer directory', 'Revenue and booking history', 'Private internal notes']],
  ['payments', 'Payments', 'Collect deposits, paid consultation fees, and appointment payments before a meeting is confirmed.', ['Stripe-ready checkout', 'Mock mode for safe testing', 'Paid and free event types']],
  ['availability', 'Customizable availability', 'Model the real shape of your working week without forcing guests through calendar back-and-forth.', ['Weekly working hours', 'Date overrides', 'Time zone aware scheduling']],
  ['mobile-apps', 'Mobile apps', 'Use responsive Orbit screens today and prepare native iOS and Android wrappers when marketplace launch begins.', ['Installable PWA', 'Tablet-friendly layouts', 'Native roadmap for App Store and Google Play']],
  ['browser-extensions', 'Browser extensions', 'Share booking links from email, CRM, LinkedIn, support tools, and any page where work happens.', ['Chrome and Edge package checklist', 'Quick event shortcuts', 'Gmail, Outlook, LinkedIn and CRM workflows']],
  ['routing', 'Meeting routing', 'Send guests to the right person or group with individual, collective, and round-robin event types.', ['Round robin host pools', 'Collective availability', 'Team assignment visibility']],
  ['event-types', 'Event Types', 'Create precise booking options for discovery calls, paid sessions, interviews, classes, webinars, and custom flows.', ['Template library', 'Free-form custom events', 'Questions, prices, colors, locations, capacity']],
  ['embeds', 'Email & website embeds', 'Bring scheduling into websites, signatures, landing pages, and email outreach.', ['Public booking links', 'Embed-ready event URLs', 'Share snippets for campaigns']],
  ['reminders', 'Reminders & follow-ups', 'Keep guests and hosts aligned before and after every meeting.', ['Confirmation emails', 'Reminder timing controls', 'Reschedule and cancellation links']],
  ['polls', 'Meeting polls', 'Plan multi-person meetings by collecting preferred times before publishing a final booking.', ['Poll roadmap', 'Availability voting model', 'Team scheduling foundation']],
  ['analytics', 'Analytics', 'Understand booking volume, conversion, revenue, and operational health.', ['Dashboard metrics', 'Revenue signals', 'Launch readiness checks']],
  ['admin', 'Admin management', 'Run Orbit as a workspace with roles, permissions, setup checks, and account controls.', ['Owner, admin, member roles', 'Workspace settings', 'Security and export controls']]
];

const solutionCatalog = [
  ['individuals', 'For individuals', 'Launch a clean booking page, connect your calendar, and stop negotiating meeting times.'],
  ['small-business', 'For small businesses', 'Coordinate clients, paid calls, team availability, and support handoffs from one workspace.'],
  ['enterprise', 'For large companies', 'Prepare role-based scheduling, team routing, security settings, and integration governance.'],
  ['sales', 'Sales', 'Route demos, discovery, follow-up calls, and paid advisory sessions from CRM and outreach workflows.'],
  ['recruiting', 'Recruiting', 'Schedule candidate screens, panel interviews, and hiring team availability with less admin work.'],
  ['customer-success', 'Customer success', 'Run onboarding, check-ins, escalations, and success reviews with structured guest intake.'],
  ['education', 'Education', 'Offer office hours, group classes, webinars, tours, and admissions interviews.'],
  ['consulting', 'Consulting', 'Sell discovery, strategy, implementation, and expert sessions with clear intake questions.']
];

const resourceCatalog = [
  ['help-center', 'Help center', 'Step-by-step support content for account setup, calendar sync, bookings, billing, and troubleshooting.'],
  ['resource-center', 'Resource center', 'Guides and playbooks for launching a scheduling operation around Orbit.'],
  ['blog', 'Blog', 'Product thinking, launch notes, scheduling strategy, and workflow ideas.'],
  ['customer-stories', 'Customer stories', 'Examples of how service businesses, teams, and solo operators use Orbit.'],
  ['learning-hub', 'Learning hub', 'Practical lessons for availability design, event type strategy, and guest experience.'],
  ['community', 'Orbit community', 'A future home for templates, workflows, and scheduling operators.'],
  ['developer-tools', 'Developer tools', 'API, webhook, embed, and extension primitives for custom scheduling products.'],
  ['release-notes', 'Release notes', 'Track product improvements, migrations, integrations, and launch readiness changes.'],
  ['compare', 'Compare', 'Understand how Orbit compares to traditional scheduling tools and calendar-only workflows.']
];

const companyCatalog = [
  ['about', 'About us', 'Orbit is building a calm scheduling operating system for modern service businesses and teams.'],
  ['leadership', 'Leadership', 'A lean product-led company focused on speed, clarity, reliability, and customer trust.'],
  ['careers', 'Careers', 'Join the team building scheduling infrastructure for people who run their work through meetings.'],
  ['newsroom', 'Newsroom', 'Product announcements, launch updates, and company milestones.'],
  ['partners', 'Become a partner', 'Work with Orbit on implementation, templates, integrations, and customer workflows.']
];

const integrationCatalog = [
  ['google-calendar', 'Google Calendar', 'Google ecosystem', 'Calendar sync, conflict protection, and event creation.'],
  ['google-meet', 'Google Meet', 'Google ecosystem', 'Meet links managed through Google Calendar events.'],
  ['gmail', 'Gmail', 'Google ecosystem', 'Share booking links from email and customer conversations.'],
  ['google', 'Google Analytics', 'Google ecosystem', 'Prepare analytics-ready scheduling and conversion flows.'],
  ['teams', 'Microsoft Teams', 'Microsoft ecosystem', 'Create Teams meetings for Microsoft 365 workspaces.'],
  ['outlook', 'Outlook', 'Microsoft ecosystem', 'Calendar and inbox workflows for Microsoft-heavy teams.'],
  ['microsoft', 'Microsoft 365', 'Microsoft ecosystem', 'SSO, Teams, Outlook, and enterprise scheduling readiness.'],
  ['zoom', 'Zoom', 'Video conferencing', 'Create Zoom meeting links for demos, consulting, coaching, and support.'],
  ['webex', 'Webex', 'Video conferencing', 'Support enterprise video meeting workflows.'],
  ['stripe', 'Stripe', 'Payment processors', 'Collect payment for paid appointments and deposits.'],
  ['paypal', 'PayPal', 'Payment processors', 'Add global payment options for paid sessions.'],
  ['salesforce', 'Salesforce', 'Sales & CRM', 'Route prospects from CRM records into the right event type.'],
  ['hubspot', 'HubSpot', 'Sales & CRM', 'Keep booking workflows close to pipeline and customer records.'],
  ['activecampaign', 'ActiveCampaign', 'Sales & CRM', 'Trigger scheduling from marketing automation journeys.'],
  ['linkedin', 'LinkedIn', 'Sales & CRM', 'Share booking links during prospecting, recruiting, and networking.'],
  ['greenhouse', 'Greenhouse', 'Recruiting & ATS', 'Coordinate candidate screens and panel interviews.'],
  ['slack', 'Slack', 'Email messaging', 'Send booking activity and reminders into team channels.'],
  ['intercom', 'Intercom', 'Email messaging', 'Offer meetings directly from support and customer conversations.'],
  ['notion', 'Notion', 'Productivity', 'Document meeting playbooks and keep scheduling links near knowledge.'],
  ['zapier', 'Zapier', 'API & connectors', 'Connect Orbit to thousands of workflow destinations.'],
  ['openai', 'ChatGPT / OpenAI', 'AI', 'Chat live with OpenAI models while keeping Orbit context and review-first actions.'],
  ['claude', 'Claude', 'AI', 'Prepare AI-assisted scheduling workflows, meeting briefs, and follow-up notes.'],
  ['wispr-flow', 'Wispr Flow', 'AI', 'Dictate scheduling prompts, booking notes, and follow-ups into Orbit AI.'],
  ['api', 'Orbit API', 'API & connectors', 'Build custom scheduling flows with Orbit endpoints and webhooks.'],
  ['webhooks', 'Webhooks', 'API & connectors', 'Send booking, cancellation, payment, and routing events into your own systems.'],
  ['embed', 'Website embeds', 'Embed Orbit', 'Place booking flows, event links, and scheduling CTAs inside websites and campaigns.'],
  ['sso', 'SSO', 'Security & compliance', 'Prepare enterprise login policies, identity provider controls, and team access governance.'],
  ['audit', 'Audit readiness', 'Security & compliance', 'Track operational settings, integrations, and account controls before launch.'],
  ['analytics', 'Analytics', 'Analytics', 'Measure booking conversion, source performance, and operations.'],
  ['chrome', 'Chrome extension', 'Extensions & Apps', 'Use Orbit from Gmail, LinkedIn, CRM pages, and web apps.'],
  ['edge', 'Edge extension', 'Extensions & Apps', 'Bring Orbit into Microsoft Edge and M365 browser workflows.'],
  ['firefox', 'Firefox extension', 'Extensions & Apps', 'Prepare quick scheduling actions for Firefox users.'],
  ['safari', 'Safari extension', 'Extensions & Apps', 'Prepare Safari and Apple ecosystem scheduling actions.'],
  ['ios-app', 'iOS app', 'Extensions & Apps', 'Install Orbit as a mobile-first scheduling workspace and prepare App Store packaging.'],
  ['android-app', 'Android app', 'Extensions & Apps', 'Install Orbit on Android and prepare Google Play packaging.']
];

const footerGroups = [
  ['Product', [
    ['Scheduling automation', '/features/scheduling-automation'],
    ['Meeting assistant', '/features/meeting-assistant'],
    ['Contacts', '/features/contacts'],
    ['Payments', '/features/payments'],
    ['Customizable availability', '/features/availability'],
    ['Mobile apps', '/features/mobile-apps'],
    ['Browser extensions', '/features/browser-extensions'],
    ['Meeting routing', '/features/routing'],
    ['Event Types', '/features/event-types'],
    ['Email & website embeds', '/features/embeds'],
    ['Reminders & follow-ups', '/features/reminders'],
    ['Meeting polls', '/features/polls'],
    ['Analytics', '/features/analytics'],
    ['Admin management', '/features/admin']
  ]],
  ['Integrations', [
    ['Google ecosystem', '/integrations/google-ecosystem'],
    ['Microsoft ecosystem', '/integrations/microsoft-ecosystem'],
    ['Calendars', '/integrations/calendars'],
    ['Video conferencing', '/integrations/video-conferencing'],
    ['Payment processors', '/integrations/payment-processors'],
    ['Sales & CRM', '/integrations/sales-crm'],
    ['Recruiting & ATS', '/integrations/recruiting-ats'],
    ['Email messaging', '/integrations/email-messaging'],
    ['Embed Orbit', '/integrations/embed-orbit'],
    ['Analytics', '/integrations/analytics'],
    ['API & connectors', '/integrations/api-connectors'],
    ['Security & compliance', '/integrations/security-compliance']
  ]],
  ['Orbit', [
    ['Pricing', '/pricing'],
    ['Product overview', '/features'],
    ['Solutions', '/solutions'],
    ['For individuals', '/solutions/individuals'],
    ['For small businesses', '/solutions/small-business'],
    ['For large companies', '/solutions/enterprise'],
    ['Compare', '/resources/compare'],
    ['Security', '/privacy#security'],
    ['Sign up for free', '/signup'],
    ['Talk to us', '/contact'],
    ['Get a demo', '/contact#demo']
  ]],
  ['Resources', [
    ['Help center', '/resources/help-center'],
    ['Resource center', '/resources/resource-center'],
    ['Blog', '/resources/blog'],
    ['Customer stories', '/resources/customer-stories'],
    ['Learning hub', '/resources/learning-hub'],
    ['Orbit community', '/resources/community'],
    ['Developer tools', '/resources/developer-tools'],
    ['Release notes', '/resources/release-notes']
  ]],
  ['Company', [
    ['About us', '/company/about'],
    ['Leadership', '/company/leadership'],
    ['Careers', '/company/careers'],
    ['Newsroom', '/company/newsroom'],
    ['Become a partner', '/contact#partners'],
    ['Contact us', '/contact']
  ]]
];

const downloadLinks = [
  ['windows', 'Windows app', '/downloads/windows'],
  ['macos', 'macOS app', '/downloads/macos'],
  ['apple', 'App Store', '/downloads/ios-app'],
  ['android', 'Google Play', '/downloads/android-app'],
  ['chrome', 'Chrome extension', '/downloads/chrome-extension'],
  ['edge', 'Edge extension', '/downloads/edge-extension'],
  ['firefox', 'Firefox extension', '/downloads/firefox-extension'],
  ['safari', 'Safari extension', '/downloads/safari-extension'],
  ['outlook', 'Outlook add-in', '/downloads/outlook-add-in']
];

const eventTemplates = [
  { id: 'custom', format: 'one-on-one', name: 'Custom event type', duration: 30, price: 0, location: 'Google Meet', color: '#c5f53c', description: '', questions: ['What should we cover?'] },
  { id: 'intro-call', format: 'one-on-one', name: 'Intro Call', duration: 30, price: 0, location: 'Google Meet', color: '#c5f53c', description: 'A simple one-on-one meeting for introductions, client calls, or coffee chats.', questions: ['What would you like to discuss?'] },
  { id: 'candidate-screen', format: 'one-on-one', name: 'Candidate Screen', duration: 30, price: 0, location: 'Google Meet', color: '#7dd3fc', description: 'A structured first conversation with a candidate.', questions: ['Which role are you applying for?', 'Share anything we should review before the call.'] },
  { id: 'office-hours', format: 'one-on-one', name: 'Office Hours', duration: 20, price: 0, location: 'Google Meet', color: '#facc15', description: 'Short focused time for students, clients, or internal teammates.', questions: ['What topic should we focus on?'] },
  { id: 'webinar', format: 'group', name: 'Webinar', duration: 60, price: 0, location: 'Zoom', color: '#60a5fa', description: 'A group event where multiple invitees can join the same time slot.', questions: ['What are you hoping to learn?'], capacity: 25 },
  { id: 'tour', format: 'group', name: 'Campus or Product Tour', duration: 45, price: 0, location: 'Google Meet', color: '#34d399', description: 'A tour-style group session for admissions, onboarding, or product walkthroughs.', questions: ['How many people are joining you?'], capacity: 10 },
  { id: 'class', format: 'group', name: 'Group Class', duration: 60, price: 25, location: 'Zoom', color: '#fb7185', description: 'A paid or free group class with limited seats per time slot.', questions: ['What is your experience level?'], capacity: 12 },
  { id: 'panel-interview', format: 'collective', name: 'Panel Interview', duration: 60, price: 0, location: 'Microsoft Teams', color: '#a78bfa', description: 'Multiple hosts meet one invitee when everyone is available.', questions: ['Which role is this interview for?'] },
  { id: 'product-discovery', format: 'collective', name: 'Product Discovery Call', duration: 45, price: 0, location: 'Google Meet', color: '#22d3ee', description: 'Bring several teammates into one discovery conversation with a prospect or client.', questions: ['What problem are you trying to solve?'] },
  { id: 'sales-routing', format: 'round-robin', name: 'Sales Routing Call', duration: 30, price: 0, location: 'Zoom', color: '#bef264', description: 'Rotate one-on-one meetings across available teammates.', questions: ['Company size', 'What are you evaluating?'] },
  { id: 'support-routing', format: 'round-robin', name: 'Support Triage Call', duration: 30, price: 0, location: 'Google Meet', color: '#f0abfc', description: 'Assign customers to the next available support teammate.', questions: ['What issue should we investigate?'] },
  { id: 'onboarding-rotation', format: 'round-robin', name: 'Client Onboarding Session', duration: 45, price: 0, location: 'Google Meet', color: '#fdba74', description: 'Rotate onboarding sessions across the client services team.', questions: ['What product or service are you onboarding to?'] }
];

function integrationLogo(id, className = '') {
  const [src, label] = integrationAssets[id] || ['', id];
  return `<span class="integration-brand ${className}">${src ? `<img src="${src}" alt="${label} logo">` : `<b>${escapeHtml(String(label).slice(0, 2).toUpperCase())}</b>`}</span>`;
}

function toolLogo(id, name, className = 'marketing-logo') {
  const [src, label] = integrationAssets[id] || ['', name];
  const fallback = String(label || name || id).split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
  return `<span class="integration-brand ${className} tool-logo tool-${id}">${src ? `<img src="${src}" alt="${escapeHtml(label)} logo">` : `<b>${escapeHtml(fallback)}</b>`}</span>`;
}

function eventFormatLabel(format = 'one-on-one') {
  return t(({ 'one-on-one': 'One-on-one', group: 'Group', collective: 'Collective', 'round-robin': 'Round robin' }[format] || 'One-on-one'));
}

function languageName() {
  const selected = state?.settings?.preferences?.language || 'English';
  return selected === 'Portuguese (Brazil)' ? 'Portuguese' : selected;
}

function t(text) {
  return i18n[languageName()]?.[text] || text;
}

function translateTextPreservingSpace(value = '') {
  const leading = value.match(/^\s*/)?.[0] || '';
  const trailing = value.match(/\s*$/)?.[0] || '';
  const core = value.trim();
  if (!core) return value;
  const translated = t(core);
  return translated === core ? value : `${leading}${translated}${trailing}`;
}

function localizeDom(root = document.body) {
  if (!root || languageName() === 'English') return;
  const blocked = new Set(['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA', 'OPTION', 'CODE']);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || blocked.has(parent.tagName) || parent.closest('[data-no-i18n]')) return NodeFilter.FILTER_REJECT;
      return node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(node => { node.nodeValue = translateTextPreservingSpace(node.nodeValue); });
  root.querySelectorAll('[placeholder], [title], [aria-label]').forEach(element => {
    ['placeholder', 'title', 'aria-label'].forEach(attribute => {
      if (!element.hasAttribute(attribute)) return;
      element.setAttribute(attribute, t(element.getAttribute(attribute)));
    });
  });
}

function displayCopy(value = '') {
  return t(String(value || ''));
}

function displayEventName(event = {}) {
  return displayCopy(event.name || 'Meeting');
}

function displayEventDescription(event = {}) {
  return displayCopy(event.description || '');
}

function displayQuestion(question = '') {
  return displayCopy(question);
}

Object.assign(i18n.Portuguese, {
  Workspace: 'Workspace',
  Home: 'Início',
  Scheduling: 'Agenda',
  'Log out': 'Terminar sessão',
  'Schedule command center': 'Centro de comando da agenda',
  'Everything you need to run your schedule, in one place.': 'Tudo o que precisas para gerir a tua agenda, num só lugar.',
  Upcoming: 'Próximas',
  Meetings: 'Reuniões',
  'Bookings this month': 'Reservas este mês',
  Confirmed: 'Confirmadas',
  Revenue: 'Receita',
  'Mock payments': 'Pagamentos simulados',
  'Create and manage the types of meetings people can book.': 'Cria e gere os tipos de reuniões que as pessoas podem reservar.',
  'New event type': 'Novo tipo de evento',
  'Every scheduled meeting in one place.': 'Todas as reuniões marcadas num só lugar.',
  'People who book with your workspace, with history and internal notes.': 'Pessoas que reservam no teu workspace, com histórico e notas internas.',
  'Set the hours you\'re open for bookings.': 'Define os horários em que aceitas reservas.',
  'Save changes': 'Guardar alterações',
  'Manage hosts, invitations, round-robin routing, and booking distribution.': 'Gere anfitriões, convites, rotação round-robin e distribuição de reservas.',
  'Invite teammate': 'Convidar colega',
  'Set how your public booking page appears to guests.': 'Define como a tua página pública de reservas aparece aos convidados.',
  'Save profile': 'Guardar perfil',
  'Control workspace preferences, guest policies, reminders, branding, and payment behavior.': 'Controla preferências do workspace, políticas para convidados, lembretes, marca e pagamentos.',
  'Preferences, branding, security and data': 'Preferências, marca, segurança e dados',
  'Public page identity and booking link': 'Identidade pública e link de reservas',
  'Sign out on this device': 'Terminar sessão neste dispositivo',
  'Guests can use their email link to pick a new time.': 'Os convidados podem usar o link recebido por email para escolher uma nova hora.',
  'Guests can cancel from their booking management link.': 'Os convidados podem cancelar através do link de gestão da reserva.',
  'Mark new paid or sensitive bookings for review later.': 'Marca novas reservas pagas ou sensíveis para revisão.',
  'Adds an optional phone field to guest booking forms.': 'Adiciona um campo opcional de telefone aos formulários de reserva.',
  'Email guests and hosts when a booking is created.': 'Envia email aos convidados e anfitriões quando uma reserva é criada.',
  'Prepare reminder timing for future automation.': 'Prepara o timing dos lembretes para automação futura.',
  'Public intro': 'Introdução pública',
  'Show prices on public page': 'Mostrar preços na página pública',
  'Display free or paid appointment pricing to guests.': 'Mostra aos convidados se a reunião é gratuita ou paga.',
  'Checkout mode': 'Modo de checkout',
  'Use Stripe when configured': 'Usar Stripe quando configurado',
  'Mock payments only': 'Apenas pagamentos simulados',
  'Account security': 'Segurança da conta',
  Access: 'Acesso',
  'Your Orbit data': 'Os teus dados Orbit',
  Privacy: 'Privacidade',
  'Download a portable copy of your workspace data or permanently close this account.': 'Descarrega uma cópia portátil dos dados do workspace ou fecha esta conta permanentemente.',
  'Export workspace data': 'Exportar dados do workspace',
  'Profile, event types, availability, bookings, team, preferences, and integration status.': 'Perfil, tipos de evento, disponibilidade, reservas, equipa, preferências e estado das integrações.',
  'Delete Orbit account': 'Eliminar conta Orbit',
  'Permanently removes this workspace and its booking data. This cannot be undone.': 'Remove permanentemente este workspace e os respetivos dados de reservas. Esta ação não pode ser anulada.',
  'Launch readiness': 'Preparação de lançamento',
  Production: 'Produção',
  'Orbit checks the live environment without exposing credentials.': 'O Orbit verifica o ambiente live sem expor credenciais.',
  'Checking production services...': 'A verificar serviços de produção...',
  'Reminder hours before': 'Horas antes do lembrete',
  'Booking page preview': 'Pré-visualização da página de reservas',
  'Buttons, selected slots, badges, and Orbit marks use this accent.': 'Botões, horários selecionados, badges e marcas Orbit usam esta cor.',
  'Confirm booking': 'Confirmar reserva'
});

Object.assign(i18n.Portuguese, {
  Home: 'Início',
  More: 'Mais',
  'Public booking link': 'Link público de reservas',
  'View booking page': 'Ver página de reservas',
  'Install Orbit': 'Instalar Orbit',
  'Owner access': 'Acesso de proprietário',
  'Admin access': 'Acesso de administrador',
  'Member access': 'Acesso de membro',
  'Open account menu': 'Abrir menu da conta',
  'Open account': 'Abrir conta',
  'Choose a sign-in method': 'Escolher método de início de sessão',
  'New to Orbit?': 'Novo no Orbit?',
  'Create a free account': 'Criar conta gratuita',
  'Return to Orbit': 'Voltar ao Orbit',
  'Sign in to manage your schedule': 'Inicia sessão para gerir a tua agenda',
  'Your bookings, availability, integrations, payments, and settings stay private until you authenticate.': 'As tuas reservas, disponibilidade, integrações, pagamentos e definições ficam privados até iniciares sessão.',
  'Google account': 'Conta Google',
  'Login with Google': 'Entrar com Google',
  'Connect Google Calendar': 'Ligar Google Calendar',
  'Google Calendar connected': 'Google Calendar ligado',
  'Notifications': 'Notificações',
  'Workspace': 'Workspace',
  'Workspace is ready for real users.': 'O workspace está pronto para utilizadores reais.',
  'Turn Orbit into a launch-ready workspace.': 'Transforma o Orbit num workspace pronto para lançamento.',
  'Core profile, event types, availability, calendar sync, payments, and guest rules are in place.': 'Perfil, tipos de evento, disponibilidade, sincronização de calendário, pagamentos e regras de convidados estão configurados.',
  'Finish the core setup items that make bookings reliable, polished, and safe for guests.': 'Conclui os passos essenciais para tornar as reservas fiáveis, polidas e seguras para convidados.',
  'core checks': 'verificações principais',
  'integrations': 'integrações',
  'total bookings': 'reservas totais',
  'Public profile': 'Perfil público',
  'Set your booking link and display name.': 'Define o link de reservas e o nome público.',
  'active booking options': 'opções de reserva ativas',
  'days open for booking': 'dias abertos para reservas',
  'Add weekly hours before guests book.': 'Adiciona horários semanais antes de receber reservas.',
  'Calendar sync': 'Sincronização de calendário',
  'Google Calendar protects your time.': 'O Google Calendar protege o teu tempo.',
  'Connect Google Calendar to avoid conflicts.': 'Liga o Google Calendar para evitar conflitos.',
  'Paid bookings can collect payment.': 'Reservas pagas podem receber pagamentos.',
  'Connect Stripe for paid event types.': 'Liga o Stripe para tipos de evento pagos.',
  'No paid event type yet.': 'Ainda não há tipo de evento pago.',
  'Guest rules': 'Regras para convidados',
  'Team access': 'Acesso da equipa',
  'Invite teammates when you need shared scheduling.': 'Convida colegas quando precisares de agendamento partilhado.',
  'Availability': 'Disponibilidade',
  'Weekly': 'Semanal',
  'Available': 'Disponível',
  'Unavailable': 'Indisponível',
  'Your booking page': 'A tua página de reservas',
  'Share this link to let people book time with you.': 'Partilha este link para que as pessoas possam marcar contigo.',
  'Open booking page': 'Abrir página de reservas',
  'Customize page': 'Personalizar página',
  'Booking form': 'Formulário de reserva',
  'Notifications & reminders': 'Notificações e lembretes',
  'Event types': 'Tipos de evento',
  'Upcoming meetings': 'Próximas reuniões',
  'View all': 'Ver tudo',
  'Manage': 'Gerir',
  'Connected': 'Ligado',
  'Not connected': 'Não ligado',
  'Connect your meeting and payment tools to get started.': 'Liga as tuas ferramentas de reunião e pagamento para começar.',
  'Set duration, price, location & availability': 'Define duração, preço, local e disponibilidade',
  'Copy link': 'Copiar link',
  'Edit': 'Editar',
  'More': 'Mais',
  'Search bookings...': 'Procurar reservas...',
  Upcoming: 'Próximas',
  Past: 'Passadas',
  Canceled: 'Canceladas',
  'No upcoming bookings.': 'Sem reservas futuras.',
  'No past bookings.': 'Sem reservas passadas.',
  'No canceled bookings.': 'Sem reservas canceladas.',
  'match your search': 'correspondem à pesquisa',
  'Payment pending': 'Pagamento pendente',
  'Payment setup failed': 'Configuração de pagamento falhou',
  'Mock paid': 'Pagamento simulado',
  Paid: 'Pago',
  'Email failed': 'Email falhou',
  'Email sent': 'Email enviado',
  'Email skipped': 'Email ignorado',
  'Calendar synced': 'Calendário sincronizado',
  'Calendar sync failed': 'Sincronização falhou',
  'Assigned to': 'Atribuído a',
  'Open Google Calendar event': 'Abrir evento no Google Calendar',
  Reschedule: 'Reagendar',
  Cancel: 'Cancelar',
  Completed: 'Concluída',
  'Reschedule booking': 'Reagendar reserva',
  'New date': 'Nova data',
  'Available times': 'Horas disponíveis',
  'No available slots for this day.': 'Não há horários disponíveis neste dia.',
  'Save new time': 'Guardar nova hora',
  'Choose a time first': 'Escolhe uma hora primeiro',
  'Booking rescheduled': 'Reserva reagendada',
  'Booking canceled': 'Reserva cancelada',
  'Booking not found': 'Reserva não encontrada',
  'Total contacts': 'Contactos totais',
  'Known invitees': 'Convidados conhecidos',
  'Repeat contacts': 'Contactos recorrentes',
  'Booked more than once': 'Reservaram mais de uma vez',
  'Contact revenue': 'Receita de contactos',
  'Across active bookings': 'Em reservas ativas',
  'Customer directory': 'Diretório de clientes',
  shown: 'mostrados',
  'No contacts match this search.': 'Nenhum contacto corresponde à pesquisa.',
  'No upcoming': 'Sem próximas',
  Bookings: 'Reservas',
  'Internal notes': 'Notas internas',
  'Preferences, context, follow-up notes...': 'Preferências, contexto, notas de seguimento...',
  'Save contact': 'Guardar contacto',
  'Members can view contact history. Owners and admins can edit notes.': 'Membros podem ver histórico. Proprietários e administradores podem editar notas.',
  'Booking history': 'Histórico de reservas',
  meetings: 'reuniões',
  'No booking history yet.': 'Ainda sem histórico de reservas.',
  'Contacts appear here after guests book meetings.': 'Os contactos aparecem aqui depois de convidados marcarem reuniões.',
  Phone: 'Telefone',
  Name: 'Nome',
  Revenue: 'Receita',
  'Weekly hours': 'Horário semanal',
  'days active': 'dias ativos',
  'Time zone': 'Fuso horário',
  'Availability and bookings are shown in this time zone.': 'A disponibilidade e reservas são mostradas neste fuso horário.',
  'Scheduling rules': 'Regras de agendamento',
  'Buffer before': 'Margem antes',
  'Free time before a meeting': 'Tempo livre antes de uma reunião',
  'Buffer after': 'Margem depois',
  'Free time after a meeting': 'Tempo livre depois de uma reunião',
  'Minimum notice': 'Aviso mínimo',
  'Earliest someone can book': 'Antecedência mínima para reservar',
  'Date override': 'Exceção de data',
  saved: 'guardadas',
  'Override availability for one specific day. More date override rows can be added later.': 'Altera a disponibilidade para um dia específico. Mais exceções poderão ser adicionadas depois.',
  Date: 'Data',
  Start: 'Início',
  End: 'Fim',
  'Available on this date': 'Disponível nesta data',
  'Turn off to block this date completely.': 'Desativa para bloquear totalmente esta data.',
  'Connect calendars, conferencing, payments, and automation providers without guessing what is missing.': 'Liga calendários, videoconferência, pagamentos e automações sem adivinhar o que falta.',
  'Connection command center': 'Centro de comando de ligações',
  'Keep every booking system in sync.': 'Mantém todos os sistemas de reservas sincronizados.',
  'Orbit separates connected apps, configured credentials, and setup work so launch testing is much faster.': 'O Orbit separa apps ligadas, credenciais configuradas e tarefas de setup para acelerar testes de lançamento.',
  configured: 'configuradas',
  'needs setup': 'precisam de setup',
  tested: 'testadas',
  'Setup required': 'Setup necessário',
  'Ready to connect': 'Pronto para ligar',
  'Managed by Calendar': 'Gerido pelo Calendar',
  'Connect Google Calendar': 'Ligar Google Calendar',
  'Credentials not configured': 'Credenciais não configuradas',
  'Uses Google Calendar connection': 'Usa a ligação do Google Calendar',
  'No account connected yet': 'Ainda sem conta ligada',
  'Best for:': 'Ideal para:',
  Test: 'Testar',
  'Manage calendar': 'Gerir calendário',
  Disconnect: 'Desligar',
  Reconnect: 'Voltar a ligar',
  Connect: 'Ligar',
  'Browser extensions': 'Extensões do browser',
  'Share booking links from your browser, inbox, CRM, LinkedIn, and support tools.': 'Partilha links de reserva a partir do browser, email, CRM, LinkedIn e ferramentas de suporte.',
  'Copy booking link': 'Copiar link de reservas',
  'Orbit anywhere': 'Orbit em todo o lado',
  'Bring scheduling into the tabs where work happens.': 'Leva o agendamento para os separadores onde o trabalho acontece.',
  'Use extension-ready links, quick event shortcuts, and browser actions to book meetings without context switching.': 'Usa links prontos para extensões, atalhos de eventos e ações do browser para marcar sem mudar de contexto.',
  'Copy public link': 'Copiar link público',
  Create: 'Criar',
  'Search event types...': 'Procurar tipos de evento...',
  'Copy event link': 'Copiar link do evento',
  'Copy quick action': 'Copiar ação rápida',
  'Extension workflows': 'Fluxos das extensões',
  'Calendly-style browser extension behavior, adapted for Orbit.': 'Comportamento de extensão estilo Calendly, adaptado ao Orbit.',
  'Launch-ready UX': 'UX pronta para lançamento',
  'Gmail and Outlook': 'Gmail e Outlook',
  'Paste a booking link inside an email reply with one click.': 'Cola um link de reserva numa resposta de email com um clique.',
  'LinkedIn and CRM pages': 'LinkedIn e páginas de CRM',
  'Copy a specific event type link while viewing a prospect or customer.': 'Copia um link de tipo de evento enquanto vês um potencial cliente ou cliente.',
  'Support inboxes': 'Caixas de suporte',
  'Send guests to support triage, onboarding, or paid sessions.': 'Envia convidados para triagem de suporte, onboarding ou sessões pagas.',
  'Team scheduling': 'Agendamento de equipa',
  'Use round robin or collective event shortcuts when the workspace has multiple hosts.': 'Usa atalhos round-robin ou coletivos quando o workspace tem vários anfitriões.',
  'Manage hosts, invitations, round-robin routing, and booking distribution.': 'Gere anfitriões, convites, round-robin e distribuição de reservas.',
  'Active hosts': 'Anfitriões ativos',
  'Available for routing': 'Disponíveis para routing',
  'Round-robin events': 'Eventos round-robin',
  'Shared event types': 'Tipos de evento partilhados',
  'Assigned bookings': 'Reservas atribuídas',
  'Across the team': 'Em toda a equipa',
  'Team members': 'Membros da equipa',
  seats: 'lugares',
  Invited: 'Convidado',
  Active: 'Ativo',
  Inactive: 'Inativo',
  Owner: 'Proprietário',
  'Deactivate host': 'Desativar anfitrião',
  'Activate host': 'Ativar anfitrião',
  'Remove teammate': 'Remover colega',
  'Booking distribution': 'Distribuição de reservas',
  'All time': 'Desde sempre',
  'Event routing': 'Routing de eventos',
  'Choose routing while editing an event type.': 'Escolhe o routing ao editar um tipo de evento.',
  'Manage event types': 'Gerir tipos de evento',
  Individual: 'Individual',
  'Round robin': 'Round robin',
  'Manage your public identity, booking link, regional preferences, and profile photo.': 'Gere a tua identidade pública, link de reservas, preferências regionais e foto de perfil.',
  'Upload picture': 'Carregar foto',
  'JPG, GIF or PNG. Max size of 5MB.': 'JPG, GIF ou PNG. Tamanho máximo de 5MB.',
  'Public preview': 'Pré-visualização pública',
  'Add a public title': 'Adiciona um título público',
  'Welcome to my scheduling page. Please follow the instructions to add an event to my calendar.': 'Bem-vindo à minha página de reservas. Segue as instruções para adicionar um evento ao meu calendário.',
  'Account details': 'Detalhes da conta',
  Title: 'Título',
  'Welcome message': 'Mensagem de boas-vindas',
  'Welcome guests before they book.': 'Dá as boas-vindas antes da reserva.',
  Country: 'País',
  'Time format': 'Formato de hora',
  'Booking link': 'Link de reservas',
  'Current time': 'Hora atual',
  'Delete account': 'Eliminar conta',
  'Public page': 'Página pública',
  'Guests use this link to book your available event types.': 'Os convidados usam este link para marcar os teus tipos de evento disponíveis.',
  'Connected identity': 'Identidade ligada',
  'Workspace preferences': 'Preferências do workspace',
  'Control workspace preferences, guest policies, reminders, branding, and payment behavior.': 'Controla preferências do workspace, políticas de convidados, lembretes, marca e pagamentos.',
  'Default meeting method': 'Método de reunião padrão',
  'General': 'Geral',
  'Guests': 'Convidados',
  'Email': 'Email',
  'Design': 'Design',
  'Payments': 'Pagamentos',
  'Data': 'Dados',
  'Readiness': 'Preparação',
  'Account security': 'Segurança da conta',
  'Access': 'Acesso',
  'Loading connected sign-in methods...': 'A carregar métodos de acesso ligados...',
  'Add a passkey': 'Adicionar passkey',
  'Enable authenticator app': 'Ativar app autenticadora',
  'Set password': 'Definir password',
  'Your Orbit data': 'Os teus dados Orbit',
  'Export workspace data': 'Exportar dados do workspace',
  'Delete Orbit account': 'Eliminar conta Orbit',
  'Refresh checks': 'Atualizar verificações',
  'Send test email': 'Enviar email de teste',
  'Save settings': 'Guardar definições',
  'Save profile': 'Guardar perfil',
  'Save changes': 'Guardar alterações',
  'Discovery Call': 'Chamada de descoberta',
  'Strategy Session': 'Sessão estratégica',
  'Implementation Call': 'Chamada de implementação',
  'Intro Call': 'Chamada introdutória',
  'Quick Consultation': 'Consulta rápida',
  'Coaching Session': 'Sessão de coaching',
  'Interview': 'Entrevista',
  'Paid Consultation': 'Consulta paga',
  'Group Class': 'Aula de grupo',
  'Webinar': 'Webinar',
  'Product Discovery Call': 'Chamada de descoberta de produto',
  'Sales Routing Call': 'Chamada de vendas com routing',
  'Support Triage Call': 'Chamada de triagem de suporte',
  'Client Onboarding Session': 'Sessão de onboarding de cliente',
  'A quick intro to understand your needs and see if we are a good fit.': 'Uma conversa rápida para perceber as tuas necessidades e ver se somos uma boa opção.',
  'A focused session to align on your goals and create a winning plan.': 'Uma sessão focada para alinhar objetivos e criar um plano vencedor.',
  'Hands-on working session to get your project shipped.': 'Sessão prática de trabalho para levar o teu projeto até à entrega.',
  'A simple one-on-one meeting for introductions, client calls, or coffee chats.': 'Uma reunião individual simples para apresentações, chamadas com clientes ou conversas rápidas.',
  'Short focused session for advice, triage, or expert guidance.': 'Sessão curta e focada para aconselhamento, triagem ou orientação especializada.',
  'Recurring or one-off coaching session with preparation questions.': 'Sessão de coaching recorrente ou pontual com perguntas de preparação.',
  'Structured interview slot for recruiting, research, or admissions.': 'Horário estruturado de entrevista para recrutamento, pesquisa ou admissões.',
  'Paid session for expert advice, audits, or working calls.': 'Sessão paga para consultoria, auditorias ou chamadas de trabalho.',
  'Let several guests reserve seats for the same session.': 'Permite que vários convidados reservem lugares na mesma sessão.',
  'A larger virtual event with limited seats and one shared meeting link.': 'Um evento virtual maior com lugares limitados e um link de reunião partilhado.',
  'Bring several teammates into one discovery conversation with a prospect or client.': 'Junta vários colegas numa conversa de descoberta com um potencial cliente ou cliente.',
  'Rotate one-on-one meetings across available teammates.': 'Distribui reuniões individuais pelos colegas disponíveis.',
  'Assign customers to the next available support teammate.': 'Atribui clientes ao próximo colega de suporte disponível.',
  'Rotate onboarding sessions across the client services team.': 'Distribui sessões de onboarding pela equipa de serviços ao cliente.',
  'What should we cover?': 'O que devemos abordar?',
  'What would you like to focus on?': 'Em que gostarias de nos focarmos?',
  'Anything else we should know?': 'Há mais alguma coisa que devamos saber?',
  'What are we implementing?': 'O que vamos implementar?',
  'What would you like to discuss?': 'O que gostarias de discutir?',
  'What outcome do you want from this session?': 'Que resultado queres obter desta sessão?',
  'What should we prepare before the session?': 'O que devemos preparar antes da sessão?',
  'Role or topic': 'Função ou tema',
  'Anything the interviewer should know?': 'Há algo que o entrevistador deva saber?',
  'What do you need help with?': 'Em que precisas de ajuda?',
  'What do you want students to bring?': 'O que queres que os participantes tragam?',
  'What topic are you most interested in?': 'Que tema te interessa mais?',
  'What problem are you trying to solve?': 'Que problema estás a tentar resolver?',
  'Company size': 'Dimensão da empresa',
  'What are you evaluating?': 'O que estás a avaliar?',
  'What issue should we investigate?': 'Que questão devemos investigar?',
  'What product or service are you onboarding to?': 'Para que produto ou serviço estás a fazer onboarding?',
  'Meeting': 'Reunião',
  'One-on-one': 'Individual',
  'Group': 'Grupo',
  'Collective': 'Coletivo',
  'Individual host': 'Anfitrião individual',
  'Group event': 'Evento de grupo',
  'Collective availability': 'Disponibilidade coletiva',
  'Eligible hosts': 'Anfitriões elegíveis',
  'Public slug': 'Slug público',
  'Seats': 'Lugares',
  'Host routing': 'Routing de anfitriões',
  'Invitee questions': 'Perguntas para convidados',
  'Active booking page': 'Página de reservas ativa',
  'Guests can book this event type when active.': 'Os convidados podem marcar este tipo de evento quando estiver ativo.',
  'Start from a template': 'Começar com um template',
  'Choose a proven format or write your own from scratch.': 'Escolhe um formato testado ou escreve um novo de raiz.',
  'New event type': 'Novo tipo de evento',
  'Edit event type': 'Editar tipo de evento',
  'One question per line': 'Uma pergunta por linha',
  'host': 'anfitrião',
  'seats': 'lugares',
  'Custom event type': 'Tipo de evento personalizado',
  'Candidate Screen': 'Triagem de candidato',
  'Office Hours': 'Horário de atendimento',
  'Campus or Product Tour': 'Tour de campus ou produto',
  'Panel Interview': 'Entrevista em painel',
  'A structured first conversation with a candidate.': 'Uma primeira conversa estruturada com um candidato.',
  'Short focused time for students, clients, or internal teammates.': 'Tempo curto e focado para estudantes, clientes ou colegas internos.',
  'A group event where multiple invitees can join the same time slot.': 'Um evento de grupo onde vários convidados podem entrar no mesmo horário.',
  'A tour-style group session for admissions, onboarding, or product walkthroughs.': 'Uma sessão de grupo em formato de tour para admissões, onboarding ou demonstrações de produto.',
  'A paid or free group class with limited seats per time slot.': 'Uma aula de grupo paga ou gratuita com lugares limitados por horário.',
  'Multiple hosts meet one invitee when everyone is available.': 'Vários anfitriões reúnem com um convidado quando todos estão disponíveis.',
  'Which role are you applying for?': 'A que função te estás a candidatar?',
  'Share anything we should review before the call.': 'Partilha algo que devamos rever antes da chamada.',
  'What topic should we focus on?': 'Em que tema nos devemos focar?',
  'What are you hoping to learn?': 'O que esperas aprender?',
  'How many people are joining you?': 'Quantas pessoas vão participar contigo?',
  'What is your experience level?': 'Qual é o teu nível de experiência?',
  'Which role is this interview for?': 'Para que função é esta entrevista?',
  'No time selected': 'Nenhuma hora selecionada',
  'with': 'com',
  'is currently set for': 'está atualmente marcada para',
  'at': 'às',
  'Calendar invite with reschedule and cancellation options': 'Convite de calendário com opções de reagendamento e cancelamento',
  'Automatic reminders and video meeting link': 'Lembretes automáticos e link de videoconferência',
  'Secure mock payment for paid appointments': 'Pagamento simulado seguro para marcações pagas',
  "We'll send a calendar invite with reschedule and cancellation options.": 'Vamos enviar um convite de calendário com opções de reagendamento e cancelamento.',
  'Booking confirmed': 'Reserva confirmada',
  'A calendar invite is on its way to': 'Um convite de calendário está a caminho de',
  'with the meeting link and options to reschedule or cancel.': 'com o link da reunião e opções para reagendar ou cancelar.'
});

function slugifyClient(value = 'event') {
  return String(value || 'event').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'event';
}

function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return [197, 245, 60];
  return [0, 2, 4].map(i => parseInt(clean.slice(i, i + 2), 16));
}

function shadeHex(hex, amount = 0) {
  const [r, g, b] = hexToRgb(hex).map(v => Math.max(0, Math.min(255, v + amount)));
  return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

function applyBranding() {
  const prefs = state?.settings?.preferences || {};
  const branding = state?.settings?.branding || {};
  const accent = /^#[0-9a-f]{6}$/i.test(branding.accentColor || '') ? branding.accentColor : '#c5f53c';
  const [r, g, b] = hexToRgb(accent);
  const theme = prefs.theme === 'Light minimal'
    ? 'light'
    : prefs.theme === 'System' && window.matchMedia?.('(prefers-color-scheme: light)').matches
      ? 'light'
      : 'dark';

  const [langCode, direction] = languageMeta[state?.settings?.preferences?.language || 'English'] || ['en', 'ltr'];
  document.body.dataset.theme = theme;
  document.documentElement.lang = langCode;
  document.documentElement.dir = direction;
  document.documentElement.style.setProperty('--lime', accent);
  document.documentElement.style.setProperty('--lime-soft', `rgba(${r},${g},${b},0.14)`);
  document.documentElement.style.setProperty('--border-lime', `rgba(${r},${g},${b},0.5)`);
  document.documentElement.style.setProperty('--lime-dim', shadeHex(accent, -28));
}

function toast(message, duration = 2600, tone = 'info') {
  const t = $('#toast');
  t.textContent = message;
  t.dataset.tone = tone;
  t.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  t.hidden = false;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.hidden = true; }, duration);
}

async function withBusy(button, label, task) {
  if (!button) return task();
  const original = button.textContent;
  button.disabled = true;
  button.textContent = label;
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

function go(next) {
  if (!allowedPages().includes(next)) {
    toast('Your workspace role does not allow that page');
    next = 'home';
  }
  createMenuOpen = false;
  page = next;
  if (location.hash === `#${next}`) render();
  else location.hash = next;
}

function workspaceRole() {
  return state?.access?.role || 'Owner';
}

function canManageWorkspace() {
  return state?.access?.isOwner || state?.access?.role === 'Admin';
}

function allowedPages() {
  if (showFutureFeatures) {
    if (workspaceRole() === 'Member') return ['home', 'scheduling', 'bookings', 'calls', 'contacts', 'team', 'guest', 'orbit-core'];
    if (workspaceRole() === 'Admin') return ['home', 'scheduling', 'coordinations', 'events', 'bookings', 'calls', 'contacts', 'availability', 'team', 'ai', 'integrations', 'extensions', 'guest', 'settings', 'orbit-core'];
    return ['home', 'scheduling', 'coordinations', 'events', 'bookings', 'calls', 'contacts', 'availability', 'team', 'ai', 'integrations', 'extensions', 'guest', 'profile', 'settings', 'orbit-core'];
  }
  if (workspaceRole() === 'Member') return ['home', 'scheduling', 'bookings', 'guest', 'orbit-core'];
  if (workspaceRole() === 'Admin') return ['home', 'scheduling', 'coordinations', 'events', 'bookings', 'availability', 'integrations', 'guest', 'settings', 'orbit-core'];
  return ['home', 'scheduling', 'coordinations', 'events', 'bookings', 'availability', 'integrations', 'guest', 'profile', 'settings', 'orbit-core'];
}

function logo() {
  return `
    <div class="d-logo">
      <svg viewBox="0 0 32 32" fill="none" width="30" height="30">
        <circle cx="16" cy="16" r="11" stroke="var(--lime)" stroke-width="2.4" opacity="0.55"></circle>
        <circle cx="16" cy="16" r="4.5" fill="var(--lime)"></circle>
        <circle cx="27" cy="11" r="2.6" fill="var(--lime)"></circle>
      </svg>
      <span>Orbit</span>
    </div>`;
}

function signIn() {
  applyBranding();
  app.innerHTML = `
    <main class="auth-gate">
      <div class="auth-gate-panel">
        ${logo()}
        <p class="eyebrow">Orbit workspace</p>
        <h1>Sign in to manage your schedule</h1>
        <p>Your bookings, availability, integrations, payments, and settings stay private until you authenticate.</p>
        <a class="lime-btn auth-gate-button" href="/login">Choose a sign-in method</a>
        <p class="auth-gate-switch">New to Orbit? <a href="/signup">Create a free account</a></p>
        <a href="/" class="auth-gate-link">Return to Orbit</a>
      </div>
    </main>`;
  bind();
}

function avatar(name, size = 32, picture = '') {
  if (picture) {
    return `<span class="mono avatar-img" style="width:${size}px;height:${size}px;font-size:${size * .4}px"><img src="${escapeHtml(picture)}" alt="${escapeHtml(name || 'Profile picture')}"></span>`;
  }
  return `<span class="mono" style="width:${size}px;height:${size}px;font-size:${size * .4}px">${initials(name || 'Orbit')}</span>`;
}

function userAvatar(size = 32) {
  return avatar(state.user.name, size, state.user.picture);
}

function createMenu() {
  const option = (key, title, meta, copy, icon) => `
    <button type="button" class="create-option" data-create-option="${key}">
      <span class="create-option-icon">${icon}</span>
      <span><strong>${title}</strong><small>${meta}</small><em>${copy}</em></span>
      ${I.chevR}
    </button>`;
  return `
    <div class="create-popover-backdrop" data-close-create-menu ${createMenuOpen ? '' : 'hidden'}></div>
    <section class="create-popover" aria-label="Create a meeting" ${createMenuOpen ? '' : 'hidden'}>
      <div class="create-popover-head"><strong>Create</strong><button type="button" class="icon-btn" data-close-create-menu aria-label="Close create menu">${I.x}</button></div>
      <div class="create-section-label">Event types</div>
      ${option('one-on-one', 'One-on-one', '1 host → 1 invitee', 'Coffee chats, consultations, and interviews.', I.users)}
      ${showFutureFeatures ? `${option('group', 'Group', '1 host → multiple invitees', 'Webinars, classes, and community sessions.', I.users)}
      ${option('round-robin', 'Round robin', 'Rotating hosts → 1 invitee', 'Distribute meetings across available teammates.', I.trend)}
      <details class="create-details"><summary>Admin templates ${I.chevR}</summary></details>
      <details class="create-details"><summary>More ways to meet ${I.chevR}</summary>
        ${option('custom', 'Custom event type', 'Build from scratch', 'Choose a name, duration, location, and availability.', I.plus)}
        ${option('public-page', 'Public booking page', 'All active event types', 'Preview the guest scheduling experience.', I.ext)}
      </details>` : `${option('custom', 'Custom event type', 'Build from scratch', 'Choose a name, duration, location, and availability.', I.plus)}
      <div class="create-section-label">Preview</div>
      ${option('public-page', 'Public booking page', 'All active event types', 'Preview the guest scheduling experience.', I.ext)}`}
    </section>`;
}

function setCreateMenuVisibility(open) {
  createMenuOpen = open;
  document.querySelectorAll('[data-create-menu]').forEach(button => button.setAttribute('aria-expanded', String(open)));
  document.querySelectorAll('.create-popover, .create-popover-backdrop').forEach(element => { element.hidden = !open; });
}

function openCreateOption(key) {
  const filteredFormat = ['one-on-one', 'group', 'round-robin', 'collective'].includes(key) ? key : '';
  if (filteredFormat) {
    openEventModal(null, {
      name: '', slug: '', duration: 30, price: 0, active: true,
      location: state.settings?.preferences?.defaultMeetingMethod || 'Orbit Video',
      color: '#c5f53c', description: '', questions: [], eventFormat: filteredFormat,
      capacity: filteredFormat === 'group' ? 10 : 1
    }, { formatFilter: filteredFormat, fromCreate: true });
    return;
  }
  createMenuOpen = false;
  if (key === 'custom') {
    openEventModal(null);
    return;
  }
  const active = state.eventTypes.filter(event => event.active !== false);
  const bySlug = slug => active.find(event => event.slug === slug);
  const byFormat = format => active.find(event => (event.eventFormat || 'one-on-one') === format);
  const event = key === 'candidate-screen' ? bySlug('candidate-screen')
    : key === 'office-hours' ? bySlug('office-hours')
      : key === 'public-page' ? active[0]
        : byFormat(key);
  if (!event) {
    page = 'events';
    location.hash = 'events';
    const format = ['group', 'round-robin', 'collective'].includes(key) ? key : 'one-on-one';
    openEventModal(null, {
      name: '', slug: '', duration: 30, price: 0, active: true,
      location: state.settings?.preferences?.defaultMeetingMethod || 'Orbit Video',
      color: '#c5f53c', description: '', questions: [], eventFormat: format,
      capacity: format === 'group' ? 10 : 1
    });
    return;
  }
  sessionStorage.setItem('orbit_create_event_id', event.id);
  page = 'guest';
  location.hash = 'guest';
  render();
}

function sidebar() {
  const platformNav = [
    ['home', 'Home', I.home],
    ['coordinations', 'Coordinations', I.orbit],
    ['scheduling', 'Scheduling', I.cal],
  ];
  const productNav = [
    ['events', 'Event Types', I.events],
    ['bookings', 'Bookings', I.book],
    ['calls', 'Calls', I.video],
    ['contacts', 'Contacts', I.users],
    ['availability', 'Availability', I.avail],
    ['team', 'Team', I.users],
    ['ai', 'AI Assistant', I.spark],
    ['integrations', 'Integrations', I.integ],
    ['extensions', 'Extensions', I.ext],
    ['profile', 'Profile', I.edit]
  ];
  const betaNav = showFutureFeatures ? productNav : [['integrations', 'Integrations', I.integ]];
  const nav = [...platformNav, ...betaNav, ['settings', 'Settings', I.settings]]
    .filter(item => allowedPages().includes(item[0]));
  const workspaces = state.workspaces || [];
  return `
    <nav class="sidebar${sidebarCollapsed ? ' collapsed' : ''}">
      <div class="sidebar-brand">
        ${logo()}
        <button type="button" class="sidebar-toggle" data-sidebar-toggle aria-label="${sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}" title="${sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}">
          <span>${I.chevR}${I.chevR}</span>
        </button>
      </div>
      ${allowedPages().includes('guest') ? (showFutureFeatures
        ? `<button type="button" class="create-trigger${createMenuOpen || page === 'guest' ? ' active' : ''}" data-create-menu aria-label="${escapeHtml(t('Create'))}" title="${escapeHtml(t('Create'))}" aria-haspopup="dialog" aria-expanded="${createMenuOpen}">${I.plus}<span>${t('Create')}</span></button>${window.innerWidth > 900 ? createMenu() : ''}`
        : `<button type="button" class="create-trigger coordinate-trigger${page === 'home' ? ' active' : ''}" data-nav="home" aria-label="Coordinate">${I.spark}<span>Coordinate</span></button>`) : ''}
      ${workspaces.length > 1 ? `
        <label class="workspace-picker">
          <span>${t('Workspace')}</span>
          <select data-workspace-switch>
            ${workspaces.map(workspace => `<option value="${workspace.id}" ${workspace.current ? 'selected' : ''}>${escapeHtml(workspace.name)} · ${workspace.role}</option>`).join('')}
          </select>
        </label>` : ''}
      <div class="nav-list">
        ${nav.map(n => `<button data-nav="${n[0]}" class="nav-item${page === n[0] ? ' active' : ''}" title="${escapeHtml(t(n[1]))}" ${page === n[0] ? 'aria-current="page"' : ''}><span class="nav-ico">${n[2]}</span><span class="nav-label">${t(n[1])}</span></button>`).join('')}
      </div>
      <div class="side-link">
        <div class="side-link-label">Public booking link</div>
        <div class="side-link-url"><span>${location.origin}/${state.user.slug}</span></div>
        <button class="ghost-btn side-link-btn" data-nav="guest">View booking page</button>
      </div>
      <button class="ghost-btn install-app-btn" data-install-app hidden>${I.plus}<span>Install Orbit</span></button>
      <button class="side-foot" data-account-menu type="button" aria-label="Open account menu">
        ${userAvatar(36)}
        <div class="side-foot-txt">
          <div class="side-name">${state.user.name}</div>
          <div class="side-sub">${workspaceRole()} access</div>
        </div>
        <span class="side-foot-chev">${I.chevR}</span>
      </button>
    </nav>`;
}

function mobileHeader() {
  return `
    <header class="mobile-app-header">
      ${logo()}
      <div class="mobile-header-actions">
        ${allowedPages().includes('guest') ? (showFutureFeatures
          ? `<button class="mobile-create-button" data-create-menu aria-haspopup="dialog" aria-expanded="${createMenuOpen}">${I.plus}<span>${t('Create')}</span></button>${window.innerWidth <= 900 ? createMenu() : ''}`
          : `<button class="mobile-create-button" data-nav="home">${I.spark}<span>Coordinate</span></button>`) : ''}
        <button class="icon-btn" data-install-app hidden title="Install Orbit">${I.plus}</button>
        <button class="mobile-avatar" data-account-menu aria-label="Open account">${userAvatar(36)}</button>
      </div>
    </header>`;
}

function mobileNav() {
  const items = (showFutureFeatures ? [
    ['home', 'Home', I.home],
    ['scheduling', 'Scheduling', I.cal],
    ['bookings', 'Bookings', I.book],
    ['availability', 'Hours', I.avail]
  ] : [
    ['home', 'Home', I.home],
    ['scheduling', 'Scheduling', I.cal],
    ['integrations', 'Integrations', I.integ],
    ['settings', 'Settings', I.settings]
  ]).filter(item => allowedPages().includes(item[0]));
  return `
    <nav class="mobile-bottom-nav" aria-label="Primary navigation">
      ${items.map(item => `
        <button data-nav="${item[0]}" class="mobile-nav-item${page === item[0] ? ' active' : ''}">
          <span>${item[2]}</span><small>${t(item[1])}</small>
        </button>`).join('')}
      ${showFutureFeatures ? `<button data-mobile-more class="mobile-nav-item${['calls', 'team', 'contacts', 'ai', 'integrations', 'extensions', 'guest', 'profile', 'settings'].includes(page) ? ' active' : ''}">
        <span>${I.dots}</span><small>More</small>
      </button>` : ''}
    </nav>`;
}

function mobileMoreModal() {
  const items = [
    ['calls', 'Calls', I.video],
    ['team', 'Team', I.users],
    ['contacts', 'Contacts', I.users],
    ['ai', 'AI Assistant', I.spark],
    ['integrations', 'Integrations', I.integ],
    ['extensions', 'Extensions', I.ext],
    ['profile', 'Profile', I.edit],
    ['settings', 'Settings', I.settings]
  ].filter(item => allowedPages().includes(item[0]));
  modal = `
    <div class="modal-backdrop mobile-more-backdrop" data-close-modal>
      <section class="modal mobile-more-sheet" role="dialog" aria-modal="true" aria-label="More navigation" data-stop-propagation>
        <div class="mobile-sheet-handle"></div>
        <div class="modal-head"><h2>More</h2><button class="icon-btn" data-close-modal aria-label="Close">${I.x}</button></div>
        <div class="mobile-more-grid">
          ${items.map(item => `<button data-nav="${item[0]}" class="mobile-more-item"><span>${item[2]}</span><strong>${t(item[1])}</strong></button>`).join('')}
          <button data-install-app class="mobile-more-item" hidden><span>${I.plus}</span><strong>Install Orbit</strong></button>
        </div>
      </section>
    </div>`;
}

function accountMenuModal() {
  modal = `
    <div class="modal-backdrop account-menu-backdrop" data-close-modal>
      <section class="modal account-menu" role="dialog" aria-modal="true" aria-label="Account menu" data-stop-propagation>
        <div class="account-menu-head">
          ${userAvatar(46)}
          <div>
            <h2>${escapeHtml(state.user.name)}</h2>
            <p>${escapeHtml(state.user.email || `${workspaceRole()} access`)}</p>
          </div>
        </div>
        <div class="account-menu-actions">
          ${allowedPages().includes('profile') ? `<button class="account-menu-row" data-nav="profile">${I.edit}<span><strong>${t('Profile')}</strong><small>${t('Public page identity and booking link')}</small></span></button>` : ''}
          ${allowedPages().includes('settings') ? `<button class="account-menu-row" data-nav="settings">${I.settings}<span><strong>${t('Settings')}</strong><small>${t('Preferences, branding, security and data')}</small></span></button>` : ''}
          <button class="account-menu-row danger" data-logout>${I.x}<span><strong>${t('Log out')}</strong><small>${t('Sign out on this device')}</small></span></button>
        </div>
      </section>
    </div>`;
}

function shell(content) {
  applyBranding();
  app.innerHTML = isPublicBookingPage
    ? `${content}${modal}`
    : `<div class="app">${sidebar()}${mobileHeader()}<main class="main">${content}</main>${mobileNav()}</div>${modal}`;
  localizeDom(app);
  bind();
  updateInstallButtons();
}

function pageHead(title, sub, children = '') {
  return `
    <header class="page-top">
      <div>
        <h1 class="page-title">${t(title)}</h1>
        ${sub ? `<p class="page-sub">${t(sub)}</p>` : ''}
      </div>
      <div class="page-top-right">
        ${children}
        <div class="top-actions">
          <button class="icon-btn" title="Notifications">${I.bell}<span class="bell-dot"></span></button>
          ${canManageWorkspace() ? (state.user.googleLoggedIn
            ? `<button class="auth-card connected" data-action="google-login"><span class="dot"></span> Google account</button>`
            : `<button class="auth-card" data-action="google-login">Login with Google</button>`) : ''}
          ${canManageWorkspace() ? `<button class="auth-card${state.user.googleCalendarConnected ? ' connected' : ''}" data-action="connect-calendar">
            <span class="dot"></span> ${state.user.googleCalendarConnected ? 'Google Calendar connected' : 'Connect Google Calendar'}
          </button>` : `<span class="muted-tag">${workspaceRole()}</span>`}
          ${userAvatar(40)}
        </div>
      </div>
    </header>`;
}

function statCard(label, value, unit, icon) {
  return `<div class="stat card"><div class="stat-top"><span class="stat-label">${t(label)}</span><span class="stat-ico">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-unit">${t(unit)}</div></div>`;
}

function eventIcon(color) {
  return `<span class="ev-ico" style="background:${color}22;color:${color}">${I.clock}</span>`;
}

function launchReadiness() {
  const enabledDays = (state.availability?.weekly || []).filter(day => day.enabled && day.ranges?.length).length;
  const connectedIntegrations = (state.integrations || []).filter(i => i.connected).length;
  const settings = state.settings || {};
  const checks = [
    {
      id: 'profile',
      label: 'Public profile',
      detail: state.user.slug ? `${location.origin}/${state.user.slug}` : 'Set your booking link and display name.',
      done: Boolean(state.user.name && state.user.slug),
      nav: 'profile'
    },
    {
      id: 'events',
      label: 'Event types',
      detail: `${state.eventTypes.filter(e => e.active).length} active booking options`,
      done: state.eventTypes.some(e => e.active),
      nav: 'events'
    },
    {
      id: 'availability',
      label: 'Availability',
      detail: enabledDays ? `${enabledDays} days open for booking` : 'Add weekly hours before guests book.',
      done: enabledDays > 0,
      nav: 'availability'
    },
    {
      id: 'calendar',
      label: 'Calendar sync',
      detail: state.user.googleCalendarConnected ? 'Google Calendar protects your time.' : 'Connect Google Calendar to avoid conflicts.',
      done: Boolean(state.user.googleCalendarConnected),
      nav: 'integrations'
    },
    {
      id: 'policies',
      label: 'Guest rules',
      detail: `${settings.preferences?.bookingWindowDays || 28}-day window, ${settings.preferences?.bufferBefore || 0} min buffer`,
      done: Boolean(settings.preferences?.bookingWindowDays),
      nav: 'settings'
    }
  ];
  const required = checks.filter(item => !item.optional);
  const done = required.filter(item => item.done).length;
  const percent = Math.round((done / required.length) * 100);
  const focus = checks.filter(item => !item.done).slice(0, 4);
  const connectedLabel = connectedIntegrations === 1 ? '1 app connected' : `${connectedIntegrations} apps connected`;
  return `
    <section class="launch-readiness card">
      <div class="launch-readiness-main">
        <div class="readiness-ring" style="--ready:${percent}">
          <span>${percent}%</span>
        </div>
        <div class="launch-copy">
          <span class="eyebrow compact">Launch readiness</span>
          <h2>${percent >= 100 ? 'Workspace is ready for real users.' : 'Turn Orbit into a launch-ready workspace.'}</h2>
          <p>${percent >= 100 ? 'Your profile, event types, availability, calendar sync, and guest rules are in place.' : 'Finish the core setup items that make bookings reliable, polished, and safe for guests.'}</p>
        </div>
      </div>
      <div class="launch-metrics">
        <div><strong>${done}/${required.length}</strong><span>core checks</span></div>
        <div><strong>${connectedLabel}</strong><span>integrations</span></div>
        <div><strong>${state.bookings.length}</strong><span>total bookings</span></div>
      </div>
      <div class="launch-checklist">
        ${(focus.length ? focus : checks.slice(0, 4)).map(item => `
          <button class="launch-check ${item.done ? 'done' : ''}" data-nav="${item.nav}">
            <span class="launch-check-icon">${item.done ? I.check : I.chevR}</span>
            <span><strong>${item.label}</strong><small>${item.detail}</small></span>
          </button>
        `).join('')}
      </div>
    </section>`;
}

function home() {
  const prompts = [
    'I want to organise dinner with friends next week',
    'I need two hours of focus time tomorrow',
    'I want to plan a family holiday in August',
    'I need to book a pediatric appointment',
    'Coordinate my pilot roster week'
  ];
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem('orbit_recent_coordinations') || '[]').slice(0, 3); } catch {}
  shell(`
    <div class="page magic-home">
      <div class="magic-layout">
        <aside class="today-context card" id="orbitTodayContext" aria-live="polite">
          <p class="eyebrow">Today</p>
          <div class="today-context-loading"><span class="spinner"></span><small>Reading your day…</small></div>
        </aside>
        <div class="magic-main">
          <section class="magic-intro"><p class="eyebrow">Life, coordinated.</p><h1>What would you like to coordinate today?</h1><p>Describe what you want to happen. Orbit will coordinate a clear way forward.</p></section>
          <section class="magic-composer card"><form id="orbitHomeForm"><label class="sr-only" for="orbitHomeIntent">What would you like to coordinate today?</label><textarea id="orbitHomeIntent" name="intent" rows="3" maxlength="2000" placeholder="For example, organise dinner with friends next week" required></textarea><button class="lime-btn" type="submit" data-orbit-home-submit>Coordinate</button></form><div class="magic-prompts" aria-label="Example coordination intents">${prompts.map(prompt => `<button type="button" data-orbit-home-prompt="${escapeHtml(prompt)}">${escapeHtml(prompt)}</button>`).join('')}</div></section>
          <section id="orbitHomeResult" class="magic-result" aria-live="polite" hidden></section>
          <section id="orbitHomeRecent" class="magic-recent${recent.length ? '' : ' is-empty'}"><div><p class="eyebrow">Recent coordinations</p><span>Continue from a previous intent</span></div><div>${recent.map(item => `<button type="button" data-orbit-home-prompt="${escapeHtml(item.intent)}"><strong>${escapeHtml(item.intent)}</strong><span>${escapeHtml(item.plan)}</span></button>`).join('')}</div></section>
        </div>
      </div>
      <footer class="magic-capabilities"><div><small>Available now</small><strong>Scheduling</strong></div><div><small>Coming soon</small><span>Family</span><span>Travel</span><span>Health</span></div><button type="button" data-beta-feedback>Share feedback</button></footer>
    </div>`);
  loadTodayContext();
}

function durationCopy(minutes) {
  if (!minutes) return 'None found';
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours ? `${hours}h` : '', remainder ? `${remainder}m` : ''].filter(Boolean).join(' ');
}

async function loadTodayContext() {
  const panel = $('#orbitTodayContext');
  if (!panel) return;
  try {
    const context = await api('/api/orbit-core/today');
    if (!document.contains(panel)) return;
    const calendarCopy = context.calendar.connected
      ? `${I.check}<span>Google Calendar connected${context.calendar.status === 'live' ? '' : ' · using known Orbit events'}</span>`
      : `${I.clock}<span>Google Calendar not connected</span>`;
    panel.innerHTML = `<p class="eyebrow">Today</p><div class="today-calendar ${context.calendar.connected ? 'connected' : ''}">${calendarCopy}</div><dl><div><dt>Next event</dt><dd>${context.nextEvent ? `<strong>${escapeHtml(fmtTime(context.nextEvent.start))}</strong><span>${escapeHtml(context.nextEvent.title)}</span>` : '<span>No more events today</span>'}</dd></div><div><dt>Free today</dt><dd>${context.freeWindow ? `<strong>${escapeHtml(context.freeWindow.start)}–${escapeHtml(context.freeWindow.end)}</strong>` : '<span>No open block found</span>'}</dd></div><div><dt>Focus time available</dt><dd><strong>${escapeHtml(durationCopy(context.focusMinutes))}</strong></dd></div></dl><small class="today-updated">Updated from your current calendar context</small>`;
  } catch (error) {
    panel.innerHTML = `<p class="eyebrow">Today</p><p class="today-context-error">Your live context is temporarily unavailable. Orbit will still coordinate using known availability.</p>`;
  }
}

function homeCoordinationCopy(intent, context = {}) {
  const domain = intent.classification?.domain || intent.category || 'general';
  const time = intent.timeHints?.join(', ') || 'Not specified yet';
  const window = context.feasibleWindows?.[0];
  const windowLabel = window ? `${new Date(`${window.date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })} at ${fmtTime(window.start)}` : '';
  const copy = {
    social: { intent: 'Social coordination', goal: /dinner/i.test(intent.goal) ? 'Organise dinner' : 'Coordinate a social plan', title: `I'd coordinate a shared time ${time === 'Not specified yet' ? 'that works for everyone' : time}.`, reason: 'Why this works: it keeps the plan simple while leaving room to confirm people and timing.', actions: ['Check availability with participants', 'Suggest two time windows', 'Confirm the preferred option', 'Prepare a calendar invite', 'Share a venue suggestion'] },
    focus: { intent: 'Focus time', goal: 'Find focus time', title: `I'd protect an uninterrupted block ${time === 'Not specified yet' ? 'in your schedule' : time}.`, reason: 'Why this works: it prioritises a continuous window and avoids known commitments.', actions: ['Find an uninterrupted time block', 'Avoid existing commitments', 'Protect the calendar slot', 'Mark it as focus time'] },
    travel: { intent: 'Travel', goal: /holiday|vacation/i.test(intent.goal) ? 'Plan a holiday' : 'Plan travel', title: `I'd start with one balanced travel plan for ${time === 'Not specified yet' ? 'your preferred dates' : time}.`, reason: 'Why this works: it narrows the decision while keeping timing, cost, and convenience visible.', actions: ['Confirm dates and travellers', 'Compare practical travel options', 'Shortlist accommodation', 'Prepare one recommended itinerary'] },
    health: { intent: 'Health', goal: 'Book an appointment', title: `I'd find the earliest suitable appointment ${time === 'Not specified yet' ? '' : time}.`.trim(), reason: 'Why this works: it protects the required time while accounting for family availability and travel.', actions: ['Find a suitable morning slot', 'Check family availability', 'Add a travel buffer', 'Prepare an appointment reminder'] },
    family: { intent: 'Family', goal: 'Coordinate a family plan', title: `I'd align the family around one clear option ${time === 'Not specified yet' ? '' : time}.`.trim(), reason: 'Why this works: it reduces back-and-forth and keeps shared constraints visible.', actions: ['Check family availability', 'Suggest two practical options', 'Confirm responsibilities', 'Prepare shared reminders'] },
    work: { intent: 'Work coordination', goal: 'Protect the priority', title: `I'd protect the highest-value work ${time === 'Not specified yet' ? 'before adding anything else' : time}.`, reason: 'Why this works: it preserves focus, sequences dependencies, and reduces context switching.', actions: ['Identify the true priority', 'Protect a workable time block', 'Sequence dependencies', 'Prepare a concise stakeholder update'] },
    workforce: { intent: 'Aviation coordination', goal: 'Coordinate operational duty', title: 'I’d build the roster plan around duty coverage, protected rest, and operational authority.', reason: 'Why this works: it keeps fatigue, standby, commute, training, and crew constraints visible without pretending to determine legality.', actions: ['Load the authoritative roster', 'Check duty and qualification constraints', 'Review rest and fatigue exposure', 'Confirm commute and positioning', 'Request operational approval'] },
    scheduling: { intent: 'Scheduling', goal: 'Schedule time together', title: `I'd propose the clearest available time ${time === 'Not specified yet' ? '' : time}.`.trim(), reason: 'Why this works: it uses available time windows and keeps participant coordination simple.', actions: ['Check participant availability', 'Avoid existing commitments', 'Suggest two time windows', 'Prepare the meeting invite'] }
  };
  const selected = copy[domain] || { intent: 'Personal', goal: 'Coordinate a personal plan', title: 'I’d recommend one clear next step.', reason: 'Why this works: it keeps the plan manageable while the remaining details are confirmed.', actions: ['Review the known context', 'Clarify missing details', 'Suggest a practical option', 'Prepare the next action'] };
  if (windowLabel && ['focus', 'scheduling', 'health'].includes(domain)) {
    selected.title = `I'd recommend ${windowLabel}.`;
    selected.reason = `Why this works: the ${window.durationMinutes}-minute window is available and avoids the commitments Orbit currently knows about.`;
  }
  return selected;
}

function coordinationWindowCopy(window, context, domain) {
  if (!window) return null;
  const target = new Date(`${window.date}T00:00:00Z`);
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const dayDelta = Math.round((target.getTime() - todayUtc) / 86400000);
  const day = dayDelta === 0 ? 'today' : dayDelta === 1 ? 'tomorrow' : `on ${target.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })}`;
  const duration = window.durationMinutes >= 60 && window.durationMinutes % 60 === 0
    ? `${window.durationMinutes / 60}-hour`
    : `${window.durationMinutes}-minute`;
  const quality = domain === 'focus' ? 'uninterrupted ' : '';
  const calendarEvidence = context.calendar?.liveStatus === 'live'
    ? "that doesn't conflict with your calendar"
    : 'that is open in the commitments and availability Orbit currently knows about';
  return `I found a ${duration} ${quality}window ${day} between ${fmtTime(window.start)} and ${fmtTime(window.end)} ${calendarEvidence}.`;
}

function renderHomeCoordinationResult(result) {
  const intent = result.intent || {};
  const options = Array.isArray(result.options) ? result.options : [];
  const recommended = result.decision?.selectedOption || options.find(option => option.id === result.decision?.recommendedOptionId) || options[0];
  const alternatives = options.filter(option => option.id !== recommended?.id);
  const presentation = homeCoordinationCopy(intent, result.context);
  const slotDomain = intent.classification?.domain || intent.category;
  const selectedWindow = ['focus', 'scheduling', 'health', 'social', 'family', 'work'].includes(slotDomain) ? recommended?.recommendedWindow || result.context?.feasibleWindows?.[0] : null;
  const evidenceTitle = coordinationWindowCopy(selectedWindow, result.context || {}, intent.classification?.domain || intent.category);
  const fieldValue = values => values?.length ? values.join(', ') : 'Not specified yet';
  const constraintValues = (intent.constraints || []).map(item => item.value || item.kind || String(item));
  const preferenceValues = (intent.preferences || []).map(item => item.value || item.kind || String(item));
  const memoryInsights = result.memory?.insights || [];
  const coordinatedActions = result.context?.intelligence?.planSteps?.length ? result.context.intelligence.planSteps : presentation.actions;
  return `
    <div class="magic-result-top"><span class="preview-pill">Preview · no actions will be taken</span><button type="button" class="text-btn" data-orbit-home-reset>New coordination</button></div>
    <section class="magic-understood card">
      <p class="eyebrow">Orbit's understanding</p>
      <div class="understanding-grid"><div><span>Intent</span><strong>${escapeHtml(presentation.intent)}</strong></div><div><span>Goal</span><strong>${escapeHtml(presentation.goal)}</strong></div><div><span>People</span><strong>${escapeHtml(fieldValue(intent.participants))}</strong></div><div><span>Time</span><strong>${escapeHtml(fieldValue(intent.timeHints))}</strong></div><div><span>Constraints</span><strong>${escapeHtml(fieldValue(constraintValues))}</strong></div><div><span>Preferences</span><strong>${escapeHtml(fieldValue(preferenceValues))}</strong></div></div>
      ${memoryInsights.length ? `<aside class="magic-memory-insight"><p class="eyebrow">Orbit noticed</p><ul>${memoryInsights.map(insight => `<li>${escapeHtml(insight)}</li>`).join('')}</ul></aside>` : ''}
    </section>
    <section class="magic-recommendation card">
      <div class="magic-plan-label"><span>${I.check}</span><p class="eyebrow">Recommended plan</p></div>
      <h2>${escapeHtml(evidenceTitle || result.response?.answer || presentation.title)}</h2>
      <p>${escapeHtml(selectedWindow ? `I checked ${result.context.feasibleWindows.length} possible windows and ranked this one first because it fits the requested duration, timing, and known commitments.` : result.response?.why || presentation.reason)}</p>
      <small class="context-reasoning">${selectedWindow ? `${result.context.calendar?.liveStatus === 'live' ? 'Checked against live Google Calendar availability.' : 'Checked against Orbit availability and known commitments.'} Nothing will be changed without confirmation.` : 'More context may be needed before Orbit can identify an exact time.'}</small>
      ${result.context?.intelligence ? `<details class="coordination-reasoning"><summary>What I considered</summary><div><p>${escapeHtml(result.context.intelligence.consequenceSummary)}</p><ul>${result.context.intelligence.impactsConsidered.slice(0, 5).map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>${result.context.intelligence.risks.length ? `<strong>Needs attention</strong><ul>${result.context.intelligence.risks.map(risk => `<li>${escapeHtml(risk.message)}</li>`).join('')}</ul>` : ''}</div></details>` : ''}
      <div class="magic-actions">
        <h3>How Orbit would coordinate this</h3>
        <ol>${coordinatedActions.map((action, index) => `<li><span>${index + 1}</span><div><strong>${escapeHtml(action)}</strong><small>${index === coordinatedActions.length - 1 ? 'Outcome check' : 'Prepared in sequence'}</small></div></li>`).join('')}</ol>
      </div>
      ${result.execution?.available ? `<div class="coordination-execution"><div><p class="eyebrow">Ready when you are</p><strong>${escapeHtml(result.execution.action)}</strong><small>Orbit will show the exact action before anything happens.</small></div><button type="button" class="lime-btn" data-review-execution>Review and confirm</button></div><div data-execution-host></div>` : ''}
    </section>
    ${alternatives.length ? `<section class="magic-alternatives"><div><p class="eyebrow">Other possible plans</p><h2>Alternatives</h2></div><div>${alternatives.map((option, index) => `<article class="card"><h3>${index === 0 ? 'A lower-effort option' : 'Confirm details before deciding'}</h3><p>${escapeHtml(option.tradeOffs?.benefits?.join(' · ') || option.reasoning)}</p></article>`).join('')}</div></section>` : ''}`;
}

function renderClarification(result, originalIntent) {
  const questions = result.clarification?.questions || [];
  return `<section class="magic-clarification card"><p class="eyebrow">Before I coordinate this</p><h2>${questions.length === 1 ? escapeHtml(questions[0].question) : 'A few details will make this plan much better.'}</h2><p>Orbit will use your answers to find a specific plan, not fill the gaps with guesses.</p><form id="orbitClarificationForm"><input type="hidden" name="originalIntent" value="${escapeHtml(originalIntent)}">${questions.map(question => `<label><span class="${questions.length === 1 ? 'sr-only' : ''}">${escapeHtml(question.question)}</span><input class="form-input" name="${escapeHtml(question.field)}" placeholder="${questions.length === 1 ? escapeHtml(question.question) : ''}" required maxlength="160" autocomplete="off">${question.options?.length ? `<span class="clarification-options">${question.options.map(option => `<button type="button" data-clarification-field="${escapeHtml(question.field)}" data-clarification-value="${escapeHtml(option)}">${escapeHtml(option)}</button>`).join('')}</span>` : ''}</label>`).join('')}<button class="lime-btn" type="submit">Find the best plan</button></form></section>`;
}

function bindClarification(panel) {
  const form = panel.querySelector('#orbitClarificationForm');
  if (!form) return;
  form.onsubmit = submitHomeClarification;
  form.querySelectorAll('[data-clarification-field]').forEach(button => button.onclick = () => {
    const input = form.elements[button.dataset.clarificationField];
    if (input) input.value = button.dataset.clarificationValue;
    button.parentElement.querySelectorAll('button').forEach(option => option.classList.toggle('active', option === button));
  });
}

async function submitHomeClarification(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const panel = $('#orbitHomeResult');
  const button = form.querySelector('button[type="submit"]');
  const data = Object.fromEntries(new FormData(form));
  const originalIntent = data.originalIntent;
  delete data.originalIntent;
  button.disabled = true;
  button.textContent = 'Updating plan…';
  try {
    const result = await api('/api/orbit-core/coordinate', { method: 'POST', body: { intent: originalIntent, clarificationAnswers: data } });
    if (result.clarification?.required) {
      panel.innerHTML = renderClarification(result, originalIntent);
      bindClarification(panel);
    } else {
      panel.innerHTML = renderHomeCoordinationResult(result);
      bindHomeResult(panel, originalIntent, result);
    }
  } catch (error) {
    panel.innerHTML = `<div class="magic-loading card"><div><strong>Orbit could not update this plan</strong><p>${escapeHtml(error.message || 'Please try again.')}</p></div></div>`;
  }
}

function bindHomeResult(panel, intent, result) {
  panel.querySelector('[data-orbit-home-reset]')?.addEventListener('click', () => {
    panel.hidden = true;
    panel.innerHTML = '';
    const input = $('#orbitHomeIntent');
    input.value = '';
    input.focus();
  });
  const recent = (() => { try { return JSON.parse(localStorage.getItem('orbit_recent_coordinations') || '[]'); } catch { return []; } })();
  localStorage.setItem('orbit_recent_coordinations', JSON.stringify([{ intent, plan: homeCoordinationCopy(result.intent || {}, result.context || {}).title, createdAt: result.createdAt }, ...recent.filter(item => item.intent !== intent)].slice(0, 5)));
  panel.querySelector('[data-review-execution]')?.addEventListener('click', () => {
    const host = panel.querySelector('[data-execution-host]');
    const window = result.execution.window;
    host.innerHTML = `<section class="execution-confirmation" aria-label="Confirm coordination action"><p class="eyebrow">Confirm this action</p><h3>${escapeHtml(result.execution.action)}</h3><p>${escapeHtml(window.date)} · ${escapeHtml(window.start)}–${escapeHtml(window.end)}</p>${result.execution.warning ? `<p class="execution-warning">${escapeHtml(result.execution.warning)}</p>` : ''}<small>Nothing happens until you confirm. Orbit will only perform this approved action.</small><div><button type="button" class="secondary-btn" data-cancel-execution>Cancel</button><button type="button" class="lime-btn" data-confirm-execution>Confirm and coordinate</button></div></section>`;
    host.querySelector('[data-cancel-execution]').onclick = () => { host.innerHTML = ''; };
    host.querySelector('[data-confirm-execution]').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = 'Coordinating…';
      try {
        const response = await api('/api/orbit-core/execute', { method: 'POST', body: { executionToken: result.execution.token, confirmed: true } });
        const destination = response.result.provider === 'google-calendar' ? 'Added to your Google Calendar.' : 'Saved in Orbit.';
        host.innerHTML = `<section class="execution-success" role="status"><span>${I.check}</span><div><p class="eyebrow">Coordinated</p><h3>${escapeHtml(response.message || response.result.action)}</h3><p>${escapeHtml(destination)} Orbit will remember this outcome for future plans.</p></div></section>`;
        loadTodayContext();
        trackProductEvent('coordination_executed', { provider: response.result.provider, category: result.intent?.category });
      } catch (error) {
        button.disabled = false;
        button.textContent = 'Confirm and coordinate';
        host.insertAdjacentHTML('beforeend', `<p class="form-error" role="alert">${escapeHtml(error.message || 'Orbit could not complete this action.')}</p>`);
      }
    };
    host.querySelector('[data-confirm-execution]').focus();
  });
}

async function submitHomeCoordination(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const input = form.elements.intent;
  const button = form.querySelector('[data-orbit-home-submit]');
  const panel = $('#orbitHomeResult');
  const intent = input.value.trim();
  if (!intent) return input.focus();
  button.disabled = true;
  button.textContent = 'Coordinating…';
  panel.hidden = false;
  panel.setAttribute('aria-busy', 'true');
  panel.innerHTML = `<div class="magic-loading card"><span class="spinner"></span><div><strong>Building your plan</strong><p>Understanding the people, timing and constraints…</p></div></div>`;
  const startedAt = performance.now();
  trackProductEvent('coordination_started', { length: intent.length });
  try {
    const result = await api('/api/orbit-core/coordinate', { method: 'POST', body: { intent } });
    panel.innerHTML = result.clarification?.required ? renderClarification(result, intent) : renderHomeCoordinationResult(result);
    trackProductEvent('coordination_completed', { category: result.intent?.classification?.category, durationMs: Math.round(performance.now() - startedAt) });
    if (result.clarification?.required) bindClarification(panel);
    else bindHomeResult(panel, intent, result);
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    trackProductEvent('coordination_failed', { message: error.message, durationMs: Math.round(performance.now() - startedAt) });
    panel.innerHTML = `<div class="magic-loading card"><div><strong>Orbit could not build this plan</strong><p>${escapeHtml(error.message || 'Please try again.')}</p></div></div>`;
  } finally {
    panel.removeAttribute('aria-busy');
    button.disabled = false;
    button.textContent = 'Coordinate';
  }
}

function betaFeedbackModal() {
  modal = `<div class="modal-backdrop" data-close-modal><section class="modal" role="dialog" aria-modal="true" aria-label="Private beta feedback" data-stop-propagation>
    <div class="modal-head"><div><p class="eyebrow">Private beta</p><h2>Share feedback</h2></div><button class="icon-btn" data-close-modal aria-label="Close">${I.x}</button></div>
    <form id="betaFeedbackForm" class="form-stack"><label>How useful was this experience?<select name="rating" class="form-input"><option value="5">Very useful</option><option value="4">Useful</option><option value="3">Neutral</option><option value="2">Not useful yet</option></select></label><label>What should Orbit improve?<textarea name="message" class="form-textarea" required minlength="3" maxlength="2000"></textarea></label><button class="lime-btn" type="submit">Send feedback</button></form>
  </section></div>`;
  render();
}

async function submitBetaFeedback(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const result = await withBusy(form.querySelector('button[type="submit"]'), 'Sending…', () => api('/api/beta/feedback', { method: 'POST', body: Object.fromEntries(new FormData(form)) }));
  modal = '';
  trackProductEvent('beta_feedback_submitted', { rating: Number(form.elements.rating.value) });
  toast(result.message);
  render();
}

function schedulingHome() {
  const upcoming = state.bookings.filter(b => b.status === 'upcoming');
  const activeEvents = state.eventTypes.filter(event => event.active !== false).length;
  shell(`
    <div class="page">
      ${pageHead('Schedule command center', 'Everything you need to run your schedule, in one place.')}
      <nav class="scheduling-shortcuts" aria-label="Scheduling sections">
        <button data-nav="events">Event types</button><button data-nav="bookings">Bookings</button><button data-nav="availability">Availability</button><button data-nav="integrations">Integrations</button>
      </nav>
      <div class="stat-row">
        ${statCard('Upcoming', upcoming.length, 'Meetings', I.cal)}
        ${statCard('Bookings this month', state.bookings.length, 'Confirmed', I.trend)}
        ${statCard('Active event types', activeEvents, 'Ready to share', I.clock)}
      </div>
      ${launchReadiness()}
      <div class="grid-2">
        ${availabilityChart()}
        ${bookingPageCard()}
      </div>
      <div class="grid-2">
        ${eventTypesMini()}
        ${upcomingMini()}
      </div>
      ${integrationsStrip()}
    </div>`);
}

function availabilityChart() {
  const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const rows = ['9 AM','12 PM','3 PM','6 PM'];
  const grid = [
    [1,1,1,1,1,0,0],
    [1,1,1,1,1,0,0],
    [1,1,1,1,1,0,0],
    [1,1,0,1,1,0,0],
  ];
  return `
    <div class="avail-chart card">
      <div class="card-head"><h3>Availability</h3><span class="muted-tag">Weekly</span></div>
      <div class="agrid">
        <div class="agrid-corner"></div>
        ${days.map(d => `<div class="agrid-day">${d}</div>`).join('')}
        ${rows.map((r, ri) => `
          <div class="agrid-time">${r}</div>
          ${days.map((_, ci) => `<div class="agrid-cell${grid[ri][ci] ? ' on' : ''}">${grid[ri][ci] ? '' : '-'}</div>`).join('')}
        `).join('')}
      </div>
      <div class="chart-legend"><span><i class="lg lg-avail"></i> Available</span><span><i class="lg lg-booked"></i> Unavailable</span></div>
    </div>`;
}

function bookingPageCard() {
  return `
    <div class="bookingpage card">
      <div class="card-head"><h3>Your booking page</h3></div>
      <p class="muted-p">Share this link to let people book time with you.</p>
      <div class="link-box">
        <span class="link-url">${location.origin}/${state.user.slug}</span>
        <button class="copy-btn" data-action="copy-link" aria-label="Copy public booking link">${I.copy}</button>
      </div>
      <div class="bp-rows">
        <button class="bp-row" data-open-public><span class="bp-ico">${I.ext}</span><span class="bp-label">Open booking page</span><span class="bp-chev">${I.chevR}</span></button>
        <button class="bp-row" data-nav="profile"><span class="bp-ico">${I.edit}</span><span class="bp-label">Customize page</span><span class="bp-chev">${I.chevR}</span></button>
        <button class="bp-row" data-nav="events"><span class="bp-ico">${I.events}</span><span class="bp-label">${showFutureFeatures ? 'Booking form' : 'Event types'}</span><span class="bp-badge">${state.eventTypes.filter(event => event.active !== false).length}</span><span class="bp-chev">${I.chevR}</span></button>
        <button class="bp-row" data-nav="settings"><span class="bp-ico">${I.bell}</span><span class="bp-label">Notifications & reminders</span><span class="bp-chev">${I.chevR}</span></button>
      </div>
    </div>`;
}

function eventTypesMini() {
  return `
    <div class="card mini-card">
      <div class="card-head"><h3>Event types</h3><button class="link-btn" data-new-event>${I.plus} New event type</button></div>
      <div class="mini-list">
        ${state.eventTypes.slice(0, 3).map(e => `
          <button class="ev-row" data-nav="events">
            ${eventIcon(e.color)}
            <div class="ev-row-txt"><div class="ev-name">${escapeHtml(displayEventName(e))}</div><div class="ev-sub">${e.duration} min · <span class="free">${money(e.price)}</span></div></div>
            <span class="ev-dots">${I.dots}</span>
          </button>`).join('')}
      </div>
    </div>`;
}

function upcomingMini() {
  return `
    <div class="card mini-card">
      <div class="card-head"><h3>Upcoming meetings</h3><button class="link-btn" data-nav="bookings">View all</button></div>
      <div class="mini-list">
        ${state.bookings.filter(b => b.status === 'upcoming').slice(0, 3).map(b => {
          const e = eventById(b.eventTypeId);
          return `<div class="up-row"><div class="up-when">${fmtDate(b.date)} · ${fmtTime(b.time)}</div><div class="up-title">${escapeHtml(displayEventName(e))}</div><div class="up-foot">${avatar(b.inviteeName, 22)}<span class="up-name">${b.inviteeName}</span><span class="up-plat" style="color:${platformColor(b.meetingMethod)}">${I.video}${b.meetingMethod}</span></div></div>`;
        }).join('') || '<div class="inset-empty"><strong>No upcoming meetings</strong><span>Share your booking link to schedule the first one.</span></div>'}
      </div>
    </div>`;
}

function integrationsStrip() {
  const connected = state.integrations.filter(i => i.connected).slice(0, 4);
  return `
    <div class="card integ-strip">
      <div class="card-head"><h3>Integrations</h3><button class="link-btn" data-nav="integrations">Manage</button></div>
      <div class="integ-row">
        ${connected.length ? connected.map(i => `<div class="integ-pill">${integrationLogo(i.id, 'compact')}<div><div class="integ-name">${i.name}</div><div class="integ-status"><span class="dot"></span> Connected</div></div></div>`).join('') : '<p class="muted-p">Connect your calendar and meeting provider to get started.</p>'}
      </div>
    </div>`;
}

function events() {
  shell(`
    <div class="page">
      ${pageHead('Event Types', 'Create and manage the types of meetings people can book.', `<button class="lime-btn head-btn" data-new-event>${I.plus} New event type</button>`)}
      <div class="et-grid">
        ${state.eventTypes.map(eventTypeCard).join('')}
        <button class="card et-new" data-new-event><span class="et-new-plus">${I.plus}</span><span class="et-new-label">New event type</span><span class="et-new-sub">Set duration, price, location & availability</span></button>
      </div>
    </div>`);
}

function eventTypeCard(e) {
  const routing = state.team?.eventRouting?.[e.id];
  return `
    <div class="card et-card">
      <div class="et-bar" style="background:${e.color}"></div>
      <div class="et-body">
        <div class="et-top">${eventIcon(e.color)}<button class="toggle${e.active ? ' on' : ''}" data-toggle-event="${e.id}"><span class="knob"></span></button></div>
        <h3 class="et-name">${escapeHtml(displayEventName(e))}</h3>
        <div class="et-meta"><span>${I.clock} ${e.duration} min</span><span class="free">${money(e.price)}</span><span>${I.video} ${e.location}</span><span>${I.users} ${eventFormatLabel(e.eventFormat || routing?.mode)}</span></div>
        <p class="et-desc">${escapeHtml(displayEventDescription(e))}</p>
        <div class="et-foot">
          <span class="et-count">${state.bookings.filter(b => b.eventTypeId === e.id).length} bookings</span>
          <div class="et-actions">
            <button class="mini-btn" title="Copy link" data-copy-event="${e.slug}">${I.link}</button>
            <button class="mini-btn" title="Edit" data-edit-event="${e.id}">${I.edit}</button>
            <button class="mini-btn" title="More">${I.dots}</button>
          </div>
        </div>
      </div>
    </div>`;
}

function bookings() {
  const active = sessionStorage.getItem('bookingTab') || 'upcoming';
  const tabs = ['upcoming', 'past', 'canceled'];
  const q = sessionStorage.getItem('bookingSearch') || '';
  const list = state.bookings
    .filter(b => b.status === active)
    .filter(b => !q || `${b.inviteeName} ${b.inviteeEmail} ${eventById(b.eventTypeId).name}`.toLowerCase().includes(q.toLowerCase()));
  const groups = {};
  list.forEach(b => { (groups[b.date] ||= []).push(b); });
  const dates = Object.keys(groups).sort((a, b) => active === 'past' ? b.localeCompare(a) : a.localeCompare(b));
  shell(`
    <div class="page">
      ${pageHead('Bookings', 'Every scheduled meeting in one place.', `<div class="search-box">${I.search}<input id="bookingSearch" placeholder="Search bookings..." value="${escapeHtml(q)}"></div>`)}
      <div class="tabs">${tabs.map(t => `<button class="tab${active === t ? ' active' : ''}" data-tab="${t}">${cap(t)}<span class="tab-count">${state.bookings.filter(b => b.status === t).length}</span></button>`).join('')}</div>
      ${dates.length ? dates.map(d => `<div class="book-group"><div class="book-date">${fmtDateLong(d)}</div><div class="card book-list">${groups[d].map(bookingRow).join('')}</div></div>`).join('') : `<div class="empty card"><strong>${q ? 'No matching bookings' : `No ${active} bookings`}</strong><span>${q ? 'Try a different name, email, or event type.' : active === 'upcoming' ? 'Share your booking link to schedule the next meeting.' : 'Bookings will appear here as their status changes.'}</span>${q ? '<button class="ghost-btn" data-clear-booking-search>Clear search</button>' : active === 'upcoming' ? '<button class="lime-btn" data-nav="guest">View booking page</button>' : ''}</div>`}
    </div>`);
}

function contactBookings(contact) {
  return state.bookings
    .filter(booking => String(booking.inviteeEmail || '').toLowerCase() === String(contact.email || '').toLowerCase())
    .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
}

function contactRow(contact, selectedEmail) {
  const selected = String(contact.email).toLowerCase() === String(selectedEmail).toLowerCase();
  return `
    <button class="contact-row${selected ? ' active' : ''}" data-contact-select="${escapeHtml(contact.email)}">
      ${avatar(contact.name || contact.email, 38)}
      <span class="contact-row-main">
        <strong>${escapeHtml(contact.name || contact.email)}</strong>
        <small>${escapeHtml(contact.email)}</small>
      </span>
      <span class="contact-count">${contact.bookingCount || 0}</span>
    </button>`;
}

function contacts() {
  const allContacts = state.contacts || [];
  const q = sessionStorage.getItem('contactSearch') || '';
  const list = allContacts.filter(contact => !q || `${contact.name} ${contact.email} ${contact.phone || ''}`.toLowerCase().includes(q.toLowerCase()));
  const savedSelected = sessionStorage.getItem('selectedContactEmail') || '';
  const selected = list.find(contact => contact.email === savedSelected) || list[0] || null;
  const history = selected ? contactBookings(selected) : [];
  const repeatContacts = allContacts.filter(contact => Number(contact.bookingCount || 0) > 1).length;
  const totalRevenue = allContacts.reduce((sum, contact) => sum + Number(contact.totalRevenue || 0), 0);
  const canEditContacts = canManageWorkspace();
  const bookingLink = `${location.origin}/${encodeURIComponent(state.user.slug)}`;
  const linkedInShareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(bookingLink)}`;
  shell(`
    <div class="page">
      ${pageHead('Contacts', 'People who book with your workspace, with history and internal notes.', `<div class="contact-head-actions"><div class="search-box">${I.search}<input id="contactSearch" placeholder="Search contacts..." value="${escapeHtml(q)}"></div>${canEditContacts ? `<button class="ghost-btn head-btn" data-import-contacts>${I.plus} Import CSV</button><input type="file" accept=".csv,text/csv" data-contact-csv hidden>` : ''}</div>`)}
      <div class="stat-row">
        ${statCard('Total contacts', allContacts.length, 'Known invitees', I.users)}
        ${statCard('Repeat contacts', repeatContacts, 'Booked more than once', I.trend)}
        ${statCard('Contact revenue', `$${totalRevenue}`, 'Across active bookings', I.globe)}
      </div>
      <div class="contacts-layout">
        <section class="card contacts-list-card">
          <div class="card-head"><h3>Customer directory</h3><span class="muted-tag">${list.length} shown</span></div>
          <div class="contacts-list">
            ${list.length ? list.map(contact => contactRow(contact, selected?.email || '')).join('') : '<div class="empty inset-empty">No contacts match this search.</div>'}
          </div>
        </section>
        <section class="card contact-detail-card">
          ${selected ? `
            <div class="contact-detail-head">
              ${avatar(selected.name || selected.email, 56)}
              <div>
                <h3>${escapeHtml(selected.name || selected.email)}</h3>
                <p>${escapeHtml(selected.email)}</p>
              </div>
              <span class="contact-status">${selected.upcomingCount ? `${selected.upcomingCount} upcoming` : 'No upcoming'}</span>
            </div>
            <div class="contact-metrics">
              <div><strong>${selected.bookingCount || 0}</strong><span>Bookings</span></div>
              <div><strong>$${selected.totalRevenue || 0}</strong><span>Revenue</span></div>
              <div><strong>${selected.canceledCount || 0}</strong><span>Canceled</span></div>
            </div>
            <form class="contact-notes form-stack" data-contact-form="${escapeHtml(selected.email)}">
              <div class="form-2">
                <label>Name<input class="form-input" name="name" value="${escapeHtml(selected.name || '')}" ${canEditContacts ? '' : 'disabled'}></label>
                <label>Phone<input class="form-input" name="phone" value="${escapeHtml(selected.phone || '')}" ${canEditContacts ? '' : 'disabled'}></label>
              </div>
              <label>LinkedIn profile<input class="form-input" name="linkedinUrl" type="url" placeholder="https://www.linkedin.com/in/name" value="${escapeHtml(selected.linkedinUrl || '')}" ${canEditContacts ? '' : 'disabled'}></label>
              <label>Internal notes<textarea class="form-textarea" name="notes" ${canEditContacts ? '' : 'disabled'} placeholder="Preferences, context, follow-up notes...">${escapeHtml(selected.notes || '')}</textarea></label>
              <div class="contact-actions">
                ${canEditContacts ? `<button class="lime-btn head-btn" type="submit">${I.check} Save contact</button>` : '<p class="muted-p">Members can view contact history. Owners and admins can edit notes.</p>'}
                ${selected.linkedinUrl ? `<a class="ghost-btn head-btn" href="${escapeHtml(selected.linkedinUrl)}" target="_blank" rel="noopener noreferrer">Open LinkedIn</a>` : ''}
                <a class="ghost-btn head-btn" href="${linkedInShareUrl}" target="_blank" rel="noopener noreferrer">Share booking link</a>
              </div>
            </form>
            <div class="contact-history">
              <div class="card-head"><h3>Booking history</h3><span class="muted-tag">${history.length} meetings</span></div>
              ${history.length ? history.map(booking => {
                const event = eventById(booking.eventTypeId);
                return `<article class="contact-history-row">
                  <span class="book-bar" style="background:${event.color || 'var(--lime)'}"></span>
                  <div><strong>${escapeHtml(displayEventName(event))}</strong><small>${fmtDate(booking.date)} at ${fmtTime(booking.time)} · ${escapeHtml(booking.meetingMethod || t('Meeting'))}</small></div>
                  <span class="book-status ${booking.status}">${booking.status === 'upcoming' ? 'Upcoming' : booking.status === 'past' ? 'Completed' : 'Canceled'}</span>
                </article>`;
              }).join('') : '<div class="empty inset-empty">No booking history yet.</div>'}
            </div>` : `
            <div class="empty inset-empty">Contacts appear here after guests book meetings.</div>`}
        </section>
      </div>
    </div>`);
}

function bookingEmailStatus(b) {
  const email = b.answers?._email || {};
  const latest = email.reschedule || email.cancel || email.confirmation;
  if (!latest) return '';
  const states = [latest.guest, latest.host].filter(Boolean);
  if (states.includes('failed')) return ' · Email failed';
  if (states.includes('sent')) return ' · Email sent';
  if (states.length && states.every(s => s === 'skipped')) return ' · Email skipped';
  return '';
}

function bookingPaymentStatus(b) {
  if (b.paymentStatus === 'pending_payment') return ' - Payment pending';
  if (b.paymentStatus === 'payment_setup_failed') return ' - Payment setup failed';
  if (b.paymentStatus === 'paid') return b.answers?._payment?.provider === 'mock' ? ' - Mock paid' : ' - Paid';
  if (b.paymentStatus === 'free') return '';
  return b.paymentStatus ? ` - ${b.paymentStatus}` : '';
}

function bookingAnswerSummary(b) {
  const response = (b.answers?.responses || []).find(r => r.answer);
  if (response) return `<div class="book-answer">${escapeHtml(displayQuestion(response.question))}: ${escapeHtml(response.answer)}</div>`;
  if (b.answers?.focus) return `<div class="book-answer">Focus: ${escapeHtml(b.answers.focus)}</div>`;
  return '';
}

function bookingRow(b) {
  const e = eventById(b.eventTypeId);
  const email = bookingEmailStatus(b);
  const payment = bookingPaymentStatus(b);
  const sync = b.calendarSyncStatus === 'synced' ? ' · Calendar synced' : b.calendarSyncStatus === 'failed' ? ' · Calendar sync failed' : '';
  return `
    <div class="book-row">
      <div class="book-time"><span class="bt-main">${fmtTime(b.time)}</span><span class="bt-dur">${e.duration} min</span></div>
      <span class="book-bar" style="background:${e.color}"></span>
      <div class="book-mid">
        <div class="book-type">${escapeHtml(displayEventName(e))} ${t('with')} ${escapeHtml(b.inviteeName)}</div>
        <div class="book-who">${avatar(b.inviteeName, 22)}<span class="book-name">${b.inviteeName}</span><span class="book-email">${b.inviteeEmail}</span></div>
        ${b.assignedMemberName ? `<div class="book-assignee">${I.users} Assigned to ${escapeHtml(b.assignedMemberName)}</div>` : ''}
        ${bookingAnswerSummary(b)}
        ${(b.meetingUrl || b.googleMeetLink) ? `<div class="book-call-links"><a class="lime-btn booking-call-action" href="${escapeHtml(b.meetingUrl || b.googleMeetLink)}" target="_blank" rel="noreferrer">${I.video}<span>Join call</span></a><button class="ghost-btn booking-call-action" type="button" data-copy-call-link="${escapeHtml(b.meetingUrl || b.googleMeetLink)}">${I.copy}<span>Copy link</span></button></div>` : ''}
        ${b.googleCalendarHtmlLink ? `<div class="book-who"><a class="link-btn" href="${b.googleCalendarHtmlLink}" target="_blank" rel="noreferrer">Open Google Calendar event</a></div>` : ''}
      </div>
      <span class="book-plat" style="color:${platformColor(b.meetingMethod)}">${I.video}${b.meetingMethod}${payment}${sync}${email}</span>
      ${b.status === 'upcoming'
        ? `<div class="book-actions"><button class="ghost-btn sm" data-reschedule="${b.id}">Reschedule</button><button class="ghost-btn sm danger" data-cancel="${b.id}">Cancel</button></div>`
        : `<span class="book-status ${b.status}">${b.status === 'past' ? 'Completed' : 'Canceled'}</span>`}
    </div>`;
}

async function openRescheduleModal(id, selectedDate = '') {
  const booking = state.bookings.find(b => b.id === id);
  if (!booking) return toast('Booking not found');
  const ev = eventById(booking.eventTypeId);
  const date = selectedDate || booking.date;
  let slots = [];
  let errorMessage = '';
  try {
    const result = await api(`/api/slots?eventTypeId=${booking.eventTypeId}&date=${date}`);
    slots = result.slots || [];
  } catch (error) {
    errorMessage = error.message;
  }
  modal = `
    <div class="modal-backdrop">
      <div class="modal reschedule-modal">
        <h2>Reschedule booking</h2>
        <p class="muted-p">${escapeHtml(displayEventName(ev))} ${t('with')} ${escapeHtml(booking.inviteeName)} ${t('is currently set for')} ${fmtDate(booking.date)} ${t('at')} ${fmtTime(booking.time)}.</p>
        <div class="form-stack">
          <label>New date<input class="form-input" id="rescheduleDate" type="date" value="${date}"></label>
          <div class="slots-title">Available times</div>
          <div class="slots reschedule-slots">
            ${errorMessage ? `<p class="muted-p">${escapeHtml(errorMessage)}</p>` : slots.length ? slots.map(s => `<button type="button" class="slot${s === booking.time ? ' selected' : ''}" data-reschedule-time="${s}">${fmtTime(s)}</button>`).join('') : '<p class="muted-p">No available slots for this day.</p>'}
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="ghost-btn head-btn" data-close-modal>Cancel</button>
          <button type="button" class="lime-btn head-btn" id="saveReschedule" ${slots.length ? '' : 'disabled'}>Save new time</button>
        </div>
      </div>
    </div>`;
  render();
  let selectedTime = slots.includes(booking.time) ? booking.time : '';
  $('#rescheduleDate').onchange = e => openRescheduleModal(id, e.target.value);
  document.querySelectorAll('[data-reschedule-time]').forEach(b => b.onclick = () => {
    selectedTime = b.dataset.rescheduleTime;
    document.querySelectorAll('[data-reschedule-time]').forEach(x => x.classList.remove('selected'));
    b.classList.add('selected');
    $('#saveReschedule').disabled = false;
  });
  $('#saveReschedule')?.addEventListener('click', async e => {
    if (!selectedTime) return toast('Choose a time first');
    try {
      state = await withBusy(e.currentTarget, 'Saving...', () => api(`/api/bookings/${booking.id}`, {
        method: 'PATCH',
        body: { action: 'reschedule', date, time: selectedTime }
      }));
      modal = '';
      toast('Booking rescheduled');
      render();
    } catch (error) {
      toast(error.message);
    }
  });
}

function availability() {
  shell(`
    <div class="page">
      ${pageHead('Availability', `Set the hours you're open for bookings.`, `<button class="lime-btn head-btn" data-save-availability>${I.check} Save changes</button>`)}
      <div class="grid-2 av-grid">
        <div class="card av-card">
          <div class="card-head"><h3>Weekly hours</h3><span class="muted-tag">${state.availability.weekly.filter(d => d.enabled).length} days active</span></div>
          <div class="av-list">
            ${state.availability.weekly.map(dayRow).join('')}
          </div>
        </div>
        <div class="av-side">
          <div class="card av-tz">
            <div class="card-head"><h3>Time zone</h3></div>
            <p class="muted-p">Availability and bookings are shown in this time zone.</p>
            <div class="tz-field">${I.globe}<select id="timezone">${['Europe/Lisbon','America/Los_Angeles','America/New_York','Europe/London'].map(t => `<option>${t}</option>`).join('')}</select></div>
          </div>
          <div class="card av-buffer">
            <div class="card-head"><h3>Scheduling rules</h3></div>
            ${ruleRow('Buffer before', 'Free time before a meeting', 'bufferBefore', state.availability.rules.bufferBefore)}
            ${ruleRow('Buffer after', 'Free time after a meeting', 'bufferAfter', state.availability.rules.bufferAfter)}
            ${ruleRow('Minimum notice', 'Earliest someone can book', 'minimumNoticeHours', state.availability.rules.minimumNoticeHours)}
          </div>
          ${dateOverridesCard()}
        </div>
      </div>
    </div>`);
  $('#timezone').value = state.availability.timezone;
}

function dateOverridesCard() {
  const overrides = state.availability.overrides || state.settings?.dateOverrides || [];
  const first = overrides[0] || { date: '', enabled: true, ranges: [['10:00', '15:00']] };
  return `
    <div class="card av-buffer form-stack">
      <div class="card-head"><h3>Date override</h3><span class="muted-tag">${overrides.length} saved</span></div>
      <p class="muted-p">Override availability for one specific day. More date override rows can be added later.</p>
      <label>Date<input class="form-input" id="overrideDate" type="date" value="${first.date || ''}"></label>
      <div class="form-2">
        <label>Start<input class="form-input" id="overrideStart" type="time" value="${first.ranges?.[0]?.[0] || '10:00'}"></label>
        <label>End<input class="form-input" id="overrideEnd" type="time" value="${first.ranges?.[0]?.[1] || '15:00'}"></label>
      </div>
      <label class="setting-check"><input id="overrideEnabled" type="checkbox" ${first.enabled !== false ? 'checked' : ''}><span><strong>Available on this date</strong><small>Turn off to block this date completely.</small></span></label>
    </div>`;
}

function dayRow(w) {
  return `
    <div class="av-row${w.enabled ? '' : ' off'}" data-day="${w.day}">
      <div class="av-day"><button class="toggle${w.enabled ? ' on' : ''}" data-av-toggle="${w.day}"><span class="knob"></span></button><span class="av-dayname">${dayNames[w.day]}</span></div>
      <div class="av-ranges">
        ${w.enabled
          ? (w.ranges.length ? w.ranges : [['09:00','17:00']]).map(r => `<div class="av-range"><input class="inline-input" data-start value="${r[0]}"><span class="av-dash">-</span><input class="inline-input" data-end value="${r[1]}"><button class="av-x" data-remove-range="${w.day}">${I.x}</button></div>`).join('') + `<button class="av-add" data-add-range="${w.day}" title="Add interval">${I.plus}</button>`
          : '<span class="av-unavail">Unavailable</span>'}
      </div>
    </div>`;
}

function ruleRow(label, sub, id, value) {
  return `<div class="rule-row"><div><div class="rule-label">${label}</div><div class="rule-sub">${sub}</div></div><input class="inline-input" id="${id}" type="number" min="0" value="${value}" style="max-width:95px"></div>`;
}

function integrationGuide(id) {
  const guides = {
    'google-calendar': {
      verb: 'Prevent conflicts',
      value: 'Reads availability and creates calendar events for confirmed bookings.',
      steps: ['Google OAuth credentials', 'Calendar consent', 'Event sync test'],
      bestFor: 'Availability, calendar invites, Google Meet creation'
    },
    'google-meet': {
      verb: 'Create Meet links',
      value: 'Uses the Google Calendar connection to add Meet conferencing automatically.',
      steps: ['Connect Google Calendar', 'Choose Google Meet on event types', 'Book a test meeting'],
      bestFor: 'One-click video links for Google users'
    },
    zoom: {
      verb: 'Generate Zoom rooms',
      value: 'Creates a unique Zoom meeting link when guests book Zoom event types.',
      steps: ['Zoom OAuth app', 'Zoom callback URL', 'Connection test'],
      bestFor: 'Sales calls, coaching sessions, paid consultations'
    },
    teams: {
      verb: 'Create Teams meetings',
      value: 'Uses Microsoft Graph to create online meetings for work or school tenants.',
      steps: ['Microsoft Entra app', 'Graph permissions', 'Licensed Microsoft 365 account'],
      bestFor: 'Companies already standardized on Microsoft 365'
    },
    stripe: {
      verb: 'Collect payments',
      value: 'Creates Stripe checkout for paid appointments and records payment status.',
      steps: ['Stripe secret key', 'Webhook endpoint', 'Paid booking test'],
      bestFor: 'Deposits, paid advisory calls, premium services'
    },
    linkedin: {
      verb: 'Connect professional identity',
      value: 'Connects the workspace owner through LinkedIn OpenID Connect and keeps booking links close to prospecting and recruiting workflows.',
      steps: ['LinkedIn developer app', 'OpenID Connect consent', 'Profile and booking-link test'],
      bestFor: 'Professional identity, contact profile links, recruiting, and sharing booking pages'
    },
    openai: {
      verb: 'Chat with OpenAI models',
      value: 'Powers Orbit AI conversations with ChatGPT/OpenAI models while keeping keys server-side.',
      steps: ['OpenAI API key', 'Model selection', 'Orbit AI chat test'],
      bestFor: 'Scheduling strategy, copy drafting, launch support, multilingual assistance'
    },
    claude: {
      verb: 'Chat with Claude',
      value: 'Powers Orbit AI conversations with Claude models while keeping workspace context reviewable.',
      steps: ['Anthropic API key', 'Model selection', 'Orbit AI chat test'],
      bestFor: 'Longer reasoning, workflow review, meeting briefs, follow-up drafting'
    },
    'wispr-flow': {
      verb: 'Speak scheduling commands',
      value: 'Use Wispr Flow as an external voice layer while Orbit AI also supports native browser mic input.',
      steps: ['Install Wispr Flow', 'Dictate into Orbit AI', 'Review before applying changes'],
      bestFor: 'Multilingual voice input, fast prompts, accessibility'
    }
  };
  return guides[id] || { verb: 'Connect app', value: 'Extend Orbit with this provider.', steps: ['Configure credentials', 'Authorize provider', 'Run test'], bestFor: 'Workflow automation' };
}

function integrationState(i) {
  const managed = i.connectionMode === 'google-calendar' && i.id === 'google-meet';
  if (i.connected) return { label: 'Connected', tone: 'ok' };
  if (managed) return { label: 'Managed by Calendar', tone: 'info' };
  if (!i.configured) return { label: 'Setup required', tone: 'warn' };
  return { label: 'Ready to connect', tone: 'neutral' };
}

function betaIntegrationState(integration) {
  if (integration.id === 'google-calendar') return { label: `Available now · ${integration.connected ? 'Connected' : 'Not connected yet'}`, tone: 'ok', connectable: true };
  if (integration.connected) return { label: 'Beta', tone: 'info', connectable: true };
  if (integration.id === 'google-meet') return { label: 'Beta · Not connected yet', tone: 'info', connectable: false };
  if (integration.configured && ['zoom', 'teams', 'stripe', 'linkedin'].includes(integration.id)) {
    return { label: 'Beta · Not connected yet', tone: 'neutral', connectable: true };
  }
  return { label: 'Coming soon', tone: 'muted', connectable: false };
}

function integrations() {
  const cats = ['All', ...new Set(state.integrations.map(i => i.category))];
  const filter = sessionStorage.getItem('integrationFilter') || 'All';
  const shown = state.integrations.filter(i => filter === 'All' || i.category === filter);
  shell(`
    <div class="page">
      ${pageHead('Integrations', `${state.integrations.filter(i => i.connected).length} apps connected · sync calendars, conferencing, payments and automations.`)}
      <div class="filter-chips">${cats.map(c => `<button class="chip${filter === c ? ' active' : ''}" data-filter="${c}">${c}</button>`).join('')}</div>
      <div class="it-grid">
        ${shown.map(i => {
          const managed = i.connectionMode === 'google-calendar' && i.id === 'google-meet';
          const setupRequired = !i.configured;
          const status = i.connected ? 'Connected' : managed ? 'Connect Google Calendar' : setupRequired ? 'Setup required' : 'Ready to connect';
          return `
          <div class="card it-card${i.connected ? ' connected' : ''}">
            <div class="it-top">${integrationLogo(i.id, 'large')}<span class="it-badge ${i.connected ? '' : 'inactive'}">${i.connected ? '<span class="dot"></span>' : ''} ${status}</span></div>
            <h3 class="it-name">${i.name}</h3>
            <div class="it-cat">${i.category}</div>
            <p class="it-desc">${i.description}</p>
            ${i.accountLabel ? `<div class="it-account">${escapeHtml(i.accountLabel)}</div>` : ''}
            <div class="it-actions">
              ${i.connected ? `<button class="ghost-btn it-btn" data-test-integration="${i.id}">Test</button>` : ''}
              ${managed ? `<button class="ghost-btn it-btn" data-connect-integration="google-calendar">Manage calendar</button>` : i.connected && !(i.id === 'stripe' && i.connectionMode === 'platform') ? `<button class="ghost-btn it-btn" data-disconnect-integration="${i.id}">Disconnect</button>` : `<button class="lime-btn it-btn" data-connect-integration="${i.id}" ${setupRequired ? 'disabled' : ''}>${setupRequired ? 'Setup required' : i.connected ? 'Reconnect' : 'Connect'}</button>`}
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`);
}

function integrationsV2() {
  const integrations = state.integrations;
  const cats = ['All', ...new Set(integrations.map(i => i.category))];
  const filter = sessionStorage.getItem('integrationFilter') || 'All';
  const shown = integrations.filter(i => filter === 'All' || i.category === filter);
  const connected = integrations.filter(i => i.connected).length;
  const available = integrations.filter(i => betaIntegrationState(i).label.startsWith('Available now')).length;
  const beta = integrations.filter(i => betaIntegrationState(i).label.startsWith('Beta')).length;
  shell(`
    <div class="page">
      ${pageHead('Integrations', 'Connect Orbit to the services involved in your coordination.')}
      <div class="beta-integration-notice" role="note">${I.cal}<p><strong>Google Calendar powers real coordination during private beta.</strong><span>During private beta, Google Calendar is required for real coordination. Other integrations are being prepared.</span></p></div>
      <section class="integrations-command card">
        <div class="integration-score"><strong>${connected}/${integrations.length}</strong><span>connected</span></div>
        <div class="integration-command-copy">
          <p class="eyebrow">Connection command center</p>
          <h2>Keep every booking system in sync.</h2>
          <p>Start with Google Calendar. Explore the wider catalog without triggering unfinished connection flows.</p>
        </div>
        <div class="integration-command-metrics">
          <div><strong>${available}</strong><span>available now</span></div>
          <div><strong>${beta}</strong><span>in beta</span></div>
          <div><strong>${integrations.filter(i => i.lastTestedAt).length}</strong><span>tested</span></div>
        </div>
      </section>
      <div class="filter-chips integration-filters">${cats.map(c => `<button class="chip${filter === c ? ' active' : ''}" data-filter="${c}">${c}</button>`).join('')}</div>
      <div class="it-grid it-grid-polished">
        ${shown.map(i => {
          const managed = i.connectionMode === 'google-calendar' && i.id === 'google-meet';
          const setupRequired = !i.configured;
          const guide = integrationGuide(i.id);
          const status = betaIntegrationState(i);
          return `
          <div class="card it-card${i.connected ? ' connected' : ''} it-card-polished" data-integration-id="${escapeHtml(i.id)}">
            <div class="it-top">
              <div class="it-title-lockup">${integrationLogo(i.id, 'large')}<div><h3 class="it-name">${i.name}</h3><div class="it-cat">${i.category}</div></div></div>
              <span class="it-badge ${status.tone}">${i.connected ? '<span class="dot"></span>' : ''} ${status.label}</span>
            </div>
            <p class="it-verb">${guide.verb}</p>
            <p class="it-desc">${guide.value}</p>
            <div class="it-account ${i.accountLabel ? '' : 'empty'}">${i.accountLabel ? escapeHtml(i.accountLabel) : setupRequired ? 'Credentials not configured' : managed ? 'Uses Google Calendar connection' : 'No account connected yet'}</div>
            <div class="integration-checklist">
              ${guide.steps.map((step, index) => {
                const done = i.connected || (index === 0 && i.configured) || (managed && index === 0 && state.user.googleCalendarConnected);
                return `<span class="${done ? 'done' : ''}">${done ? I.check : I.clock}${escapeHtml(step)}</span>`;
              }).join('')}
            </div>
            <p class="it-best">Best for: ${escapeHtml(guide.bestFor)}</p>
            <div class="it-actions">
              ${i.connected ? `<button class="ghost-btn it-btn" data-test-integration="${i.id}">Test</button>` : ''}
              ${managed ? `<button class="ghost-btn it-btn" data-connect-integration="google-calendar">Manage calendar</button>` : i.id === 'orbit-video' && i.connected ? `<button class="ghost-btn it-btn" data-nav="calls">Open Calls</button>` : i.connected && !(i.id === 'stripe' && i.connectionMode === 'platform') ? `<button class="ghost-btn it-btn" data-disconnect-integration="${i.id}">Disconnect</button>` : status.connectable ? `<button class="lime-btn it-btn" data-connect-integration="${i.id}" ${setupRequired ? 'disabled' : ''}>${setupRequired ? 'Beta setup required' : 'Connect'}</button>` : `<button class="ghost-btn it-btn" type="button" disabled aria-disabled="true">Coming soon</button>`}
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`);
}

let coordinationTemplates = [];

function coordinationsPage() {
  shell(`
    <div class="page coordinations-page">
      ${pageHead('Coordinations', 'Bring a group from an idea to a confirmed outcome. Pick what you are coordinating, and Orbit proposes options, collects responses, and helps you close the decision.')}
      <section class="card coordination-studio">
        <h2>New coordination</h2>
        <form id="coordinationForm" class="form-stack">
          <label for="coordTemplate">What are you coordinating?</label>
          <div class="coordination-template-picker" id="coordTemplatePicker"><span class="hint">Loading types…</span></div>
          <input type="hidden" name="templateId" id="coordTemplateId" />
          <label for="coordGoal">Give it a title</label>
          <input id="coordGoal" name="goal" maxlength="200" placeholder="Dinner with the team" required />
          <div class="coordination-studio-row" id="coordTimeFields">
            <label>Duration
              <select name="durationMinutes">
                <option value="30">30 minutes</option>
                <option value="60" selected>1 hour</option>
                <option value="90">1.5 hours</option>
                <option value="120">2 hours</option>
                <option value="180">3 hours</option>
              </select>
            </label>
          </div>
          <div id="coordChoiceFields" hidden>
            <label for="coordOptions">Options — one per line</label>
            <textarea id="coordOptions" name="options" rows="3" placeholder="Lisbon&#10;Porto&#10;Madrid"></textarea>
          </div>
          <div id="coordMultiFields" hidden></div>
          <label for="coordParticipants">Participants — one per line, as <span class="muted">Name &lt;email&gt;</span></label>
          <textarea id="coordParticipants" name="participants" rows="4" placeholder="Ana <ana@example.com>&#10;Bruno <bruno@example.com>" required></textarea>
          <div class="coordination-studio-actions">
            <span class="hint" id="coordStudioHint">Orbit proposes open times from your calendar and emails each guest a private link.</span>
            <button class="lime-btn" type="submit" data-coordination-submit>Propose &amp; invite</button>
          </div>
        </form>
      </section>
      <section id="coordinationInbox" class="coordination-inbox" aria-live="polite">
        <div class="coordination-loading"><span class="spinner"></span><small>Loading coordinations…</small></div>
      </section>
    </div>`);
  loadCoordinationTemplates();
  loadCoordinationInbox();
}

async function loadCoordinationTemplates() {
  const picker = $('#coordTemplatePicker');
  if (!picker) return;
  try {
    if (!coordinationTemplates.length) coordinationTemplates = (await api('/api/coordinations/templates')).templates || [];
    picker.innerHTML = coordinationTemplates.map((template, index) =>
      `<button type="button" class="coordination-template${index === 0 ? ' active' : ''}" data-template="${template.id}" title="${escapeHtml(template.description)}">${I[template.icon] || I.orbit}<span>${escapeHtml(template.label)}</span></button>`
    ).join('');
    picker.querySelectorAll('[data-template]').forEach(button => {
      button.onclick = () => selectCoordinationTemplate(button.dataset.template);
    });
    selectCoordinationTemplate(coordinationTemplates[0]?.id);
  } catch {
    picker.innerHTML = '<span class="hint">Coordination types are unavailable right now.</span>';
  }
}

function selectCoordinationTemplate(id) {
  const template = coordinationTemplates.find(t => t.id === id);
  if (!template) return;
  $('#coordTemplateId').value = template.id;
  document.querySelectorAll('[data-template]').forEach(b => b.classList.toggle('active', b.dataset.template === id));
  const isMulti = Boolean(template.multi);
  const isChoice = !isMulti && template.decisionKind === 'choice';
  $('#coordTimeFields').hidden = isMulti || isChoice;
  $('#coordChoiceFields').hidden = isMulti || !isChoice;
  const multi = $('#coordMultiFields');
  multi.hidden = !isMulti;
  if (isMulti) {
    multi.innerHTML = template.decisions.map(d => d.kind === 'time'
      ? `<div class="coordination-decision-field"><span class="coordination-decision-label">${escapeHtml(d.prompt)}</span><span class="hint">Orbit proposes open times from your calendar.</span></div>`
      : `<div class="coordination-decision-field"><label>${escapeHtml(d.prompt)} — one per line<textarea data-decision-key="${d.key}" rows="3">${escapeHtml((d.optionPrompt || '').replace(/\\n/g, '\n'))}</textarea></label></div>`
    ).join('');
  } else {
    multi.innerHTML = '';
  }
  const goal = $('#coordGoal');
  if (goal) goal.placeholder = template.goalPlaceholder || 'Give it a title';
  const options = $('#coordOptions');
  if (options && template.optionPrompt) options.placeholder = template.optionPrompt;
  const hint = $('#coordStudioHint');
  if (hint) hint.textContent = isMulti
    ? `Orbit coordinates ${template.decisions.length} decisions with one link per guest.`
    : isChoice
      ? 'Orbit emails each guest a private link to vote among your options.'
      : 'Orbit proposes open times from your calendar and emails each guest a private link.';
}

function coordinationStatusLabel(item) {
  if (item.status === 'scheduled') return { tone: 'done', text: 'Scheduled' };
  if (item.status === 'decided') return { tone: 'done', text: 'Decided' };
  if (item.status === 'cancelled') return { tone: 'muted', text: 'Cancelled' };
  if (item.status === 'expired') return { tone: 'warn', text: 'Expired' };
  if (item.respondedCount >= item.participantCount && item.participantCount > 0) return { tone: 'ready', text: 'Ready to confirm' };
  return { tone: 'active', text: 'Collecting responses' };
}

function coordinationInitials(name) {
  return String(name || '?').trim().split(/\s+/).map(part => part[0] || '').join('').slice(0, 2).toUpperCase() || '?';
}

function coordinationDecisionBlock(item, decision, multi) {
  const tallyById = Object.fromEntries((decision.convergence?.tally || []).map(entry => [entry.optionId, entry]));
  const recommended = decision.convergence?.recommendedOptionId;
  const decided = decision.decision;
  const heading = multi ? `<p class="coordination-decision-prompt">${escapeHtml(decision.prompt)}${decided ? `<span class="coordination-decision-done">${I.check} ${escapeHtml(decided.label)}</span>` : ''}</p>` : '';
  if (decided) {
    return `<div class="coordination-decision">${heading}${!multi ? `<div class="coordination-decided">${I.check}<span>${item.status === 'scheduled' ? 'Confirmed for' : 'Decided:'} <strong>${escapeHtml(decided.label)}</strong></span></div>` : ''}</div>`;
  }
  return `
    <div class="coordination-decision">
      ${heading}
      ${recommended ? `<div class="coordination-reco">${I.spark}<span>${escapeHtml(decision.convergence.rationale)}</span></div>` : ''}
      <div class="coordination-options">
        ${decision.options.map(option => {
          const tally = tallyById[option.id] || { yesCount: 0, noCount: 0 };
          const isReco = option.id === recommended;
          return `
            <div class="coordination-option${isReco ? ' is-recommended' : ''}">
              <div class="coordination-option-main">
                <strong>${escapeHtml(option.label)}</strong>
                <span class="coordination-vote-chips">
                  <span class="coordination-chip yes">${tally.yesCount} in</span>
                  ${tally.noCount ? `<span class="coordination-chip no">${tally.noCount} out</span>` : ''}
                  ${isReco ? '<span class="coordination-chip reco">Recommended</span>' : ''}
                </span>
              </div>
              <button class="${isReco ? 'lime-btn' : 'ghost-btn'} coordination-confirm" type="button" data-coordination-decide="${item.id}" data-decision="${decision.id}" data-option="${option.id}">Confirm</button>
            </div>`;
        }).join('')}
      </div>
    </div>`;
}

function coordinationCard(item) {
  const status = coordinationStatusLabel(item);
  const closed = ['scheduled', 'decided', 'cancelled', 'expired'].includes(item.status);
  const waiting = item.participants.filter(p => !p.respondedAt);
  const decisions = item.decisions || [];
  const pct = item.participantCount ? Math.round((item.respondedCount / item.participantCount) * 100) : 0;
  const openWithReco = decisions.filter(d => !d.decision && d.convergence?.recommendedOptionId);
  const showConfirmAll = item.multiDecision && !closed && openWithReco.length > 1;
  return `
    <article class="card coordination-card${item.multiDecision ? ' is-multi' : ''}" data-coordination="${item.id}">
      <header class="coordination-card-head">
        <div class="coordination-card-title">
          <h3>${escapeHtml(item.goal)}${item.multiDecision ? `<span class="coordination-multi-badge">${decisions.filter(d => d.decision).length}/${decisions.length} decided</span>` : ''}</h3>
          <div class="coordination-people">
            ${item.participants.slice(0, 5).map(p => `<span class="coordination-avatar${p.respondedAt ? ' responded' : ''}" title="${escapeHtml(p.name)}${p.respondedAt ? ' · responded' : ' · waiting'}">${escapeHtml(coordinationInitials(p.name))}</span>`).join('')}
            ${item.participantCount > 5 ? `<span class="coordination-avatar more">+${item.participantCount - 5}</span>` : ''}
          </div>
        </div>
        <span class="coordination-status coordination-status-${status.tone}"><span class="coordination-status-dot"></span>${status.text}</span>
      </header>
      ${!closed ? `
        <div class="coordination-progress">
          <div class="coordination-progress-bar"><span style="width:${pct}%"></span></div>
          <span class="coordination-progress-label">${item.respondedCount}/${item.participantCount} responded${waiting.length ? ` · waiting on ${escapeHtml(waiting.slice(0, 2).map(p => p.name).join(', '))}${waiting.length > 2 ? ` +${waiting.length - 2}` : ''}` : ' · everyone is in'}</span>
        </div>` : ''}
      ${decisions.map(decision => coordinationDecisionBlock(item, decision, item.multiDecision)).join('')}
      ${!closed ? `
        <div class="coordination-card-actions">
          ${showConfirmAll ? `<button class="lime-btn" type="button" data-coordination-decide-all="${item.id}">Confirm all recommended</button>` : ''}
          <button class="ghost-btn" type="button" data-coordination-remind="${item.id}"${waiting.length ? '' : ' disabled'}>${waiting.length ? `Remind ${waiting.length} waiting` : 'All responded'}</button>
          <button class="text-btn danger" type="button" data-coordination-cancel="${item.id}">Cancel</button>
        </div>` : ''}
    </article>`;
}

async function loadCoordinationInbox() {
  const inbox = $('#coordinationInbox');
  if (!inbox) return;
  try {
    const data = await api('/api/coordinations');
    if (!document.contains(inbox)) return;
    const items = data.coordinations || [];
    inbox.innerHTML = items.length
      ? `<div class="coordination-list-head"><p class="eyebrow">Your coordinations</p></div>${items.map(coordinationCard).join('')}`
      : `<div class="empty card"><strong>No coordinations yet</strong><span>Propose your first group time above. Orbit will invite everyone and track responses here.</span></div>`;
    bindCoordinationInbox();
  } catch (error) {
    inbox.innerHTML = `<div class="empty card"><strong>Could not load coordinations</strong><span>${escapeHtml(error.message)}</span></div>`;
  }
}

function parseParticipantLines(text) {
  return String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const emailMatch = line.match(/[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+/);
    if (!emailMatch) return null;
    const email = emailMatch[0];
    const name = line.replace(/[<>]/g, ' ').replace(email, '').trim() || email.split('@')[0];
    return { name, email };
  }).filter(Boolean);
}

async function submitCoordination(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('[data-coordination-submit]');
  const templateId = form.templateId.value;
  const template = coordinationTemplates.find(t => t.id === templateId);
  const goal = form.goal.value.trim();
  const participants = parseParticipantLines(form.participants.value);
  if (!participants.length) return toast('Add at least one participant with a valid email.', 3200, 'error');
  const payload = { templateId, goal, participants };
  const linesToOptions = value => String(value || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(label => ({ label }));
  if (template?.multi) {
    payload.durationMinutes = template.defaultDurationMinutes || 60;
    payload.decisions = [];
    for (const field of form.querySelectorAll('[data-decision-key]')) {
      const options = linesToOptions(field.value);
      if (options.length < 2) {
        const prompt = template.decisions.find(d => d.key === field.dataset.decisionKey)?.prompt || 'each choice';
        return toast(`Add at least two options for "${prompt}".`, 3600, 'error');
      }
      payload.decisions.push({ key: field.dataset.decisionKey, options });
    }
  } else if (template?.decisionKind === 'choice') {
    payload.options = linesToOptions(form.options.value);
    if (payload.options.length < 2) return toast('Add at least two options for people to choose between.', 3200, 'error');
  } else {
    payload.durationMinutes = Number(form.durationMinutes.value);
  }
  button.disabled = true;
  button.textContent = 'Proposing…';
  try {
    const created = await api('/api/coordinations', { method: 'POST', body: payload });
    form.reset();
    selectCoordinationTemplate(coordinationTemplates[0]?.id);
    toast(created.relationInsight ? `Created. ${created.relationInsight}` : 'Coordination created. Invitations are on their way.', created.relationInsight ? 4200 : 2600);
    await loadCoordinationInbox();
  } catch (error) {
    toast(error.message, 3600, 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'Propose & invite';
  }
}

function bindCoordinationInbox() {
  document.querySelectorAll('[data-coordination-decide]').forEach(button => {
    button.onclick = async () => {
      if (!confirm('Confirm this and notify everyone?')) return;
      button.disabled = true;
      try {
        await api(`/api/coordinations/${button.dataset.coordinationDecide}/decide`, { method: 'POST', body: { decisionId: button.dataset.decision, optionId: button.dataset.option } });
        toast('Confirmed. Orbit notified the group.');
        await loadCoordinationInbox();
      } catch (error) {
        toast(error.message, 3600, 'error');
        button.disabled = false;
      }
    };
  });
  document.querySelectorAll('[data-coordination-decide-all]').forEach(button => {
    button.onclick = async () => {
      if (!confirm('Confirm every recommended option and notify everyone?')) return;
      button.disabled = true;
      try {
        await api(`/api/coordinations/${button.dataset.coordinationDecideAll}/decide`, { method: 'POST', body: { confirmAllRecommended: true } });
        toast('Plan confirmed. Orbit notified the group.');
        await loadCoordinationInbox();
      } catch (error) {
        toast(error.message, 3600, 'error');
        button.disabled = false;
      }
    };
  });
  document.querySelectorAll('[data-coordination-remind]').forEach(button => {
    button.onclick = async () => {
      button.disabled = true;
      try {
        const result = await api(`/api/coordinations/${button.dataset.coordinationRemind}/remind`, { method: 'POST', body: {} });
        toast(result.nudged ? `Reminder sent to ${result.nudged} guest${result.nudged === 1 ? '' : 's'}.` : 'Everyone has already responded.');
        await loadCoordinationInbox();
      } catch (error) {
        toast(error.message, 3600, 'error');
        button.disabled = false;
      }
    };
  });
  document.querySelectorAll('[data-coordination-cancel]').forEach(button => {
    button.onclick = async () => {
      if (!confirm('Cancel this coordination? Guests will no longer be able to respond.')) return;
      button.disabled = true;
      try {
        await api(`/api/coordinations/${button.dataset.coordinationCancel}/cancel`, { method: 'POST', body: {} });
        toast('Coordination cancelled.');
        await loadCoordinationInbox();
      } catch (error) {
        toast(error.message, 3600, 'error');
        button.disabled = false;
      }
    };
  });
}

function orbitCoreLab() {
  const prompts = [
    'Organise dinner with friends next week',
    'Find two hours for focus work',
    'Plan a family holiday in August',
    'Book a pediatric appointment',
    'Coordinate my pilot roster week'
  ];
  shell(`
    <div class="page orbit-core-lab">
      ${pageHead('Orbit Core Lab', 'Private coordination runtime preview', '<span class="muted-tag">Dry run only</span>')}
      <section class="card orbit-core-composer">
        <form id="orbitCoreForm" class="form-stack">
          <label for="orbitCoreIntent">What would you like to coordinate?</label>
          <textarea id="orbitCoreIntent" name="intent" rows="4" maxlength="2000" placeholder="Describe an outcome, the people involved, timing and constraints…" required></textarea>
          <div class="orbit-core-actions">
            <span class="hint">No actions, calendar changes or messages will be sent.</span>
            <button class="lime-btn" type="submit" data-orbit-core-submit>Coordinate</button>
          </div>
        </form>
        <div class="orbit-core-prompts" aria-label="Example coordination prompts">
          <span class="hint">Try an example</span>
          <div class="orbit-core-prompt-list">
            ${prompts.map(prompt => `<button type="button" class="text-btn" data-orbit-core-prompt="${escapeHtml(prompt)}">${escapeHtml(prompt)}</button>`).join('')}
          </div>
        </div>
      </section>
      <section id="orbitCoreResult" class="card orbit-core-result" aria-live="polite">
        <div class="empty-state compact">
          <h2>Coordination plan</h2>
          <p>Your extracted intent, options and dry-run plan will appear here.</p>
        </div>
      </section>
    </div>`);
}

function renderOrbitCoreResult(result) {
  const intent = result.intent || {};
  const options = Array.isArray(result.options) ? result.options : [];
  const actions = result.recommendedPlan?.actions || result.decision?.requiredActions || [];
  const participants = Array.isArray(intent.participants) ? intent.participants : [];
  const constraints = Array.isArray(intent.constraints) ? intent.constraints : [];
  return `
    <div class="orbit-core-result-head">
      <div><p class="eyebrow">Extracted intent</p><h2>${escapeHtml(intent.goal || result.request || 'Coordination request')}</h2></div>
      <span class="muted-tag">${escapeHtml(intent.category || 'general')}</span>
    </div>
    <div class="orbit-core-facts">
      <div><span>Participants</span><strong>${participants.length ? participants.map(escapeHtml).join(', ') : 'Not specified'}</strong></div>
      <div><span>Time</span><strong>${escapeHtml(intent.timeHints?.join?.(', ') || 'Flexible')}</strong></div>
      <div><span>Constraints</span><strong>${constraints.length ? constraints.map(item => escapeHtml(item.value || item.kind || item)).join(', ') : 'None extracted'}</strong></div>
    </div>
    <div class="orbit-core-section">
      <p class="eyebrow">Generated options</p>
      <div class="orbit-core-options">${options.map(option => `
        <article class="orbit-core-option${option.id === result.decision?.recommendedOptionId ? ' is-recommended' : ''}">
          <div><h3>${escapeHtml(option.title)}</h3>${option.id === result.decision?.recommendedOptionId ? '<span class="muted-tag">Recommended</span>' : ''}</div>
          <p>${escapeHtml(option.reasoning)}</p>
          <span class="hint">Confidence ${Math.round(Number(option.confidence || 0) * 100)}%</span>
        </article>`).join('')}</div>
    </div>
    <div class="orbit-core-grid">
      <div class="orbit-core-section">
        <p class="eyebrow">Recommended plan</p>
        <h3>${escapeHtml(result.decision?.selectedOption?.title || 'Proposed plan')}</h3>
        <p>${escapeHtml(result.decision?.explanation || 'Selected from the generated coordination options.')}</p>
      </div>
      <div class="orbit-core-section">
        <p class="eyebrow">Planned actions</p>
        <ol class="orbit-core-action-list">${actions.map(action => `<li><strong>${escapeHtml(action.title || action.type || 'Action')}</strong><span>${escapeHtml(action.description || action.status || 'Planned only')}</span></li>`).join('') || '<li><span>No actions required.</span></li>'}</ol>
      </div>
    </div>
    <div class="orbit-core-learning"><span class="dot"></span><div><strong>Learning signal placeholder</strong><p>${escapeHtml(result.learningSignal?.message || 'Learning is not persisted in this preview.')}</p></div></div>`;
}

async function submitOrbitCore(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const input = form.elements.intent;
  const button = form.querySelector('[data-orbit-core-submit]');
  const panel = $('#orbitCoreResult');
  const intent = input.value.trim();
  if (!intent) return input.focus();
  const original = button.textContent;
  button.disabled = true;
  button.textContent = 'Coordinating…';
  panel.setAttribute('aria-busy', 'true');
  panel.innerHTML = '<div class="orbit-core-loading"><span class="spinner"></span><div><h2>Coordinating your request</h2><p>Extracting intent and comparing possible plans…</p></div></div>';
  try {
    const result = await api('/api/orbit-core/coordinate', { method: 'POST', body: { intent } });
    panel.innerHTML = renderOrbitCoreResult(result);
  } catch (error) {
    panel.innerHTML = `<div class="empty-state compact"><h2>We could not build this plan</h2><p>${escapeHtml(error.message || 'Try a more specific coordination request.')}</p></div>`;
  } finally {
    panel.removeAttribute('aria-busy');
    button.disabled = false;
    button.textContent = original;
  }
}

function callRoomState() {
  try { return JSON.parse(sessionStorage.getItem('orbitTestRooms') || '{}'); } catch { return {}; }
}

function calls() {
  const rooms = callRoomState();
  const orbitVideo = state.integrations?.find(item => item.id === 'orbit-video');
  const meetConnected = Boolean(state.user.googleCalendarConnected);
  const teams = state.integrations?.find(item => item.id === 'teams');
  const zoom = state.integrations?.find(item => item.id === 'zoom');
  const callBookings = (state.bookings || [])
    .filter(booking => booking.status === 'upcoming' && (booking.meetingUrl || booking.googleMeetLink))
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  const providerCard = (provider, title, description, connected, configured = true) => {
    const room = rooms[provider];
    return `<article class="card call-provider-card" data-call-provider="${provider}">
      <div class="call-provider-head"><div class="call-provider-logo">${integrationLogo(provider, 'large')}</div><div class="call-provider-title"><h3>${title}</h3><span class="call-provider-status ${connected ? 'connected' : ''}"><span class="dot"></span>${connected ? 'Connected' : 'Setup required'}</span></div></div>
      <p class="muted-p">${description}</p>
      ${room ? `<div class="test-room-result"><div class="test-room-meta"><span>Test room ready</span><strong>30 min</strong></div><div class="test-room-actions ${room.eventUrl ? 'three-actions' : 'two-actions'}"><a class="lime-btn call-action" href="${escapeHtml(room.url)}" target="_blank" rel="noreferrer">${I.video}<span>${provider === 'zoom' ? 'Start room' : 'Join room'}</span></a><button class="ghost-btn call-action" data-copy-call-link="${escapeHtml(room.attendeeUrl || room.url)}">${I.copy}<span>Copy</span></button>${room.eventUrl ? `<a class="ghost-btn call-action" href="${escapeHtml(room.eventUrl)}" target="_blank" rel="noreferrer">${I.cal}<span>Calendar</span></a>` : ''}</div></div>` : ''}
      <div class="call-provider-actions">${connected ? `<button class="lime-btn call-provider-button" data-create-test-call="${provider}">${I.video}<span>Create test room</span></button>` : configured ? `<button class="ghost-btn call-provider-button" data-connect-integration="${provider}"><span>Connect ${title}</span></button>` : `<button class="lime-btn call-provider-button" data-setup-integration="${provider}"><span>Set up ${title}</span></button>`}<button class="ghost-btn call-provider-button secondary" ${configured || connected ? `data-test-integration="${provider}"` : `data-setup-integration="${provider}"`}><span>${configured || connected ? 'Check connection' : 'View requirements'}</span></button></div>
    </article>`;
  };
  shell(`<div class="page">
    ${pageHead('Calls', 'Create provider test rooms, join upcoming meetings, and verify the live calling workflow.')}
    <section class="calls-provider-grid">
      ${providerCard('orbit-video', 'Orbit Video', 'Runs a secure, branded video meeting directly inside Orbit.', Boolean(orbitVideo?.connected), Boolean(orbitVideo?.configured))}
      ${providerCard('google-meet', 'Google Meet', 'Creates a real Meet room through your connected Google Calendar.', meetConnected)}
      ${providerCard('teams', 'Microsoft Teams', 'Creates a real Teams online meeting through Microsoft Graph.', Boolean(teams?.connected), Boolean(teams?.configured))}
      ${providerCard('zoom', 'Zoom', 'Creates and starts a secure Zoom meeting from your connected account.', Boolean(zoom?.connected), Boolean(zoom?.configured))}
    </section>
    <section class="card calls-upcoming-card">
      <div class="card-head"><div><h3>Upcoming calls</h3><p class="muted-p">Join links created by Orbit for confirmed bookings.</p></div><span class="muted-tag">${callBookings.length} ready</span></div>
      <div class="calls-list">${callBookings.length ? callBookings.map(booking => {
        const event = eventById(booking.eventTypeId);
        const url = booking.meetingUrl || booking.googleMeetLink;
        const provider = booking.meetingMethod === 'Orbit Video' ? 'orbit-video' : booking.meetingMethod === 'Microsoft Teams' ? 'teams' : booking.meetingMethod === 'Zoom' ? 'zoom' : 'google-meet';
        return `<div class="call-row"><span class="call-provider-icon">${integrationLogo(provider, 'compact')}</span><div class="call-row-copy"><strong>${escapeHtml(displayEventName(event))}</strong><span>${fmtDate(booking.date)} at ${fmtTime(booking.time)} with ${escapeHtml(booking.inviteeName)}</span></div><div class="call-row-actions"><button class="ghost-btn call-action" data-copy-call-link="${escapeHtml(url)}">${I.copy}<span>Copy</span></button><a class="lime-btn call-action" href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${I.video}<span>Join</span></a></div></div>`;
      }).join('') : '<div class="empty operational-empty"><strong>No call links yet</strong><span>Bookings using Orbit Video, Google Meet, Microsoft Teams, or Zoom will appear here.</span></div>'}</div>
    </section>
  </div>`);
}

function aiProvider() {
  return sessionStorage.getItem('orbitAiProvider') || 'orbit';
}

function aiMessages() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem('orbitAiMessages') || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAiMessages(messages) {
  sessionStorage.setItem('orbitAiMessages', JSON.stringify(messages.slice(-30)));
}

function lastAiUserMessage() {
  return [...aiMessages()].reverse().find(message => message.role === 'user')?.content || '';
}

function aiMessageHtml(message) {
  const safe = escapeHtml(message.content || '').replace(/\n/g, '<br>');
  const label = message.role === 'user' ? 'You' : message.providerLabel || 'Orbit AI';
  return `<article class="ai-message ${message.role}">
    <div class="ai-avatar">${message.role === 'user' ? initials(state.user.name || 'You') : I.spark}</div>
    <div class="ai-bubble"><strong>${escapeHtml(label)}</strong><p>${safe}</p></div>
  </article>`;
}

function aiAssistant() {
  const speechReady = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const messages = aiMessages();
  const provider = aiProvider();
  const usage = state.aiUsage || {};
  const dailyPct = usage.dailyLimit ? Math.min(100, Math.round((Number(usage.usedToday || 0) / Number(usage.dailyLimit || 1)) * 100)) : 0;
  const monthlyPct = usage.monthlyLimit ? Math.min(100, Math.round((Number(usage.usedThisMonth || 0) / Number(usage.monthlyLimit || 1)) * 100)) : 0;
  const examples = [
    'Create a paid 60 minute strategy session with Google Meet, 24 hour notice, and three guest questions.',
    'Optimize my availability for consulting clients in Europe and the US without double bookings.',
    'Write a friendly reminder email for a paid appointment and include rescheduling instructions.',
    'Cria uma reuniao de onboarding de 45 minutos com perguntas para o cliente.'
  ];
  const providers = [
    ['orbit', 'Orbit AI', 'Built-in scheduling operator'],
    ['openai', 'ChatGPT / OpenAI', 'Requires server API key'],
    ['claude', 'Claude', 'Requires server API key']
  ];
  const providerCards = [
    ['orbit', 'Orbit AI', 'Always available', 'Uses Orbit scheduling context and review-first actions.'],
    ['openai', 'ChatGPT / OpenAI', state.integrations.find(i => i.id === 'openai')?.configured ? 'Configured' : 'API key needed', 'Add OPENAI_API_KEY in Vercel to use live OpenAI responses.'],
    ['claude', 'Claude', state.integrations.find(i => i.id === 'claude')?.configured ? 'Configured' : 'API key needed', 'Add ANTHROPIC_API_KEY in Vercel to use live Claude responses.']
  ];
  const lastPrompt = lastAiUserMessage();
  const bookingIntent = promptLooksLikeBooking(lastPrompt);
  const intro = messages.length ? '' : aiMessageHtml({
    role: 'assistant',
    providerLabel: 'Orbit AI',
    content: 'Hi. I can help you build event types, booking pages, availability rules, reminders, integrations, and launch workflows. Choose Orbit AI, ChatGPT/OpenAI, or Claude, then tell me what you want in any language.'
  });
  shell(`
    <div class="page">
      ${pageHead('AI Assistant', 'Chat live with Orbit about scheduling, integrations, launch tasks, and workspace improvements.', `<button class="ghost-btn head-btn" data-ai-clear>${I.x} Clear chat</button>`)}
      <section class="ai-chat-shell">
        <div class="card ai-chat-card">
          <div class="ai-chat-head">
            <div>
              <div class="ai-kicker">${I.spark}<span>Live Orbit AI</span></div>
              <h2>Ask, refine, and turn ideas into reviewed Orbit changes.</h2>
            </div>
            <div class="ai-provider-tabs" role="tablist" aria-label="AI provider">
              ${providers.map(([id, name, hint]) => `<button class="${provider === id ? 'active' : ''}" data-ai-provider="${id}" title="${escapeHtml(hint)}">${toolLogo(id === 'orbit' ? 'api' : id, name, 'provider-mark')}<span>${escapeHtml(name)}</span></button>`).join('')}
            </div>
          </div>
          <div id="aiMessages" class="ai-messages" aria-live="polite">
            ${intro}
            ${messages.map(aiMessageHtml).join('')}
          </div>
          <form id="aiChatForm" class="ai-composer">
            <label class="sr-only" for="aiChatInput">Message Orbit AI</label>
            <textarea id="aiChatInput" rows="3" placeholder="Ask Orbit to create, improve, explain, or prepare anything in your scheduling workspace..."></textarea>
            <div class="ai-composer-actions">
              <button type="button" class="ghost-btn head-btn ai-voice-button" data-ai-voice>${I.mic} ${speechReady ? 'Speak' : 'Mic unavailable'}</button>
              <button type="submit" class="lime-btn head-btn" data-ai-send>${I.spark} Send</button>
            </div>
          </form>
          <p class="ai-voice-note">${speechReady ? 'Voice input uses your browser microphone. Wispr Flow can also dictate into the chat box.' : 'Native browser speech input is unavailable here. Wispr Flow can still dictate into Orbit from your operating system.'}</p>
        </div>
        <aside class="ai-side-stack">
          <div class="card ai-side-card">
            <div class="card-head"><div><h3>Provider status</h3><p class="muted-p">Keys stay on the Orbit server, never in the browser.</p></div><span class="muted-tag">${escapeHtml(provider)}</span></div>
            <div class="ai-provider-status">
              ${providerCards.map(([id, name, status, text]) => `<article class="${provider === id ? 'active' : ''}">${toolLogo(id === 'orbit' ? 'api' : id, name, 'large')}<div><strong>${escapeHtml(name)}</strong><span>${escapeHtml(status)}</span><small>${escapeHtml(text)}</small></div></article>`).join('')}
            </div>
          </div>
          <div class="card ai-side-card ai-usage-card">
            <div class="card-head"><div><h3>Orbit-managed AI</h3><p class="muted-p">Usage limits keep AI costs predictable for each workspace.</p></div><span class="muted-tag">${escapeHtml(usage.plan || 'Launch')}</span></div>
            <div class="ai-usage-meter">
              <div><span>Today</span><strong>${Number(usage.usedToday || 0)} / ${Number(usage.dailyLimit || 0)}</strong></div>
              <i><b style="width:${dailyPct}%"></b></i>
            </div>
            <div class="ai-usage-meter">
              <div><span>This month</span><strong>${Number(usage.usedThisMonth || 0)} / ${Number(usage.monthlyLimit || 0)}</strong></div>
              <i><b style="width:${monthlyPct}%"></b></i>
            </div>
            <p class="muted-p">Current launch mode uses Orbit's server keys. A customer BYOK option can be added later.</p>
          </div>
          <div class="card ai-side-card">
            <div class="card-head"><div><h3>Workspace actions</h3><p class="muted-p">Keep AI helpful, but review changes before publishing.</p></div></div>
            <div class="ai-action-list">
              ${bookingIntent ? `<button class="lime-btn it-btn" data-ai-create-booking>${I.check} Prepare booking draft</button>` : `<button class="lime-btn it-btn" data-ai-apply>${I.check} Prepare reviewed change</button>`}
              <button class="ghost-btn it-btn" data-ai-create-event>${I.plus} Create event draft</button>
              <button class="ghost-btn it-btn" data-ai-open-settings>${I.settings} Settings</button>
            </div>
          </div>
          <div class="card ai-side-card">
            <div class="ai-wispr-head">${integrationLogo('wispr-flow', 'large')}<div><h3>Voice layer</h3><p>Use Orbit microphone input or Wispr Flow for polished system-wide dictation.</p></div></div>
            <a class="ghost-btn it-btn" href="https://wisprflow.ai/" target="_blank" rel="noopener">Open Wispr Flow</a>
          </div>
          <div class="card ai-side-card">
            <div class="ai-suggestions">
              <strong>Try a command</strong>
              ${examples.map(example => `<button class="ghost-btn" data-ai-prompt="${escapeHtml(example)}">${escapeHtml(example)}</button>`).join('')}
            </div>
          </div>
        </aside>
      </section>
    </div>`);
}

function buildOrbitAiPlan(prompt) {
  const text = String(prompt || '').trim();
  const lower = text.toLowerCase();
  const wantsEvent = /(event|evento|meeting|reuni|call|sess|appointment|consulta|entrevista|webinar|class|aula)/i.test(text);
  const wantsAvailability = /(availability|disponibilidade|hours|horario|horário|calendar|calend|timezone|fuso|double booking)/i.test(text);
  const wantsReminder = /(email|reminder|lembrete|follow|confirm|confirmation|cancel|resched|reagend)/i.test(text);
  const wantsPayment = /(paid|payment|pagamento|stripe|price|preco|preço|deposit|fee|revenue)/i.test(text);
  const wantsRouting = /(team|equipa|round robin|collective|routing|host|anfitri)/i.test(text);
  const detected = /[ãáàâçéêíóôõú]/i.test(text) ? 'Portuguese or related Romance language' : 'Automatic language detection';
  const actions = [
    wantsEvent && 'Create or update an event type with duration, location, booking questions, and guest-facing copy.',
    wantsAvailability && 'Check availability rules, buffers, booking windows, and time-zone display before publishing.',
    wantsReminder && 'Draft confirmation, reminder, cancellation, and rescheduling messages for the guest journey.',
    wantsPayment && 'Add paid booking behavior with Stripe readiness, price display, and payment confirmation logic.',
    wantsRouting && 'Choose individual, collective, or round-robin routing and verify host eligibility.'
  ].filter(Boolean);
  if (!actions.length) {
    actions.push('Convert the request into a scheduling workflow, then decide whether it belongs in event types, settings, integrations, or guest pages.');
    actions.push('Ask for missing details only if the change could affect payments, calendar privacy, or team routing.');
  }
  const fields = [
    ['Intent', wantsEvent ? 'Scheduling product or event workflow' : 'Workspace scheduling improvement'],
    ['Language handling', detected],
    ['Recommended owner', wantsRouting ? 'Workspace admin or owner' : 'Host'],
    ['Risk level', wantsPayment || wantsRouting ? 'Needs review before applying' : 'Low-risk draft']
  ];
  return `
    <div class="ai-plan-section">
      <p class="eyebrow">Understanding</p>
      <h3>${escapeHtml(text.slice(0, 150))}${text.length > 150 ? '...' : ''}</h3>
      <div class="ai-plan-fields">${fields.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join('')}</div>
    </div>
    <div class="ai-plan-section">
      <p class="eyebrow">Recommended actions</p>
      <ol class="ai-plan-list">${actions.map(action => `<li>${escapeHtml(action)}</li>`).join('')}</ol>
    </div>
    <div class="ai-plan-section">
      <p class="eyebrow">Draft output</p>
      <div class="ai-draft-card">
        <strong>${wantsEvent ? 'Event workflow draft' : 'Workspace workflow draft'}</strong>
        <span>${wantsPayment ? 'Paid appointment ready' : 'Free or paid can be selected'} · ${wantsReminder ? 'Reminder copy included' : 'Reminder copy optional'} · ${wantsAvailability ? 'Availability checked' : 'Uses current availability'}</span>
      </div>
    </div>
    <div class="ai-review-row">
      <button class="lime-btn it-btn" data-ai-apply>${I.check} Prepare reviewed change</button>
      <small>For launch safety, Orbit AI is currently drafting plans. Direct write access should be enabled after server-side model approval and audit logging are connected.</small>
    </div>`;
}

async function sendOrbitAiChat(event) {
  event?.preventDefault?.();
  const input = $('#aiChatInput') || $('#aiPrompt');
  const text = input?.value?.trim() || '';
  if (!text) {
    toast('Write a message for Orbit AI');
    input?.focus();
    return;
  }
  const provider = aiProvider();
  const messages = [...aiMessages(), { role: 'user', content: text }];
  saveAiMessages(messages);
  if (input) input.value = '';
  render();
  try {
    const response = await api('/api/ai/chat', { method: 'POST', body: { provider, messages }, timeout: 60000 });
    if (response.aiUsage) state.aiUsage = response.aiUsage;
    saveAiMessages([...messages, {
      role: 'assistant',
      content: response.message?.content || 'Orbit AI did not return a message.',
      provider,
      providerLabel: response.provider === 'openai' ? 'ChatGPT / OpenAI' : response.provider === 'claude' ? 'Claude' : 'Orbit AI',
      mode: response.mode,
      model: response.model
    }]);
    render();
  } catch (error) {
    saveAiMessages([...messages, { role: 'assistant', providerLabel: 'Orbit AI', content: `I could not complete that request: ${error.message}` }]);
    render();
  }
}

function runOrbitAiAssistant() {
  sendOrbitAiChat();
}

function aiPromptSignals(prompt) {
  const text = String(prompt || '');
  return {
    wantsEvent: /(event|evento|meeting|reuni|call|sess|appointment|consulta|entrevista|webinar|class|aula)/i.test(text),
    wantsAvailability: /(availability|disponibilidade|hours|horario|horÃ¡rio|calendar|calend|timezone|fuso|double booking)/i.test(text),
    wantsReminder: /(email|reminder|lembrete|follow|confirm|confirmation|cancel|resched|reagend|instructions)/i.test(text),
    wantsPayment: /(paid|payment|pagamento|stripe|price|preco|preÃ§o|deposit|fee|revenue)/i.test(text),
    wantsRouting: /(team|equipa|round robin|collective|routing|host|anfitri)/i.test(text)
  };
}

function aiEventDraftFromPrompt(prompt) {
  const text = String(prompt || '');
  const duration = Number(text.match(/(\d{2,3})\s*(?:min|minute|minutes|minuto|minutos)/i)?.[1] || 30);
  const priceMatch = text.match(/(?:price|preco|preÃ§o|fee|paid|payment|pagamento|€|\$)\D{0,12}(\d{2,4})/i);
  const paid = /(paid|payment|pagamento|stripe|fee|€|\$)/i.test(text);
  const location = /zoom/i.test(text) ? 'Zoom' : /teams|microsoft/i.test(text) ? 'Microsoft Teams' : 'Google Meet';
  const eventFormat = /round robin/i.test(text) ? 'round-robin' : /collective/i.test(text) ? 'collective' : /group|webinar|class|aula/i.test(text) ? 'group' : 'one-on-one';
  const name = /onboarding/i.test(text) ? 'Client Onboarding Session'
    : /strategy|estrat/i.test(text) ? 'Strategy Session'
      : /discovery|descob/i.test(text) ? 'Discovery Call'
        : /reminder|email/i.test(text) ? 'Reminder Follow-up Session'
          : 'AI Draft Event';
  return {
    name,
    slug: slugifyClient(name),
    duration,
    price: priceMatch ? Number(priceMatch[1]) : paid ? 150 : 0,
    location,
    color: '#c5f53c',
    active: true,
    eventFormat,
    capacity: eventFormat === 'group' ? 8 : 1,
    description: text || 'AI-prepared scheduling workflow.',
    questions: [
      'What would you like to focus on?',
      'Is there anything we should prepare before the meeting?',
      paid ? 'Do you need an invoice or receipt?' : 'What outcome would make this useful?'
    ]
  };
}

function parseAiDate(prompt) {
  const text = String(prompt || '').toLowerCase();
  const date = new Date();
  if (/tomorrow|amanh[ãa]|mañana/i.test(text)) date.setDate(date.getDate() + 1);
  const isoMatch = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) return `${isoMatch[1]}-${String(isoMatch[2]).padStart(2, '0')}-${String(isoMatch[3]).padStart(2, '0')}`;
  const slashMatch = text.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}))?\b/);
  if (slashMatch) {
    const year = slashMatch[3] || String(new Date().getFullYear());
    return `${year}-${String(slashMatch[2]).padStart(2, '0')}-${String(slashMatch[1]).padStart(2, '0')}`;
  }
  return date.toISOString().slice(0, 10);
}

function parseAiTime(prompt) {
  const text = String(prompt || '').toLowerCase();
  const match = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
  if (!match) return '09:00';
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const meridiem = match[3];
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  if (!meridiem && hour < 7) hour += 12;
  return `${String(Math.min(Math.max(hour, 0), 23)).padStart(2, '0')}:${String(Math.min(Math.max(minute, 0), 59)).padStart(2, '0')}`;
}

function aiBookingDraftFromPrompt(prompt) {
  const text = String(prompt || '');
  const email = text.match(/[^\s@]+@[^\s@]+\.[^\s@]+/)?.[0] || '';
  const nameMatch = text.match(/(?:with|for|com)\s+([a-zA-ZÀ-ÿ' -]{2,60}?)(?:\s+(?:for|tomorrow|today|amanh|hoje|at|às|as|@|\d)|$)/i);
  const rawName = (nameMatch?.[1] || '').replace(/\b(call|meeting|reuni[aã]o|appointment|reserva)\b/gi, '').trim();
  const inviteeName = rawName ? rawName.split(/\s+/).map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()).join(' ') : '';
  const eventType = state.eventTypes.find(event => /call|discovery|intro/i.test(`${event.name} ${text}`)) || state.eventTypes.find(event => event.active) || state.eventTypes[0];
  return {
    eventTypeId: eventType?.id || '',
    date: parseAiDate(text),
    time: parseAiTime(text),
    inviteeName,
    inviteeEmail: email,
    meetingMethod: eventType?.location || state.settings?.preferences?.defaultMeetingMethod || 'Google Meet',
    answers: { aiPrompt: text }
  };
}

function promptLooksLikeBooking(prompt) {
  return /(book|schedule|reserve|marcar|agenda|agendar|reserva|call with|meeting with|reuni[aã]o com)/i.test(String(prompt || ''));
}

function aiReviewText(prompt, draft) {
  return [
    'Orbit AI reviewed change',
    '',
    `Prompt: ${prompt}`,
    '',
    `Event type: ${draft.name}`,
    `Duration: ${draft.duration} minutes`,
    `Price: ${draft.price ? `$${draft.price}` : 'Free'}`,
    `Location: ${draft.location}`,
    `Format: ${eventFormatLabel(draft.eventFormat)}`,
    '',
    'Questions:',
    ...draft.questions.map(question => `- ${question}`),
    '',
    'Review before publishing: calendar conflicts, payment settings, guest copy, and reminder timing.'
  ].join('\n');
}

function openAiReviewModal() {
  const prompt = $('#aiPrompt')?.value?.trim() || $('#aiChatInput')?.value?.trim() || lastAiUserMessage();
  if (!prompt) {
    toast('Send an AI message first');
    return;
  }
  const signals = aiPromptSignals(prompt);
  const draft = aiEventDraftFromPrompt(prompt);
  pendingAiEventDraft = draft;
  modal = `
    <div class="modal-backdrop">
      <section class="modal ai-review-modal">
        <div class="modal-head">
          <div><p class="eyebrow">Reviewed change</p><h2>Ready to turn this into an Orbit workflow</h2></div>
          <button class="icon-btn" data-close-modal aria-label="Close">${I.x}</button>
        </div>
        <p class="muted-p">Orbit prepared a safe draft. Nothing is published until you save the next screen.</p>
        <div class="ai-review-summary">
          <div><span>Event type</span><strong>${escapeHtml(draft.name)}</strong></div>
          <div><span>Duration</span><strong>${draft.duration} min</strong></div>
          <div><span>Payment</span><strong>${draft.price ? `$${draft.price}` : 'Free'}</strong></div>
          <div><span>Location</span><strong>${escapeHtml(draft.location)}</strong></div>
        </div>
        <div class="workflow-list compact ai-review-workflow">
          ${[
            ['Event draft', `${draft.name} with ${draft.questions.length} guest questions.`],
            ['Reminder path', signals.wantsReminder ? 'Confirmation and reminder copy should be reviewed in Settings.' : 'Reminder settings can stay as currently configured.'],
            ['Availability check', signals.wantsAvailability ? 'Review buffers, booking windows, and timezone rules before publishing.' : 'Uses your current availability rules.'],
            ['Payment check', draft.price ? 'Stripe/payment readiness must be tested before guests can pay.' : 'No payment required for this draft.']
          ].map(([title, text]) => `<article><span>${I.check}</span><div><strong>${escapeHtml(title)}</strong><small>${escapeHtml(text)}</small></div></article>`).join('')}
        </div>
        <div class="modal-actions split">
          <button type="button" class="ghost-btn head-btn" data-ai-copy-review>${I.copy} Copy plan</button>
          <button type="button" class="ghost-btn head-btn" data-ai-open-settings>${I.settings} Open settings</button>
          <button type="button" class="lime-btn head-btn" data-ai-create-event>${I.plus} Create event draft</button>
        </div>
      </section>
    </div>`;
  render();
}

function openAiBookingModal() {
  const prompt = $('#aiPrompt')?.value?.trim() || $('#aiChatInput')?.value?.trim() || lastAiUserMessage();
  if (!prompt) {
    toast('Send a booking request first');
    return;
  }
  const draft = pendingAiBookingDraft || aiBookingDraftFromPrompt(prompt);
  pendingAiBookingDraft = draft;
  modal = `
    <div class="modal-backdrop">
      <section class="modal ai-review-modal">
        <div class="modal-head">
          <div><p class="eyebrow">AI booking draft</p><h2>Review before Orbit creates this booking</h2></div>
          <button class="icon-btn" data-close-modal aria-label="Close">${I.x}</button>
        </div>
        <p class="muted-p">Orbit inferred the details it could. Add anything missing, then confirm.</p>
        <form id="aiBookingForm" class="form-stack">
          <label><span>Event type</span><select name="eventTypeId" class="form-input">${state.eventTypes.filter(event => event.active).map(event => `<option value="${event.id}" ${event.id === draft.eventTypeId ? 'selected' : ''}>${escapeHtml(displayEventName(event))} · ${event.duration} min</option>`).join('')}</select></label>
          <div class="row-2">
            <label><span>Date</span><input class="form-input" name="date" type="date" value="${escapeHtml(draft.date)}" required></label>
            <label><span>Time</span><input class="form-input" name="time" type="time" value="${escapeHtml(draft.time)}" required></label>
          </div>
          <div class="row-2">
            <label><span>Invitee name</span><input class="form-input" name="inviteeName" value="${escapeHtml(draft.inviteeName)}" placeholder="Joao Pires" required></label>
            <label><span>Invitee email</span><input class="form-input" name="inviteeEmail" type="email" value="${escapeHtml(draft.inviteeEmail)}" placeholder="joao@example.com" required></label>
          </div>
          <label><span>Meeting method</span><select name="meetingMethod" class="form-input">${['Orbit Video', 'Google Meet', 'Zoom', 'Microsoft Teams'].map(method => `<option ${method === draft.meetingMethod ? 'selected' : ''}>${method}</option>`).join('')}</select></label>
          <div class="modal-actions split">
            <button type="button" class="ghost-btn head-btn" data-close-modal>Cancel</button>
            <button type="submit" class="lime-btn head-btn">${I.check} Create booking</button>
          </div>
        </form>
      </section>
    </div>`;
  render();
}

async function copyAiReviewPlan() {
  const prompt = $('#aiPrompt')?.value?.trim() || $('#aiChatInput')?.value?.trim() || lastAiUserMessage();
  const draft = pendingAiEventDraft || aiEventDraftFromPrompt(prompt);
  await navigator.clipboard?.writeText(aiReviewText(prompt, draft));
  toast('AI plan copied');
}

async function submitAiBookingDraft(e) {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  try {
    state = await withBusy(e.submitter, 'Creating...', () => api('/api/bookings', { method: 'POST', body: {
      eventTypeId: fd.get('eventTypeId'),
      date: fd.get('date'),
      time: fd.get('time'),
      inviteeName: fd.get('inviteeName'),
      inviteeEmail: fd.get('inviteeEmail'),
      meetingMethod: fd.get('meetingMethod'),
      answers: { aiCreated: true, prompt: lastAiUserMessage() }
    }}));
    modal = '';
    pendingAiBookingDraft = null;
    toast('Booking created');
    go('bookings');
  } catch (error) {
    toast(error.message);
  }
}

function voiceInputErrorMessage(error = '') {
  const reason = String(error || '').toLowerCase();
  if (!window.isSecureContext) return 'Microphone input needs HTTPS or localhost. Open Orbit from the Vercel HTTPS URL.';
  if (reason === 'not-allowed' || reason === 'service-not-allowed' || reason === 'notallowederror') return 'Microphone permission is blocked. Allow microphone access in browser site settings and try again.';
  if (reason === 'no-speech') return 'I did not hear anything. Try again and speak after Orbit starts listening.';
  if (reason === 'audio-capture' || reason === 'notfounderror' || reason === 'devicesnotfounderror') return 'No microphone was detected. Check your input device and Windows microphone permissions.';
  if (reason === 'network') return 'Browser speech recognition could not reach its speech service. Try Chrome or Edge again, or use Wispr Flow.';
  if (reason === 'aborted') return 'Voice input was cancelled before Orbit received speech.';
  return 'Voice input stopped. Check microphone permission, try Chrome or Edge, or use Wispr Flow.';
}

async function startOrbitVoiceInput() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const input = $('#aiChatInput') || $('#aiPrompt');
  if (!input) return;
  if (!Recognition) {
    toast('Voice input is not supported in this browser. Use Chrome, Edge, or Wispr Flow.', 5200);
    return;
  }
  if (!window.isSecureContext) {
    toast(voiceInputErrorMessage(), 5200);
    return;
  }
  if (navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
    } catch (error) {
      toast(voiceInputErrorMessage(error?.name), 5200);
      return;
    }
  }
  const recognition = new Recognition();
  const language = state.settings?.preferences?.language || state.user?.language || 'English';
  recognition.lang = languageMeta[language]?.[0] || 'en';
  recognition.continuous = false;
  recognition.interimResults = true;
  const button = $('[data-ai-voice]');
  recognition.onstart = () => {
    button?.classList.add('recording');
    toast('Listening...', 1200);
  };
  recognition.onresult = event => {
    const transcript = Array.from(event.results).map(result => result[0]?.transcript || '').join(' ').trim();
    if (transcript) {
      input.value = transcript;
      input.focus();
    }
  };
  recognition.onerror = event => toast(voiceInputErrorMessage(event?.error), 5200);
  recognition.onend = () => button?.classList.remove('recording');
  try {
    recognition.start();
  } catch (error) {
    toast('Voice input is already starting. Try again in a moment.', 3200);
  }
}

function extensions() {
  const publicLink = `${location.origin}/${state.user.slug}`;
  const activeEvents = state.eventTypes.filter(event => event.active);
  const desktopApps = [
    ['windows', 'Orbit for Windows', 'Install Orbit as a desktop PWA from Chrome or Edge for a fast app-like workspace.', 'Windows'],
    ['macos', 'Orbit for macOS', 'Install Orbit from Chrome, Edge, or Safari and keep scheduling in your dock.', 'macOS']
  ];
  shell(`
    <div class="page">
      ${pageHead('Browser extensions', 'Share booking links from your browser, inbox, CRM, LinkedIn, and support tools.', `<button class="lime-btn head-btn" data-copy-extension-link="${publicLink}">${I.copy} Copy booking link</button>`)}
      <section class="extensions-hero card">
        <div>
          <p class="eyebrow">Orbit anywhere</p>
          <h2>Bring scheduling into the tabs where work happens.</h2>
          <p>Use extension-ready links, quick event shortcuts, and browser actions to book meetings without context switching.</p>
          <div class="extensions-actions">
            <button class="lime-btn head-btn" data-copy-extension-link="${publicLink}">${I.copy} Copy public link</button>
            <button class="ghost-btn head-btn" data-open-public>${I.ext} Open booking page</button>
          </div>
        </div>
        <div class="extension-panel-preview">
          <div class="extension-panel-head">${logo()}<button>${I.plus} Create</button></div>
          <label>${I.search}<span>Search event types...</span></label>
          ${activeEvents.slice(0, 3).map(event => `
            <article class="extension-event-shortcut">
              <span class="routing-color" style="background:${event.color}"></span>
              <div><strong>${escapeHtml(displayEventName(event))}</strong><small>${event.duration} min · ${eventFormatLabel(event.eventFormat)}</small></div>
              <button data-copy-extension-link="${location.origin}/${state.user.slug}?event=${event.slug}" title="Copy event link">${I.copy}</button>
            </article>`).join('')}
        </div>
      </section>
      <section class="desktop-downloads card">
        <div class="card-head">
          <div><h3>Desktop apps</h3><p class="muted-p">Install Orbit on your computer today. Native installers can come later, but the PWA already behaves like a desktop app.</p></div>
          <button class="ghost-btn it-btn" data-install-app hidden>${I.plus} Install Orbit</button>
        </div>
        <div class="desktop-download-grid">
          ${desktopApps.map(([id, title, text, platform]) => `
            <article>
              ${toolLogo(id, platform, 'large')}
              <div><strong>${escapeHtml(title)}</strong><small>${escapeHtml(text)}</small></div>
              <a class="lime-btn it-btn" href="/downloads/${id}">Download for ${escapeHtml(platform)}</a>
            </article>`).join('')}
        </div>
      </section>
      <section class="extension-grid">
        ${browserExtensions.map(extension => `
          <article class="card extension-card">
            <div class="extension-card-top">${toolLogo(extension.id, extension.browser, 'large')}<span class="it-badge info">${escapeHtml(extension.status)}</span></div>
            <h3>${escapeHtml(extension.name)}</h3>
            <p>${escapeHtml(extension.copy)}</p>
            <div class="extension-card-actions">
              <button class="ghost-btn it-btn" data-copy-bookmarklet="${extension.id}">${I.copy} Copy quick action</button>
              <button class="lime-btn it-btn" data-open-extension-store="${extension.id}">Prepare ${escapeHtml(extension.browser)}</button>
            </div>
          </article>`).join('')}
      </section>
      <section class="extensions-workflows card">
        <div class="card-head"><div><h3>Extension workflows</h3><p class="muted-p">Calendly-style browser extension behavior, adapted for Orbit.</p></div><span class="muted-tag">Launch-ready UX</span></div>
        <div class="workflow-list compact">
          ${[
            ['Gmail and Outlook', 'Paste a booking link inside an email reply with one click.'],
            ['LinkedIn and CRM pages', 'Copy a specific event type link while viewing a prospect or customer.'],
            ['Support inboxes', 'Send guests to support triage, onboarding, or paid sessions.'],
            ['Team scheduling', 'Use round robin or collective event shortcuts when the workspace has multiple hosts.']
          ].map(([title, text]) => `<article><span>${I.check}</span><div><strong>${title}</strong><small>${text}</small></div></article>`).join('')}
        </div>
      </section>
    </div>`);
}

function team() {
  const members = state.team?.members || [];
  const activeMembers = members.filter(member => member.active);
  const assignedBookings = state.bookings.filter(booking => booking.assignedMemberId);
  const routingEvents = state.eventTypes.filter(event => state.team?.eventRouting?.[event.id]?.mode === 'round-robin');
  const counts = members.map(member => ({
    ...member,
    count: assignedBookings.filter(booking => booking.assignedMemberId === member.id && booking.status !== 'canceled').length
  }));
  const maxCount = Math.max(1, ...counts.map(member => member.count));
  shell(`
    <div class="page">
      ${pageHead('Team', 'Manage hosts, invitations, round-robin routing, and booking distribution.', canManageWorkspace() ? `<button class="lime-btn head-btn" data-invite-member>${I.plus} Invite teammate</button>` : `<span class="muted-tag">${workspaceRole()} access</span>`)}
      <div class="stat-row">
        ${statCard('Active hosts', activeMembers.length, 'Available for routing', I.users)}
        ${statCard('Round-robin events', routingEvents.length, 'Shared event types', I.events)}
        ${statCard('Assigned bookings', assignedBookings.length, 'Across the team', I.trend)}
      </div>
      <div class="team-layout">
        <section class="card team-members-card">
          <div class="card-head"><h3>Team members</h3><span class="muted-tag">${members.length} seats</span></div>
          <div class="team-member-list">
            ${members.map(member => `
              <article class="team-member-row">
                ${avatar(member.name, 42)}
                <div class="team-member-main"><strong>${escapeHtml(member.name)}</strong><span>${escapeHtml(member.email)}</span></div>
                <span class="team-role">${member.role}</span>
                <span class="team-status ${member.active ? 'active' : ''}"><i></i>${member.status === 'invited' ? 'Invited' : member.active ? 'Active' : 'Inactive'}</span>
                ${member.isOwner ? '<span class="muted-tag">Owner</span>' : canManageWorkspace() ? `
                  <button class="toggle${member.active ? ' on' : ''}" data-toggle-member="${member.id}" title="${member.active ? 'Deactivate host' : 'Activate host'}"><span class="knob"></span></button>
                  <button class="icon-btn danger" data-remove-member="${member.id}" title="Remove teammate">${I.x}</button>
                ` : ''}
              </article>`).join('')}
          </div>
        </section>
        <section class="card team-analytics-card">
          <div class="card-head"><h3>Booking distribution</h3><span class="muted-tag">All time</span></div>
          <div class="distribution-list">
            ${counts.map(member => `
              <div class="distribution-row">
                <div class="distribution-label"><span>${escapeHtml(member.name)}</span><strong>${member.count}</strong></div>
                <div class="distribution-track"><i style="width:${Math.max(member.count ? 8 : 0, member.count / maxCount * 100)}%"></i></div>
              </div>`).join('')}
          </div>
        </section>
      </div>
      <section class="card routing-card">
        <div class="card-head"><div><h3>Event routing</h3><p class="muted-p">Choose routing while editing an event type.</p></div>${canManageWorkspace() ? '<button class="ghost-btn" data-nav="events">Manage event types</button>' : ''}</div>
        <div class="routing-list">
          ${state.eventTypes.map(event => {
            const routing = state.team?.eventRouting?.[event.id] || { mode: 'individual', memberIds: [state.user.id] };
            const hosts = members.filter(member => routing.memberIds?.includes(member.id)).map(member => member.name).join(', ');
            return `<div class="routing-row"><span class="routing-color" style="background:${event.color}"></span><div><strong>${escapeHtml(displayEventName(event))}</strong><small>${routing.mode === 'round-robin' ? t('Round robin') : t('Individual')} · ${escapeHtml(hosts || state.user.name)}</small></div>${canManageWorkspace() ? `<button class="mini-btn" data-edit-event="${event.id}" title="Edit routing">${I.edit}</button>` : ''}</div>`;
          }).join('')}
        </div>
      </section>
    </div>`);
}

function currentTimeForZone(timezone) {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date());
  }
}

function profile() {
  const timezones = ['Europe/Lisbon','Europe/London','Europe/Paris','Europe/Berlin','America/Los_Angeles','America/New_York','America/Chicago','America/Sao_Paulo','Asia/Dubai','Asia/Singapore','Asia/Tokyo','Australia/Sydney','UTC'];
  const prefs = state.settings?.preferences || {};
  const linkedin = state.integrations?.find(integration => integration.id === 'linkedin' && integration.connected);
  const linkedinProfile = linkedin?.profile || null;
  const linkedinSynced = Boolean(linkedinProfile &&
    (!linkedinProfile.name || linkedinProfile.name.trim() === String(state.user.name || '').trim()) &&
    (!linkedinProfile.picture || linkedinProfile.picture === state.user.picture));
  const welcomeMessage = state.user.welcomeMessage || 'Welcome to my scheduling page. Please follow the instructions to add an event to my calendar.';
  shell(`
    <div class="page">
      ${pageHead('Profile', 'Manage your public identity, booking link, regional preferences, and profile photo.', `<button class="lime-btn head-btn" data-save-profile>${I.check} Save profile</button>`)}
      <form id="profileForm" class="profile-settings-layout">
        <aside class="card profile-preview-card">
          <div class="profile-photo-block">
            <div class="profile-photo-preview" data-profile-photo-preview>${userAvatar(88)}</div>
            <div>
              <button type="button" class="ghost-btn head-btn" data-upload-profile-photo>Upload picture</button>
              <input type="file" accept="image/png,image/jpeg,image/gif" data-profile-photo-input hidden>
              <input type="hidden" name="picture" value="${escapeHtml(state.user.picture || '')}">
              <p class="muted-p photo-hint">JPG, GIF or PNG. Max size of 5MB.</p>
            </div>
          </div>
          <div class="profile-preview-copy">
            <span class="muted-tag">Public preview</span>
            <h3>${escapeHtml(state.user.name)}</h3>
            <p>${escapeHtml(state.user.title || 'Add a public title')}</p>
            <small>${escapeHtml(welcomeMessage)}</small>
          </div>
        </aside>
        <section class="card profile-details-card form-stack">
          <div class="card-head"><h3>Account details</h3><span class="muted-tag">General</span></div>
          <label>Name<input class="form-input" name="name" required value="${escapeHtml(state.user.name)}"></label>
          <label>Title<input class="form-input" name="title" value="${escapeHtml(state.user.title || '')}" placeholder="Consultant, coach, founder"></label>
          <label>Welcome message<textarea class="form-textarea" name="welcomeMessage" placeholder="Welcome guests before they book.">${escapeHtml(welcomeMessage)}</textarea></label>
          <div class="form-2">
            <label>Language<select class="form-select" name="language">${languageOptions.map(x => `<option>${x}</option>`).join('')}</select></label>
            <label>Country<select class="form-select" name="country">${countryOptions.map(x => `<option>${x}</option>`).join('')}</select></label>
          </div>
          <div class="form-2">
            <label>Date format<select class="form-select" name="dateFormat">${profileDateFormats.map(x => `<option>${x}</option>`).join('')}</select></label>
            <label>Time format<select class="form-select" name="timeFormat">${profileTimeFormats.map(x => `<option>${x}</option>`).join('')}</select></label>
          </div>
          <label>Booking link<input class="form-input" name="slug" required value="${escapeHtml(state.user.slug)}"></label>
          <div class="form-2 timezone-row">
            <label>Time zone<select class="form-select" name="timezone">${timezones.map(t => `<option>${t}</option>`).join('')}</select></label>
            <div class="current-time-card"><span>Current time</span><strong data-current-profile-time>${currentTimeForZone(state.user.timezone || state.availability.timezone)}</strong></div>
          </div>
          <div class="profile-form-actions">
            <button type="button" class="ghost-btn head-btn" data-nav="home">Cancel</button>
            <button type="button" class="ghost-btn head-btn danger" data-delete-account>Delete account</button>
          </div>
        </section>
        <aside class="av-side profile-side">
          <div class="card bookingpage">
            <div class="card-head"><h3>Public page</h3></div>
            <p class="muted-p">Guests use this link to book your available event types.</p>
            <div class="link-box"><span class="link-url">${location.origin}/${state.user.slug}</span><button type="button" class="copy-btn" data-action="copy-link">${I.copy}</button></div>
            <button type="button" class="lime-btn head-btn" data-open-public>${I.ext} Open public page</button>
          </div>
          <div class="card mini-card">
            <div class="card-head"><h3>Connected identity</h3></div>
            <div class="integ-row">
              <div class="integ-pill">${integrationLogo('google', 'compact')}<div><div class="integ-name">Google account</div><div class="integ-status"><span class="dot"></span> ${state.user.googleLoggedIn ? 'Connected' : 'Not connected'}</div></div></div>
              <div class="integ-pill">${integrationLogo('google-calendar', 'compact')}<div><div class="integ-name">Google Calendar</div><div class="integ-status"><span class="dot"></span> ${state.user.googleCalendarConnected ? 'Connected' : 'Not connected'}</div></div></div>
              ${linkedinProfile ? `<div class="linkedin-identity"><div class="linkedin-identity-avatar">${linkedinProfile.picture ? `<img class="linkedin-profile-picture" src="${escapeHtml(linkedinProfile.picture)}" alt="LinkedIn profile">` : integrationLogo('linkedin', 'compact')}</div><div class="linkedin-identity-copy"><div class="linkedin-provider">${integrationLogo('linkedin', 'compact')}<span>LinkedIn</span></div><strong>${escapeHtml(linkedinProfile.name || 'Connected profile')}</strong><small>${escapeHtml(linkedinProfile.email || 'Identity connected')}</small></div><button type="button" class="linkedin-sync-btn${linkedinSynced ? ' synced' : ''}" data-use-linkedin-profile>${linkedinSynced ? 'Review details' : 'Use profile'}</button></div>` : ''}
            </div>
          </div>
        </aside>
      </form>
    </div>`);
  const form = $('#profileForm');
  form.language.value = prefs.language || 'English';
  form.country.value = state.user.country || 'Portugal';
  form.dateFormat.value = prefs.dateFormat || 'Month day, year';
  form.timeFormat.value = prefs.timeFormat || '24h';
  form.timezone.value = state.user.timezone || state.availability.timezone;
}

function settings() {
  const settings = state.settings || {};
  const prefs = settings.preferences || {};
  const branding = settings.branding || {};
  shell(`
    <div class="page">
      ${pageHead(t('Settings'), 'Control workspace preferences, guest policies, reminders, branding, security, and data.', `<button class="lime-btn head-btn" data-save-settings>${I.check} ${t('Save settings')}</button>`)}
      <form id="settingsForm" class="settings-shell">
        <aside class="settings-nav card">
          <span>Workspace</span>
          <button type="button" data-settings-jump="settings-general">${t('Preferences')}</button>
          <button type="button" data-settings-jump="settings-booking">${t('Booking policy')}</button>
          <button type="button" data-settings-jump="settings-notifications">${t('Notifications')}</button>
          <button type="button" data-settings-jump="settings-branding">${t('Branding')}</button>
          <button type="button" data-settings-jump="settings-security">${t('Security')}</button>
          <button type="button" data-settings-jump="settings-data">${t('Data')}</button>
          <button type="button" data-settings-jump="settings-readiness">${t('Readiness')}</button>
        </aside>
        <div class="settings-panels">
        <section id="settings-general" class="card settings-card form-stack">
          <div class="card-head"><h3>${t('Workspace preferences')}</h3><span class="muted-tag">${t('General')}</span></div>
          <div class="form-2">
            <label>${t('Language')}<select class="form-select" name="language">${languageOptions.map(x => `<option>${x}</option>`).join('')}</select></label>
            <label>${t('Date format')}<select class="form-select" name="dateFormat">${['Month day, year','Day month year','ISO date'].map(x => `<option>${x}</option>`).join('')}</select></label>
          </div>
          <div class="form-2">
            <label>${t('Start of week')}<select class="form-select" name="startOfWeek">${['Monday','Sunday'].map(x => `<option>${x}</option>`).join('')}</select></label>
            <label>${t('Default meeting method')}<select class="form-select" name="defaultMeetingMethod">${['Orbit Video','Google Meet','Zoom','Microsoft Teams','Phone call','In person'].map(x => `<option>${x}</option>`).join('')}</select></label>
          </div>
        </section>
        <section id="settings-booking" class="card settings-card form-stack">
          <div class="card-head"><h3>${t('Booking policy')}</h3><span class="muted-tag">${t('Guests')}</span></div>
          <div class="form-3">
            <label>${t('Booking window days')}<input class="form-input" name="bookingWindowDays" type="number" min="7" max="180" value="${prefs.bookingWindowDays || 28}"></label>
            <label>${t('Max bookings/day')}<input class="form-input" name="maxBookingsPerDay" type="number" min="0" value="${prefs.maxBookingsPerDay || 0}"></label>
            <label>${t('Cancel notice hours')}<input class="form-input" name="cancellationNoticeHours" type="number" min="0" value="${prefs.cancellationNoticeHours || 0}"></label>
          </div>
          ${settingCheck('allowGuestReschedule', t('Allow guests to reschedule'), 'Guests can use their email link to pick a new time.', prefs.allowGuestReschedule)}
          ${settingCheck('allowGuestCancel', t('Allow guests to cancel'), 'Guests can cancel from their booking management link.', prefs.allowGuestCancel)}
          ${settingCheck('requireApproval', t('Require host approval'), 'Mark new paid or sensitive bookings for review later.', prefs.requireApproval)}
          ${settingCheck('collectPhoneNumber', t('Collect phone number'), 'Adds an optional phone field to guest booking forms.', prefs.collectPhoneNumber)}
        </section>
        <section id="settings-notifications" class="card settings-card form-stack">
          <div class="card-head"><h3>${t('Notifications')}</h3><span class="muted-tag">${t('Email')}</span></div>
          ${settingCheck('emailConfirmations', t('Send confirmation emails'), 'Email guests and hosts when a booking is created.', prefs.emailConfirmations)}
          ${settingCheck('emailReminders', t('Send reminder emails'), 'Prepare reminder timing for future automation.', prefs.emailReminders)}
          <label>${t('Reminder hours before')}<input class="form-input" name="reminderHoursBefore" type="number" min="1" value="${prefs.reminderHoursBefore || 24}"></label>
        </section>
        <section id="settings-branding" class="card settings-card form-stack">
          <div class="card-head"><h3>${t('Public page branding')}</h3><span class="muted-tag">${t('Design')}</span></div>
          <div class="form-2">
            <label>${t('Accent color')}<input class="form-input" name="accentColor" type="color" value="${escapeHtml(branding.accentColor || '#c5f53c')}"></label>
            <label>${t('Theme')}<select class="form-select" name="theme">${['Dark lime','Light minimal','System'].map(x => `<option>${x}</option>`).join('')}</select></label>
          </div>
          <label>${t('Public intro')}<textarea class="form-textarea" name="publicIntro">${escapeHtml(branding.publicIntro || '')}</textarea></label>
          <div class="brand-preview">
            <span class="brand-preview-dot"></span>
            <div>
              <strong>${t('Booking page preview')}</strong>
              <small>${t('Buttons, selected slots, badges, and Orbit marks use this accent.')}</small>
            </div>
            <button type="button" class="lime-btn mini-lime">${t('Confirm booking')}</button>
          </div>
          ${settingCheck('showPricesOnPublicPage', t('Show prices on public page'), 'Display free or paid appointment pricing to guests.', prefs.showPricesOnPublicPage)}
        </section>
        <section id="settings-security" class="card settings-card form-stack">
          <div class="card-head"><h3>${t('Account security')}</h3><span class="muted-tag">${t('Access')}</span></div>
          <div class="account-row">${userAvatar(42)}<div><strong>${escapeHtml(state.user.name)}</strong><small>${escapeHtml(state.user.email || 'No email connected')}</small></div></div>
          <div id="authMethods" class="auth-methods"><p class="muted-p">Loading connected sign-in methods...</p></div>
          <div class="security-actions">
            <button type="button" class="ghost-btn head-btn" data-add-passkey>Add a passkey</button>
            <button type="button" class="ghost-btn head-btn" data-enable-mfa>Enable authenticator app</button>
            <button type="button" class="ghost-btn head-btn" data-set-password>Set or change password</button>
          </div>
          <button type="button" class="ghost-btn head-btn danger" data-logout>Sign out on this device</button>
        </section>
        <section id="settings-data" class="card settings-card form-stack account-data-card">
          <div class="card-head"><h3>${t('Your Orbit data')}</h3><span class="muted-tag">${t('Privacy')}</span></div>
          <p class="muted-p">${t('Download a portable copy of your workspace data or permanently close this account.')}</p>
          <div class="data-control-row">
            <div><strong>${t('Export workspace data')}</strong><small>${t('Profile, event types, availability, bookings, team, preferences, and integration status.')}</small></div>
            <button type="button" class="ghost-btn head-btn" data-export-account>Download JSON</button>
          </div>
          <div class="data-control-row danger-zone">
            <div><strong>${t('Delete Orbit account')}</strong><small>${t('Permanently removes this workspace and its booking data. This cannot be undone.')}</small></div>
            <button type="button" class="ghost-btn head-btn danger" data-delete-account>Delete account</button>
          </div>
        </section>
        <section id="settings-readiness" class="card settings-card form-stack account-data-card">
          <div class="card-head"><h3>${t('Launch readiness')}</h3><span class="muted-tag">${t('Production')}</span></div>
          <p class="muted-p">${t('Orbit checks the live environment without exposing credentials.')}</p>
          <div id="readinessChecks" class="readiness-grid"><p class="muted-p">${t('Checking production services...')}</p></div>
          <div class="security-actions">
            <button type="button" class="ghost-btn head-btn" data-refresh-readiness>Refresh checks</button>
            <button type="button" class="ghost-btn head-btn" data-test-email>Send test email</button>
          </div>
        </section>
        </div>
      </form>
    </div>`);
  const form = $('#settingsForm');
  form.language.value = prefs.language || 'English';
  form.dateFormat.value = prefs.dateFormat || 'Month day, year';
  form.startOfWeek.value = prefs.startOfWeek || 'Monday';
  form.defaultMeetingMethod.value = prefs.defaultMeetingMethod || 'Google Meet';
  form.theme.value = prefs.theme || 'Dark lime';
  loadAuthMethods();
  loadReadiness();
}

function settingCheck(name, title, sub, checked) {
  return `<label class="setting-check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span><strong>${title}</strong><small>${t(sub)}</small></span></label>`;
}

function marketingNav() {
  const nav = ['features', 'solutions', 'integrations', 'resources', 'pricing'];
  return `
    <header class="marketing-nav">
      <a class="marketing-brand" href="/">${logo()}</a>
      <nav>${nav.map(item => `<a href="/${item}">${cap(item)}</a>`).join('')}</nav>
      <div class="marketing-auth">
        <a class="marketing-text-link" href="/contact">Talk to us</a>
        <a class="ghost-btn marketing-login" href="/login">Log in</a>
        <a class="lime-btn marketing-signup" href="/signup">Sign up free</a>
      </div>
    </header>`;
}

function marketingFooter() {
  return `
    <footer class="marketing-footer power-footer">
      <section class="footer-cta">
        <h2>Power up your scheduling</h2>
        <div>
          <p>Get started in seconds, for free.</p>
          <a class="lime-btn marketing-primary" href="/signup">Start for free</a>
          <a class="ghost-btn marketing-secondary" href="/contact">Get a demo</a>
        </div>
      </section>
      <section class="footer-link-grid">
        ${footerGroups.map(([title, links]) => `
          <nav>
            <h3>${title}</h3>
            ${links.map(([label, href]) => `<a href="${href}">${label}</a>`).join('')}
          </nav>`).join('')}
      </section>
      <section class="footer-downloads">
        <div>
          <h3>Downloads</h3>
          <div class="download-grid">${downloadLinks.map(([id, label, href]) => `<a href="${href}">${toolLogo(id, label, 'download-logo')}<span>${label}</span></a>`).join('')}</div>
        </div>
        <div class="footer-social">
          <a href="/resources#x">X</a>
          <a href="/resources#facebook">f</a>
          <a href="/resources#instagram">ig</a>
          <a href="/resources#linkedin">in</a>
          <a href="/resources#youtube">yt</a>
        </div>
      </section>
      <section class="footer-legal">
        <a class="marketing-brand" href="/">${logo()}</a>
        <span>© ${new Date().getFullYear()} Orbit. Scheduling infrastructure for modern teams.</span>
        <a href="/terms">Terms</a>
        <a href="/privacy">Privacy</a>
      </section>
    </footer>`;
}

function landingPage() {
  return `
    <main>
      <section class="landing-hero">
        <div class="landing-hero-content">
          <div class="hero-copy">
            <p class="eyebrow">Your calendar, finally organized</p>
            <h1>Bookings that feel effortless.</h1>
            <p>Orbit turns availability, guest questions, payments, reminders, and calendar sync into one polished flow for every meeting you offer.</p>
            <div class="hero-signup-stack">
              <a class="lime-btn marketing-primary" href="/signup">${toolLogo('google', 'Google', 'auth-logo')} Sign up with Google</a>
              <a class="ghost-btn marketing-secondary" href="/signup">${toolLogo('microsoft', 'Microsoft', 'auth-logo')} Sign up with Microsoft</a>
              <span><a href="/signup">Sign up free with email</a>. No credit card required.</span>
            </div>
            <div class="hero-proof"><span>${I.check} Free to start</span><span>${I.check} Google Calendar ready</span><span>${I.check} No credit card</span></div>
          </div>
          <figure class="booking-hero-shot" aria-label="Example Orbit booking page">
            <div class="booking-shot-title">Share your booking page</div>
            <div class="booking-shot-body">
              <aside class="booking-shot-host">
                ${logo()}
                ${avatar('Diogo Palma', 42)}
                <strong>Diogo Palma</strong>
                <h3>Client Check-in</h3>
                <span>${I.clock} 30 min</span>
                <span>${I.video} Google Meet</span>
                <p>A focused session to align on next steps.</p>
              </aside>
              <section class="booking-shot-calendar">
                <strong>Select a date & time</strong>
                <div class="booking-shot-month"><button>${I.chevR}</button><span>July 2026</span><button>${I.chevR}</button></div>
                <div class="booking-shot-days">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => `<b>${day}</b>`).join('')}${Array.from({ length: 35 }, (_, index) => `<span class="${[17,18,22,23,24].includes(index) ? 'hot' : ''} ${index === 22 ? 'picked' : ''}">${index < 3 ? 28 + index : index - 2}</span>`).join('')}</div>
                <small>Time zone · Europe/Lisbon</small>
              </section>
              <aside class="booking-shot-times">
                <strong>Monday, July 22</strong>
                ${['10:00am','11:00am','1:00pm','2:30pm','4:00pm'].map((time, index) => `<button class="${index === 1 ? 'selected' : ''}">${time}${index === 1 ? '<span>Confirm</span>' : ''}</button>`).join('')}
              </aside>
            </div>
          </figure>
        </div>
      </section>

      <section class="trust-band">
        <p>Built for focused professionals, client-facing teams, and modern service businesses</p>
        <div><span>Consulting</span><span>Sales</span><span>Customer success</span><span>Recruiting</span><span>Education</span></div>
      </section>

      <section class="landing-intro">
        <p class="eyebrow">One scheduling command center</p>
        <h2>Less coordination. Better meetings.</h2>
        <p>Share one link and let Orbit handle the details before and after every booking.</p>
      </section>

      <section class="workflow-section">
        ${[
          ['01', 'Connect your calendar', 'Use real-time availability from Google Calendar to prevent conflicts and protect focus time.'],
          ['02', 'Create ways to meet', 'Set duration, price, location, questions, buffers, notice periods, and date-specific availability.'],
          ['03', 'Share and automate', 'Guests pick a time while Orbit handles invitations, payments, reminders, rescheduling, and cancellations.']
        ].map(([number, title, text]) => `<article class="workflow-step"><span>${number}</span><h3>${title}</h3><p>${text}</p></article>`).join('')}
      </section>

      <section class="product-showcase">
        <div class="product-showcase-copy">
          <p class="eyebrow">Everything stays connected</p>
          <h2>Run your schedule without chasing it.</h2>
          <p>See upcoming meetings, revenue, availability, booking links, event types, and integrations from one workspace.</p>
          <ul>
            <li>${I.check}<span>Live calendar conflict protection</span></li>
            <li>${I.check}<span>Paid and free event types</span></li>
            <li>${I.check}<span>Guest questions and meeting preferences</span></li>
            <li>${I.check}<span>Self-service rescheduling and cancellation</span></li>
          </ul>
          <a class="lime-btn marketing-primary" href="/signup">Create your workspace</a>
        </div>
        <figure class="product-screenshot">
          <video class="product-video" aria-label="Orbit scheduling product video" autoplay muted loop playsinline preload="auto" poster="/orbit-dashboard.png">
            <source src="/orbit-launch.mp4" type="video/mp4">
          </video>
        </figure>
      </section>

      <section class="integrations-band">
        <div class="integrations-copy">
          <p class="eyebrow">Fits your workflow</p>
          <h2>Connect Orbit to the tools you already use.</h2>
          <p>Bring calendars, video meetings, CRM, payments, messaging, automation, and browser workflows into one scheduling command center.</p>
          <a class="marketing-inline-link" href="/integrations">View all integrations ${I.chevR}</a>
        </div>
        <div class="tools-showcase">
          <div class="tools-grid">${marketingTools.map(([id, name]) => `<article class="tool-card">${toolLogo(id, name, 'marketing-logo')}<span>${escapeHtml(name)}</span></article>`).join('')}</div>
          <div class="suite-grid">
            <article class="suite-card">${toolLogo('google', 'Google suite', 'suite-logo')}<div><h3>Google suite</h3><p>Connect Google Calendar, Meet, Gmail, and Analytics-ready scheduling flows.</p></div>${I.ext}</article>
            <article class="suite-card">${toolLogo('microsoft', 'Microsoft suite', 'suite-logo')}<div><h3>Microsoft suite</h3><p>Prepare Teams, Outlook, Azure SSO, and Microsoft 365 workflows for teams.</p></div>${I.ext}</article>
          </div>
        </div>
      </section>

      <section class="extension-marketing">
        <div class="extension-visual" aria-label="Orbit browser extension preview">
          <div class="extension-demo-card">
            <div class="extension-demo-head">${logo()}<button>${I.plus} Create</button></div>
            <h3>Event types</h3>
            <label>${I.search}<span>Search event types...</span></label>
            <div class="extension-mini-host">${avatar('Diogo Palma', 38)}<strong>Diogo Palma</strong><span>${I.ext}</span><span>${I.check}</span></div>
            <div class="extension-mini-event">
              <strong>Follow-up Call</strong>
              <small>30 min · One-on-one</small>
              <div><button>${I.cal} Book meeting</button><button>${I.ext} Share availability</button></div>
            </div>
          </div>
        </div>
        <div class="extension-copy">
          <span class="extension-mark">${I.ext}</span>
          <h2>Browser extensions</h2>
          <p>Quickly find and share scheduling links from Gmail, LinkedIn, CRM pages, support inboxes, and anywhere your work already happens.</p>
          <a class="marketing-inline-link" href="/signup">Start with extensions ${I.chevR}</a>
          <ul class="extension-feature-list">
            <li><strong>Browser extensions</strong><span>Share links without opening the dashboard.</span></li>
            <li><strong>Automated workflows</strong><span>Keep booking actions close to email and CRM work.</span></li>
            <li><strong>Routing forms</strong><span>Send guests to the right event type or teammate.</span></li>
            <li><strong>Round robin & collective events</strong><span>Use team scheduling formats from the extension launcher.</span></li>
          </ul>
        </div>
        </section>

      <section class="use-cases">
        <div class="section-heading"><p class="eyebrow">Built around real work</p><h2>One platform, many ways to meet.</h2></div>
        <div class="use-case-grid">
          ${[
            ['Consultants', 'Package discovery, strategy, and implementation sessions with pricing and clear intake questions.'],
            ['Sales teams', 'Make demos easy to book while protecting rep calendars and keeping follow-up consistent.'],
            ['Customer success', 'Offer onboarding, check-ins, and escalation meetings without calendar back-and-forth.'],
            ['Recruiting', 'Coordinate candidate conversations with structured event types and flexible availability.']
          ].map(([title, text]) => `<article><span class="use-case-mark">${I.clock}</span><h3>${title}</h3><p>${text}</p></article>`).join('')}
        </div>
      </section>

      <section class="security-band">
        <div><p class="eyebrow">Designed for trust</p><h2>Your schedule is private by default.</h2></div>
        <p>Signed sessions protect every workspace. Public booking pages expose only what guests need, while sensitive calendar and payment credentials remain server-side and encrypted.</p>
        <a class="ghost-btn marketing-secondary" href="/privacy">Read our privacy approach</a>
      </section>

      <section class="pricing-preview">
        <div class="section-heading"><p class="eyebrow">Start simple</p><h2>A plan for where you are now.</h2><p>Begin free, then add more automation and team coordination as your operation grows.</p></div>
        ${pricingTable()}
      </section>

      <section class="final-cta">
        <p class="eyebrow">Ready when you are</p>
        <h2>Make the next meeting the easiest one to schedule.</h2>
        <p>Create your workspace, connect Google Calendar, and publish your first booking link.</p>
        <div class="marketing-actions"><a class="lime-btn marketing-primary" href="/signup">Sign up for free</a><a class="ghost-btn marketing-secondary" href="/contact">Talk to us</a></div>
      </section>
    </main>`;
}

function catalogDetailPage(kind, item, options = {}) {
  const [slug, title, summary, bullets = []] = item;
  const label = options.label || kind;
  const related = options.related || [];
  return `
    <main class="detail-page">
      <section class="detail-hero">
        <div>
          <p class="eyebrow">${escapeHtml(label)}</p>
          <h1>${escapeHtml(title)}</h1>
          <p>${escapeHtml(summary)}</p>
          <div class="marketing-actions">
            <a class="lime-btn marketing-primary" href="/signup">Start for free</a>
            <a class="ghost-btn marketing-secondary" href="/contact">Talk to us</a>
          </div>
        </div>
        <div class="detail-product-card">
          <span class="detail-mark">${I.check}</span>
          <h2>What Orbit gives you</h2>
          <ul>${bullets.map(point => `<li>${I.check}<span>${escapeHtml(point)}</span></li>`).join('')}</ul>
        </div>
      </section>
      <section class="detail-grid">
        ${[
          ['Setup path', 'Start with a clean workspace, connect your calendar, choose your rules, then publish the booking flow.'],
          ['Operational control', 'Keep the public experience simple while the host workspace handles availability, routing, notifications, and records.'],
          ['Launch readiness', 'Use Orbit checks, settings, and integrations to move from prototype to a customer-ready product.']
        ].map(([heading, text]) => `<article class="detail-card"><h3>${heading}</h3><p>${text}</p></article>`).join('')}
      </section>
      ${related.length ? `<section class="related-links"><h2>Related Orbit pages</h2><div>${related.map(([text, href]) => `<a href="${href}">${escapeHtml(text)} ${I.chevR}</a>`).join('')}</div></section>` : ''}
    </main>`;
}

function integrationCategorySlug(category = '') {
  const map = {
    'google ecosystem': 'google-ecosystem',
    'microsoft ecosystem': 'microsoft-ecosystem',
    calendars: 'calendars',
    calendar: 'calendars',
    'video conferencing': 'video-conferencing',
    video: 'video-conferencing',
    'payment processors': 'payment-processors',
    payments: 'payment-processors',
    'sales & crm': 'sales-crm',
    'recruiting & ats': 'recruiting-ats',
    recruiting: 'recruiting-ats',
    'email messaging': 'email-messaging',
    email: 'email-messaging',
    'api & connectors': 'api-connectors',
    automation: 'api-connectors',
    developer: 'api-connectors',
    analytics: 'analytics',
    'security & compliance': 'security-compliance',
    'extensions & apps': 'extensions-apps',
    extensions: 'extensions-apps',
    ai: 'ai'
  };
  return map[String(category).toLowerCase()] || slugifyClient(category);
}

function integrationCategoryName(slug = '') {
  const found = {
    'google-ecosystem': 'Google ecosystem',
    'microsoft-ecosystem': 'Microsoft ecosystem',
    calendars: 'Calendars',
    'video-conferencing': 'Video conferencing',
    'payment-processors': 'Payment processors',
    'sales-crm': 'Sales & CRM',
    'recruiting-ats': 'Recruiting & ATS',
    'email-messaging': 'Email messaging',
    'embed-orbit': 'Embed Orbit',
    analytics: 'Analytics',
    'api-connectors': 'API & connectors',
    'security-compliance': 'Security & compliance',
    'extensions-apps': 'Extensions & Apps',
    ai: 'AI'
  };
  return found[slug] || slug.replace(/-/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
}

function integrationDetailPage(slug) {
  const byId = integrationCatalog.find(([id]) => id === slug);
  const byName = integrationCatalog.find(([, title]) => slugifyClient(title) === slug);
  const item = byId || byName || integrationCatalog.find(([id]) => id === 'api');
  const [id, title, category, summary] = item;
  const related = integrationCatalog
    .filter(candidate => candidate[2] === category && candidate[0] !== id)
    .slice(0, 4)
    .map(([candidateId, candidateTitle]) => [candidateTitle, `/integrations/${candidateId}`]);
  return `
    <main class="detail-page integration-detail-page">
      <section class="detail-hero">
        <div>
          <p class="eyebrow">${escapeHtml(category)}</p>
          <h1>${escapeHtml(title)} integration</h1>
          <p>${escapeHtml(summary)}</p>
          <div class="marketing-actions">
            <a class="lime-btn marketing-primary" href="/signup">Connect in Orbit</a>
            <a class="ghost-btn marketing-secondary" href="/contact">Request setup help</a>
          </div>
        </div>
        <div class="detail-integration-card">
          ${toolLogo(id, title, 'detail-integration-logo')}
          <h2>${escapeHtml(title)}</h2>
          <p>${escapeHtml(summary)}</p>
          <span class="it-badge info">${escapeHtml(category)}</span>
        </div>
      </section>
      <section class="detail-grid">
        ${[
          ['Connect', 'Add credentials or OAuth setup in Vercel, then authorize the provider from Orbit integrations.'],
          ['Use', 'Attach the integration to event types, booking pages, notifications, routing, or workflow handoffs.'],
          ['Verify', 'Run Orbit connection tests, create a dummy booking, and confirm the expected data or meeting link appears.']
        ].map(([heading, text]) => `<article class="detail-card"><h3>${heading}</h3><p>${text}</p></article>`).join('')}
      </section>
      <section class="related-links"><h2>Related integrations</h2><div>${related.map(([text, href]) => `<a href="${href}">${escapeHtml(text)} ${I.chevR}</a>`).join('')}<a href="/integrations/${integrationCategorySlug(category)}">View ${escapeHtml(category)} ${I.chevR}</a></div></section>
    </main>`;
}

function integrationCategoryPage(slug) {
  const title = integrationCategoryName(slug);
  const categoryGroups = {
    calendars: ['Google ecosystem', 'Microsoft ecosystem', 'Calendars'],
    'video-conferencing': ['Video conferencing'],
    'payment-processors': ['Payment processors'],
    'sales-crm': ['Sales & CRM'],
    'recruiting-ats': ['Recruiting & ATS'],
    'email-messaging': ['Email messaging'],
    analytics: ['Analytics'],
    ai: ['AI'],
    'api-connectors': ['API & connectors', 'Automation'],
    'extensions-apps': ['Extensions & Apps'],
    'security-compliance': ['Security & compliance']
  };
  const categories = categoryGroups[slug] || [title];
  const items = integrationCatalog.filter(([, , category]) => categories.includes(category) || integrationCategorySlug(category) === slug || slugifyClient(category) === slug);
  const shown = items.length ? items : integrationCatalog.slice(0, 12);
  return `
    <main class="integrations-page">
      <section class="integrations-page-hero compact">
        <div>
          <p class="eyebrow">Apps & integrations</p>
          <h1>${escapeHtml(title)}</h1>
          <p>Connect Orbit with the tools in this category and keep scheduling close to the workflows your customers already use.</p>
          <div class="marketing-actions"><a class="lime-btn marketing-primary" href="/signup">Start connecting</a><a class="ghost-btn marketing-secondary" href="/integrations">All integrations</a></div>
        </div>
        <div class="integration-orbit-visual small">${shown.slice(0, 6).map(([id, name]) => `<span>${toolLogo(id, name, 'orbit-node-logo')}</span>`).join('')}</div>
      </section>
      <section class="directory-grid standalone">
        ${shown.map(([id, name, category, text]) => `
          <article class="directory-card" id="${id}">
            ${toolLogo(id, name, 'directory-logo')}
            <small>${escapeHtml(category)}</small>
            <h3>${escapeHtml(name)}</h3>
            <p>${escapeHtml(text)}</p>
            <a href="/integrations/${id}">Learn more ${I.chevR}</a>
          </article>`).join('')}
      </section>
    </main>`;
}

function downloadDetailPage(slug) {
  const extension = browserExtensions.find(item => slug.includes(item.id)) || browserExtensions.find(item => slug.includes('outlook')) || browserExtensions[0];
  const mobile = slug.includes('ios') || slug.includes('android');
  const desktop = slug.includes('windows') || slug.includes('macos');
  const title = desktop ? (slug.includes('windows') ? 'Orbit for Windows' : 'Orbit for macOS') : mobile ? (slug.includes('ios') ? 'Orbit for iOS' : 'Orbit for Android') : extension.name;
  const iconId = slug.includes('windows') ? 'windows' : slug.includes('macos') ? 'macos' : mobile ? (slug.includes('ios') ? 'apple' : 'android') : extension.id;
  const description = desktop
    ? 'Install Orbit as a desktop app today using the existing PWA. It opens in its own window, keeps the workspace focused, and avoids waiting for native installers.'
    : mobile
      ? 'Orbit is installable as a fast PWA today, with native store packaging prepared as the mobile product matures.'
      : escapeHtml(extension.copy);
  const status = desktop
    ? 'PWA desktop install is available now in supported browsers. Native .exe and .dmg packaging can be added after core launch workflows are stable.'
    : mobile
      ? 'PWA install is available now. Native app wrappers should follow after core web workflows are stable.'
      : escapeHtml(extension.status);
  return `
    <main class="detail-page">
      <section class="detail-hero">
        <div>
          <p class="eyebrow">Downloads</p>
          <h1>${escapeHtml(title)}</h1>
          <p>${description}</p>
          <div class="marketing-actions"><a class="lime-btn marketing-primary" href="/signup">Create workspace</a><a class="ghost-btn marketing-secondary" href="/features/browser-extensions">Extension features</a></div>
        </div>
        <div class="detail-product-card">
          ${toolLogo(iconId, title, 'detail-integration-logo')}
          <h2>Launch package</h2>
          <ul>
            <li>${I.check}<span>${desktop ? 'Standalone app window' : 'Quick booking link access'}</span></li>
            <li>${I.check}<span>${desktop ? 'Works from the current web app' : 'Event type shortcuts'}</span></li>
            <li>${I.check}<span>${desktop ? 'Native installer roadmap' : 'Store listing checklist'}</span></li>
          </ul>
        </div>
      </section>
      <section class="detail-grid">
        <article class="detail-card"><h3>Current status</h3><p>${status}</p></article>
        <article class="detail-card"><h3>How to install</h3><p>${desktop ? 'Open Orbit in Chrome or Edge, use the install icon in the address bar, or use the in-app Install Orbit button when available.' : 'Use the browser or store flow for your platform, then pin Orbit to your home screen, dock, or toolbar.'}</p></article>
        <article class="detail-card"><h3>Next production step</h3><p>${desktop ? 'Package signed Windows and macOS installers after onboarding, payments, and email workflows are stable.' : 'Package store assets, privacy disclosures, screenshots, and final manifest settings before public submission.'}</p></article>
      </section>
    </main>`;
}

function integrationsMarketingPage() {
  const heroLogos = [
    ['zoom', 'Zoom'], ['teams', 'Microsoft Teams'], ['salesforce', 'Salesforce'],
    ['zapier', 'Zapier'], ['paypal', 'PayPal'], ['stripe', 'Stripe']
  ];
  const featured = [
    ['claude', 'Claude', 'Use AI-ready scheduling workflows for research, notes, and follow-up preparation.'],
    ['stripe', 'Stripe', 'Collect payments for paid sessions and keep booking revenue visible in Orbit.'],
    ['linkedin', 'LinkedIn', 'Share scheduling links from prospecting, recruiting, and relationship workflows.']
  ];
  const categories = [
    ['All', '/integrations'],
    ['Popular', '#popular'],
    ['Extensions & Apps', '/integrations/extensions-apps'],
    ['Sales & CRM', '/integrations/sales-crm'],
    ['Calendars', '/integrations/calendars'],
    ['Video conferencing', '/integrations/video-conferencing'],
    ['Payments', '/integrations/payment-processors'],
    ['Recruiting & ATS', '/integrations/recruiting-ats'],
    ['Email messaging', '/integrations/email-messaging'],
    ['Analytics', '/integrations/analytics'],
    ['AI', '/integrations/ai'],
    ['API & connectors', '/integrations/api-connectors']
  ];
  const cards = integrationCatalog;
  return `
    <main class="integrations-page">
      <section class="integrations-page-hero">
        <div>
          <p class="eyebrow">Apps & integrations</p>
          <h1>Connect Orbit, boost productivity</h1>
          <p>Smart scheduling automation works best when it lives beside your calendar, CRM, inbox, payment tools, browser, and video meeting stack.</p>
          <div class="marketing-actions"><a class="lime-btn marketing-primary" href="/signup">Get started for free</a><a class="ghost-btn marketing-secondary" href="#sales-and-crm">Browse integrations</a></div>
        </div>
        <div class="integration-orbit-visual" aria-label="Orbit integration ecosystem">
          <div class="orbit-hub">${logo()}</div>
          ${heroLogos.map(([id, name], index) => `<span class="orbit-node node-${index + 1}">${toolLogo(id, name, 'orbit-node-logo')}</span>`).join('')}
        </div>
      </section>

      <section class="featured-integrations" id="popular">
        ${featured.map(([id, title, text]) => `
          <article class="featured-integration-card">
            <div>${toolLogo(id, title, 'featured-logo')}</div>
            <p class="eyebrow">Featured</p>
            <h2>${title}</h2>
            <p>${text}</p>
            <a class="marketing-inline-link" href="/integrations/${id}">Learn more ${I.chevR}</a>
          </article>`).join('')}
      </section>

      <section class="integration-directory" id="all">
        <aside class="integration-category-list">
          <h2>Categories</h2>
          ${categories.map(([label, href]) => `<a href="${href}">${label}</a>`).join('')}
        </aside>
        <div>
          <div class="integration-search-row">
            <label class="integration-search">${I.search}<input placeholder="Search for an integration" aria-label="Search integrations"></label>
            <span>Viewing: ${cards.length} integrations</span>
          </div>
          <div class="directory-section-label" id="sales-and-crm">Integration directory</div>
          <div class="directory-grid">
            ${cards.map(([id, title, category, text]) => `
              <article class="directory-card" id="${slugifyClient(title)}">
                ${toolLogo(id, title, 'directory-logo')}
                <small>${category}</small>
                <h3>${title}</h3>
                <p>${text}</p>
                <a href="/integrations/${id}">Learn more ${I.chevR}</a>
              </article>`).join('')}
          </div>
        </div>
      </section>
    </main>`;
}

function authMarketing(mode) {
  const signup = mode === 'signup';
  const error = new URLSearchParams(location.search).get('error');
  const authErrorMessages = {
    account_not_found: 'We could not find an Orbit account for that Google address. Create your account below.',
    google_login_expired: 'Google login expired before Orbit could verify it. Please try again.',
    google_login_setup: 'Google login is not fully configured for this Orbit environment.',
    google_login_schema: 'Orbit login is waiting for a database migration to be applied.',
    google_login_failed: 'Google login could not be completed. Please try again.'
  };
  const reason = new URLSearchParams(location.search).get('reason');
  const errorMessage = [authErrorMessages[error] || '', reason ? `Details: ${reason}` : ''].filter(Boolean).join(' ');
  return `
    <main class="signup-page">
      <section class="signup-story">
        <a class="marketing-brand" href="/">${logo()}</a>
        <div>
          <p class="eyebrow">${signup ? 'Start free' : 'Welcome back'}</p>
          <h1>${signup ? 'Create a scheduling workspace that feels like yours.' : 'Return to your Orbit workspace.'}</h1>
          <p>${signup ? 'Choose your preferred secure sign-up method, then Orbit guides you through your profile, availability, calendar, and first event types.' : 'Use Google to return securely to your Orbit workspace.'}</p>
        </div>
        <ol class="signup-steps">
          <li><span>1</span><div><strong>${signup ? 'Choose how to sign in' : 'Continue with Google'}</strong><small>${signup ? 'Google, Microsoft, Apple, or email.' : 'Use the Google account connected to your workspace.'}</small></div></li>
          <li><span>2</span><div><strong>Set your availability</strong><small>Choose working hours, buffers, and booking rules.</small></div></li>
          <li><span>3</span><div><strong>Share your booking link</strong><small>Start accepting meetings in a few minutes.</small></div></li>
        </ol>
      </section>
      <section class="signup-action">
        <div class="signup-panel">
          <h2>${signup ? 'Create your free account' : 'Log in to Orbit'}</h2>
          <p>${signup ? 'No credit card required. Choose the method that suits you.' : 'Continue with the Google account connected to your Orbit workspace.'}</p>
          ${errorMessage ? `<p class="auth-error">${errorMessage}</p>` : ''}
          <div class="social-auth-grid">
            <button class="provider-auth-button google-auth-primary" data-action="google-login" data-auth-intent="${mode}">${toolLogo('google', 'Google', 'provider-mark')}Continue with Google</button>
            <button class="provider-auth-button" data-action="oauth-login" data-provider="azure" data-auth-intent="${mode}">${toolLogo('microsoft', 'Microsoft', 'provider-mark')}Microsoft</button>
            <button class="provider-auth-button" data-action="oauth-login" data-provider="apple" data-auth-intent="${mode}">${toolLogo('apple', 'Apple', 'provider-mark')}Apple</button>
          </div>
          <div class="auth-divider" data-email-only><span>or continue with email</span></div>
          <form class="email-auth-form" data-email-auth="${mode}">
            ${signup ? '<label>Full name<input class="form-input" name="name" autocomplete="name" required placeholder="Your name"></label>' : ''}
            <label>Email<input class="form-input" name="email" type="email" autocomplete="email" required placeholder="you@company.com"></label>
            <label>Password<input class="form-input" name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="8" required placeholder="At least 8 characters"></label>
            <button class="lime-btn auth-submit" type="submit">${signup ? 'Create account' : 'Log in'}</button>
          </form>
          <button class="auth-text-button" data-action="magic-link" data-auth-intent="${mode}">Email me a magic link instead</button>
          ${signup ? '' : '<a class="auth-text-link" href="/forgot-password">Forgot your password?</a>'}
          ${signup ? '' : '<button class="auth-text-button" data-action="sso-login">Log in with company SSO</button>'}
          <p class="auth-feedback" data-auth-feedback></p>
          <p class="auth-legal">${signup ? 'By signing up, you agree to the' : 'By continuing, you agree to the'} <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p>
          <p class="auth-switch">${signup ? 'Already have an account?' : 'New to Orbit?'} <a href="/${signup ? 'login' : 'signup'}">${signup ? 'Log in' : 'Sign up free'}</a></p>
        </div>
      </section>
    </main>`;
}

function recoveryMarketing(mode) {
  const reset = mode === 'reset-password';
  return `
    <main class="signup-page auth-compact-page">
      <section class="signup-story">
        <a class="marketing-brand" href="/">${logo()}</a>
        <div><p class="eyebrow">Account recovery</p><h1>${reset ? 'Choose a new password.' : 'Get back into your workspace.'}</h1><p>${reset ? 'Use a strong password that you do not use elsewhere.' : 'We will send a secure recovery link if an Orbit account exists for that email.'}</p></div>
      </section>
      <section class="signup-action">
        <div class="signup-panel">
          <h2>${reset ? 'Reset password' : 'Forgot password'}</h2>
          <form data-recovery-form="${reset ? 'reset' : 'request'}" class="email-auth-form">
            ${reset
              ? '<label>New password<input class="form-input" name="password" type="password" minlength="8" autocomplete="new-password" required></label>'
              : '<label>Email<input class="form-input" name="email" type="email" autocomplete="email" required placeholder="you@company.com"></label>'}
            <button class="lime-btn auth-submit" type="submit">${reset ? 'Update password' : 'Send recovery link'}</button>
          </form>
          <p class="auth-feedback" data-auth-feedback></p>
          <p class="auth-switch"><a href="/login">Return to login</a></p>
        </div>
      </section>
    </main>`;
}

function authCompleteMarketing() {
  return `<main class="auth-complete"><div class="signup-panel"><div class="auth-spinner"></div><h2>Completing secure sign-in</h2><p data-auth-feedback>Please keep this page open for a moment.</p></div></main>`;
}

function marketing(route = 'landing') {
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
  const pages = {
    features: {
      title: 'Scheduling features that feel calm under pressure',
      sub: 'Orbit combines booking pages, event types, availability rules, calendar sync, and guest workflows.',
      sections: [
        ['Event types', 'Create paid or free meeting types with custom duration, location, colors, questions, and booking rules.'],
        ['Availability', 'Weekly hours, buffers, minimum notice, date overrides, and daily booking limits.'],
        ['Guest controls', 'Guests can confirm, reschedule, or cancel when your workspace policy allows it.']
      ]
    },
    solutions: {
      title: 'Built for people who live by their calendar',
      sub: 'Use Orbit for consulting, sales, customer success, recruiting, education, and professional services.',
      sections: [
        ['Consultants', 'Package strategy sessions, implementation calls, and discovery conversations.'],
        ['Teams', 'Prepare for collective and round-robin scheduling as your workspace grows.'],
        ['Revenue workflows', 'Collect payment intent, keep meeting details together, and reduce back-and-forth.']
      ]
    },
    resources: {
      title: 'Resources',
      sub: 'Guides, launch notes, and practical scheduling playbooks for Orbit customers.',
      sections: [
        ['Getting started', 'Connect Google, create event types, set availability, and publish your booking link.'],
        ['Scheduling rules', 'Use buffers, notice windows, and date overrides to protect focus time.'],
        ['Launch checklist', 'Set domain, email sender, Stripe, support, privacy, and analytics before inviting customers.']
      ]
    },
    pricing: {
      title: 'Simple pricing for every stage',
      sub: 'Start lean, then add advanced scheduling and team operations when the business needs them.',
      sections: [
        ['Free', 'One user, core booking page, Google Calendar, and basic event types.'],
        ['Pro - $10/seat', 'Unlimited event types, branded pages, reminders, payments, and advanced availability.'],
        ['Teams - $16/seat', 'Team scheduling, shared pages, roles, routing, and workspace controls.']
      ]
    },
    contact: {
      title: 'Contact Orbit',
      sub: 'Talk to us about support, sales, onboarding, or product feedback.',
      sections: [
        ['Support', 'Email support@orbit.app for account and booking issues.'],
        ['Sales', 'Use Orbit to run paid consultations, demos, and team scheduling.'],
        ['Security', 'Report sensitive issues privately so we can respond quickly.']
      ]
    },
    terms: {
      title: 'Terms of Service',
      sub: 'Use Orbit responsibly, keep account access secure, and respect guest data.',
      sections: [
        ['Accounts', 'You are responsible for the activity in your workspace and for keeping credentials private.'],
        ['Bookings', 'Hosts define availability, pricing, cancellation policies, and guest-facing booking details.'],
        ['Service changes', 'Orbit may improve or change features as the product develops.']
      ]
    },
    privacy: {
      title: 'Privacy Policy',
      sub: 'Orbit stores the information needed to schedule, manage, and communicate about meetings.',
      sections: [
        ['Data we process', 'Profile, booking, customer, calendar, email, and payment-related configuration data.'],
        ['How data is used', 'To provide scheduling, prevent conflicts, send notifications, and improve reliability.'],
        ['Your choices', 'You can disconnect integrations, update profile data, and request account deletion.']
      ]
    }
  };
  if (route === 'login' || route === 'signup') {
    app.innerHTML = `<div class="marketing auth-marketing">${authMarketing(route)}</div>`;
    bind();
    return;
  }
  if (route === 'forgot-password' || route === 'reset-password') {
    app.innerHTML = `<div class="marketing auth-marketing">${recoveryMarketing(route)}</div>`;
    bind();
    if (route === 'reset-password') completeAuthRedirect({ stayOnPage: true });
    return;
  }
  if (route === 'auth') {
    app.innerHTML = `<div class="marketing auth-marketing">${authCompleteMarketing()}</div>`;
    completeAuthRedirect();
    return;
  }
  if (route === 'landing') {
    app.innerHTML = `<div class="marketing">${marketingNav()}${landingPage()}${marketingFooter()}</div>`;
    startMarketingVideos();
    return;
  }
  if (route === 'features' && detailSlug) {
    const item = featureCatalog.find(([slug]) => slug === detailSlug) || featureCatalog[0];
    app.innerHTML = `<div class="marketing">${marketingNav()}${catalogDetailPage('feature', item, {
      eyebrow: 'Product feature',
      related: featureCatalog.filter(([slug]) => slug !== item[0]).slice(0, 4).map(([slug, title]) => [title, `/features/${slug}`])
    })}${marketingFooter()}</div>`;
    startMarketingVideos();
    return;
  }
  if (route === 'solutions' && detailSlug) {
    const item = solutionCatalog.find(([slug]) => slug === detailSlug) || solutionCatalog[0];
    app.innerHTML = `<div class="marketing">${marketingNav()}${catalogDetailPage('solution', item, {
      eyebrow: 'Solution',
      related: solutionCatalog.filter(([slug]) => slug !== item[0]).slice(0, 4).map(([slug, title]) => [title, `/solutions/${slug}`])
    })}${marketingFooter()}</div>`;
    startMarketingVideos();
    return;
  }
  if (route === 'resources' && detailSlug) {
    const item = resourceCatalog.find(([slug]) => slug === detailSlug) || resourceCatalog[0];
    app.innerHTML = `<div class="marketing">${marketingNav()}${catalogDetailPage('resource', item, {
      eyebrow: 'Resource',
      related: resourceCatalog.filter(([slug]) => slug !== item[0]).slice(0, 4).map(([slug, title]) => [title, `/resources/${slug}`])
    })}${marketingFooter()}</div>`;
    startMarketingVideos();
    return;
  }
  if (route === 'company') {
    const item = companyCatalog.find(([slug]) => slug === detailSlug) || ['company', 'Company', 'Orbit is being built as a focused scheduling company for modern service teams.', ['Product-led scheduling', 'Reliable customer support', 'Privacy-first operations']];
    app.innerHTML = `<div class="marketing">${marketingNav()}${catalogDetailPage('company', item, {
      eyebrow: 'Company',
      related: companyCatalog.filter(([slug]) => slug !== item[0]).slice(0, 4).map(([slug, title]) => [title, `/company/${slug}`])
    })}${marketingFooter()}</div>`;
    startMarketingVideos();
    return;
  }
  if (route === 'downloads') {
    app.innerHTML = `<div class="marketing">${marketingNav()}${downloadDetailPage(detailSlug || 'chrome-extension')}${marketingFooter()}</div>`;
    startMarketingVideos();
    return;
  }
  if (route === 'integrations') {
    const categorySlugs = new Set(['google-ecosystem', 'microsoft-ecosystem', 'calendars', 'video-conferencing', 'payment-processors', 'sales-crm', 'recruiting-ats', 'email-messaging', 'embed-orbit', 'analytics', 'api-connectors', 'security-compliance', 'extensions-apps', 'ai']);
    const content = detailSlug
      ? (categorySlugs.has(detailSlug) ? integrationCategoryPage(detailSlug) : integrationDetailPage(detailSlug))
      : integrationsMarketingPage();
    app.innerHTML = `<div class="marketing">${marketingNav()}${content}${marketingFooter()}</div>`;
    startMarketingVideos();
    return;
  }
  const content = pages[route] || pages.features;
  app.innerHTML = `
    <div class="marketing">
      ${marketingNav()}
      <main>
        <section class="marketing-hero">
          <div>
            <p class="eyebrow">Scheduling operations</p>
            <h1>${content.title}</h1>
            <p>${content.sub}</p>
            <div class="marketing-actions"><a class="lime-btn head-btn" href="/signup">${content.cta || 'Get started'}</a><a class="ghost-btn head-btn" href="/features">Explore features</a></div>
          </div>
          <div class="marketing-product card">
            <div class="mini-window-bar"><span></span><span></span><span></span></div>
            <div class="marketing-metric"><strong>12</strong><span>meetings protected this week</span></div>
            <div class="marketing-slots"><span></span><span></span><span></span><span></span><span></span><span></span></div>
            <div class="marketing-booking"><b>Strategy Session</b><small>Google Calendar synced - Email sent</small></div>
          </div>
        </section>
        <section class="marketing-section">
          ${content.sections.map(([title, text]) => `<article class="marketing-card card"><h2>${title}</h2><p>${text}</p></article>`).join('')}
        </section>
        ${route === 'pricing' ? pricingTable() : ''}
        ${route === 'contact' ? contactForm() : ''}
      </main>
      ${marketingFooter()}
    </div>`;
  const contact = $('#contactForm');
  if (contact) contact.onsubmit = submitContactForm;
  startMarketingVideos();
}

function startMarketingVideos() {
  document.querySelectorAll('video[autoplay]').forEach(video => {
    video.muted = true;
    video.playsInline = true;
    video.load?.();
    video.play?.().catch(() => {});
  });
}

async function submitContactForm(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const result = $('#contactResult');
  result.hidden = true;
  try {
    const fd = new FormData(form);
    const response = await withBusy(e.submitter, 'Submitting...', () => api('/api/support/contact', {
      method: 'POST',
      body: Object.fromEntries(fd.entries())
    }));
    result.textContent = response.message || 'Request sent.';
    result.hidden = false;
    form.reset();
  } catch (error) {
    result.textContent = error.message;
    result.hidden = false;
  }
}

function pricingTable() {
  return `<section class="pricing-grid">
    ${[
      ['Free', '$0', 'Core scheduling for one person'],
      ['Pro', '$10', 'Advanced controls for professionals'],
      ['Teams', '$16', 'Shared scheduling for growing teams']
    ].map(([name, price, sub]) => `<div class="card price-card"><h3>${name}</h3><strong>${price}</strong><p>${sub}</p><a class="lime-btn head-btn" href="/signup">Start</a></div>`).join('')}
  </section>`;
}

function contactForm() {
  return `<form id="contactForm" class="card contact-panel"><h2>Send a message</h2><p class="muted-p">Send support, sales, onboarding, or security questions to the Orbit team.</p><div class="form-2"><input class="form-input" name="name" placeholder="Name" required><input class="form-input" name="email" type="email" placeholder="Email" required></div><select class="form-select" name="topic"><option>Support</option><option>Sales</option><option>Onboarding</option><option>Security</option><option>Product feedback</option></select><textarea class="form-textarea" name="message" placeholder="How can we help?" required></textarea><button class="lime-btn head-btn">Submit request</button><p class="contact-result" id="contactResult" hidden></p></form>`;
}

function onboarding() {
  const timezones = ['Europe/Lisbon','America/Los_Angeles','America/New_York','Europe/London','Europe/Paris','UTC'];
  const weekdays = [1, 2, 3, 4, 5];
  const enabledDays = new Set((state.availability.weekly || []).filter(w => w.enabled).map(w => Number(w.day)));
  const firstRange = state.availability.weekly.find(w => w.enabled)?.ranges?.[0] || ['09:00', '17:00'];
  shell(`
    <div class="booking-page">
      <div class="page" style="max-width:1120px;margin:0 auto">
        <header class="page-top">
          <div>
            <h1 class="page-title">Set up your workspace</h1>
            <p class="page-sub">A quick pass so your booking page feels like yours before guests see it.</p>
          </div>
          <button class="auth-card${state.user.googleCalendarConnected ? ' connected' : ''}" data-action="connect-calendar">
            <span class="dot"></span> ${state.user.googleCalendarConnected ? 'Google Calendar connected' : 'Connect Google Calendar'}
          </button>
        </header>
        <form id="onboardingForm" class="grid-2 av-grid">
          <section class="card av-card form-stack">
            <div class="card-head"><h3>Profile</h3><span class="muted-tag">Step 1</span></div>
            <label>Name<input class="form-input" name="name" required value="${escapeHtml(state.user.name)}"></label>
            <label>Title<input class="form-input" name="title" value="${escapeHtml(state.user.title || '')}" placeholder="Consultant, Coach, Founder"></label>
            <label>Booking link<input class="form-input" name="slug" required value="${escapeHtml(state.user.slug)}"></label>
            <label>Timezone<select class="form-select" name="timezone">${timezones.map(t => `<option>${t}</option>`).join('')}</select></label>
          </section>
          <section class="av-side">
            <div class="card av-buffer form-stack">
              <div class="card-head"><h3>Availability</h3><span class="muted-tag">Step 2</span></div>
              <div class="filter-chips">
                ${weekdays.map(day => `<button type="button" class="chip${enabledDays.has(day) ? ' active' : ''}" data-onboard-day="${day}">${dayNames[day].slice(0, 3)}</button>`).join('')}
              </div>
              <div class="form-2">
                <label>Start<input class="form-input" name="start" type="time" value="${firstRange[0]}"></label>
                <label>End<input class="form-input" name="end" type="time" value="${firstRange[1]}"></label>
              </div>
              <div class="form-2">
                <label>Buffer<input class="form-input" name="bufferBefore" type="number" min="0" value="${state.availability.rules.bufferBefore}"></label>
                <label>Notice hours<input class="form-input" name="minimumNoticeHours" type="number" min="0" value="${state.availability.rules.minimumNoticeHours}"></label>
              </div>
            </div>
            <div class="card mini-card">
              <div class="card-head"><h3>Starter event types</h3><span class="muted-tag">Step 3</span></div>
              <div class="mini-list">
                ${state.eventTypes.slice(0, 3).map(e => `
                  <label class="ev-row" style="cursor:pointer">
                    ${eventIcon(e.color)}
                    <div class="ev-row-txt"><div class="ev-name">${escapeHtml(displayEventName(e))}</div><div class="ev-sub">${e.duration} min · ${money(e.price)}</div></div>
                    <input type="checkbox" name="eventTypes" value="${e.slug}" ${e.active ? 'checked' : ''}>
                  </label>`).join('')}
              </div>
              <div class="onboarding-submit-row">
                <button type="submit" class="lime-btn onboarding-finish">${I.check}<span>Finish setup</span></button>
              </div>
            </div>
          </section>
        </form>
      </div>
    </div>`);
  $('[name="timezone"]').value = state.user.timezone || state.availability.timezone;
}

async function guestManage(selectedDate = '') {
  const params = new URLSearchParams(location.search);
  const bookingId = params.get('booking');
  const token = params.get('token');
  if (!bookingId || !token) return false;
  const { booking, eventType, settings } = await api(`/api/public/${state.user.slug}/bookings/${bookingId}?token=${encodeURIComponent(token)}`);
  const date = selectedDate || booking.date;
  const { slots } = await api(`/api/public/${state.user.slug}/slots?eventTypeId=${booking.eventTypeId}&date=${date}`);
  const prefs = settings?.preferences || {};
  shell(`
    <div class="booking-page">
      <div class="booking-shell manage-shell">
        <section class="identity">
          ${logo()}
          <div class="profile-row"><div class="profile-pic">${userAvatar(62)}</div><div><div class="profile-name">${escapeHtml(state.user.name)}</div><div class="profile-title">${escapeHtml(state.user.title || '')}</div></div></div>
          <h1 class="event-title">Manage booking</h1>
          <p class="event-desc">${escapeHtml(displayEventName(eventType))} ${t('with')} ${escapeHtml(state.user.name)}</p>
          <div class="event-meta"><span>${I.clock} ${eventType?.duration || 30} min</span><span>${fmtDate(booking.date)} at ${fmtTime(booking.time)}</span><span>${booking.status}</span></div>
        </section>
        <section class="scheduler">
          <div class="sched-head"><h2>Reschedule or cancel</h2></div>
          ${prefs.allowGuestReschedule ? `
            <label class="field-label">New date</label>
            <input class="form-input" id="manageDate" type="date" value="${date}">
            <div class="slots-title">${fmtDateLong(date)}</div>
            <div class="slots">${slots.length ? slots.map(s => `<button class="slot" data-manage-time="${s}">${fmtTime(s)}</button>`).join('') : '<p class="muted-p">No slots available for this day.</p>'}</div>
            <button class="lime-btn confirm-btn" id="rescheduleBooking" disabled>Reschedule booking</button>
          ` : '<p class="muted-p">This host has disabled guest rescheduling.</p>'}
          ${prefs.allowGuestCancel ? `<button class="ghost-btn confirm-btn danger" id="cancelBooking">Cancel booking</button>` : '<p class="muted-p">This host has disabled guest cancellation.</p>'}
        </section>
      </div>
    </div>`);
  let selectedTime = '';
  $('#manageDate')?.addEventListener('change', e => guestManage(e.target.value));
  document.querySelectorAll('[data-manage-time]').forEach(b => b.onclick = () => {
    selectedTime = b.dataset.manageTime;
    document.querySelectorAll('[data-manage-time]').forEach(x => x.classList.remove('selected'));
    b.classList.add('selected');
    $('#rescheduleBooking').disabled = false;
  });
  $('#rescheduleBooking')?.addEventListener('click', async () => {
    await api(`/api/public/${state.user.slug}/bookings/${booking.id}?token=${encodeURIComponent(token)}`, { method: 'PATCH', body: { action: 'reschedule', date, time: selectedTime } });
    toast('Booking rescheduled');
    history.replaceState(null, '', `/${state.user.slug}`);
    location.reload();
  });
  $('#cancelBooking')?.addEventListener('click', async () => {
    await api(`/api/public/${state.user.slug}/bookings/${booking.id}?token=${encodeURIComponent(token)}`, { method: 'PATCH', body: { action: 'cancel' } });
    toast('Booking canceled');
    history.replaceState(null, '', `/${state.user.slug}`);
    location.reload();
  });
  return true;
}

function eventQuestionFields(ev) {
  const questions = ev.questions?.length ? ev.questions : ['What would you like to focus on?', 'Anything else we should know?'];
  return questions.map((question, index) => `
    <label>
      <span class="field-label">${escapeHtml(displayQuestion(question))}</span>
      ${index === 0
        ? `<input class="form-input" name="question_${index}" data-question="${escapeHtml(question)}" value="${index === 0 ? 'Project planning' : ''}">`
        : `<textarea class="form-textarea" name="question_${index}" data-question="${escapeHtml(question)}">${index === 1 ? 'Looking forward to the call.' : ''}</textarea>`}
    </label>
  `).join('');
}

function collectBookingAnswers(fd, ev) {
  const questions = ev.questions?.length ? ev.questions : ['What would you like to focus on?', 'Anything else we should know?'];
  const responses = questions.map((question, index) => ({
    question,
    answer: String(fd.get(`question_${index}`) || '').trim()
  }));
  return {
    responses,
    focus: responses[0]?.answer || '',
    notes: responses[1]?.answer || '',
    phone: fd.get('phone') || '',
    linkedinUrl: fd.get('linkedinUrl') || ''
  };
}

async function guest(eventTypeId, selectedDate = '', selectedTime = '') {
  if (await guestManage()) return;
  const guestEventTypes = state.eventTypes || [];
  const ev = guestEventTypes.find(e => e.id === eventTypeId) || guestEventTypes.find(e => e.active) || guestEventTypes[0];
  if (!ev) {
    shell(`<div class="empty-state"><h2>No event types yet</h2><p class="muted-p">Create an event type before previewing your guest page.</p><button class="lime-btn" data-nav="events">${I.plus} New event type</button></div>`);
    bind();
    return;
  }
  const bookingWindowDays = Number(state.settings?.preferences?.bookingWindowDays || 28);
  const prefs = state.settings?.preferences || {};
  const branding = state.settings?.branding || {};
  selectedDate ||= new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const slotUrl = isPublicBookingPage
    ? `/api/public/${state.user.slug}/slots?eventTypeId=${ev.id}&date=${selectedDate}`
    : `/api/slots?eventTypeId=${ev.id}&date=${selectedDate}`;
  const { slots } = await api(slotUrl);
  selectedTime ||= slots[0] || '';
  const meetingMethods = ['Orbit Video','Google Meet','Zoom','Microsoft Teams'];
  const selectedMethod = meetingMethods.includes(prefs.defaultMeetingMethod) ? prefs.defaultMeetingMethod : ev.location;
  const dates = Array.from({ length: bookingWindowDays }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + 1 + i);
    return d.toISOString().slice(0, 10);
  });
  shell(`
    <div class="booking-page">
      <div class="booking-shell">
        <section class="identity">
          <div class="logo">
            <svg class="logo-mark" viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="11" stroke="var(--lime)" stroke-width="2.4" opacity="0.55"></circle><circle cx="16" cy="16" r="4.5" fill="var(--lime)"></circle><circle cx="27" cy="11" r="2.6" fill="var(--lime)"></circle></svg>
            <div class="logo-word">Orbit</div>
          </div>
          <div class="profile-row"><div class="profile-pic">${userAvatar(62)}</div><div><div class="profile-name">${escapeHtml(state.user.name)}</div><div class="profile-title">${escapeHtml(state.user.title || '')}</div></div></div>
          <label class="field-label">Event type</label>
          <select id="guestEvent" class="form-select">${guestEventTypes.map(e => `<option value="${e.id}">${escapeHtml(displayEventName(e))} · ${money(e.price)}</option>`).join('')}</select>
          <h1 class="event-title">${escapeHtml(displayEventName(ev))}</h1>
          <div class="event-meta"><span>${I.clock} ${ev.duration} min</span><span class="price">${money(ev.price)}</span><span>${I.video} ${ev.location}</span></div>
          <p class="event-desc">${escapeHtml(displayEventDescription(ev))}</p>
          ${state.user.welcomeMessage ? `<p class="event-desc">${escapeHtml(state.user.welcomeMessage)}</p>` : ''}
          ${branding.publicIntro ? `<p class="event-desc">${escapeHtml(branding.publicIntro)}</p>` : ''}
          <div class="included">
            <h4>Included</h4>
            <ul>
              <li><span class="check">${I.check}</span> Calendar invite with reschedule and cancellation options</li>
              <li><span class="check">${I.check}</span> Automatic reminders and video meeting link</li>
              <li><span class="check">${I.check}</span> Secure mock payment for paid appointments</li>
            </ul>
          </div>
        </section>
        <section class="scheduler">
          <div class="sched-head"><h2>Select a date & time</h2></div>
          <label class="field-label">Time zone</label>
          <select class="tz-select" id="guestTz"><option>${state.availability.timezone}</option><option>America/New_York</option><option>America/Los_Angeles</option><option>Europe/London</option></select>
          <div class="cal">
            <div class="cal-head"><div class="cal-title">June 2026</div></div>
            <div class="cal-grid">
              ${['SUN','MON','TUE','WED','THU','FRI','SAT'].map(d => `<div class="cal-dow">${d}</div>`).join('')}
              ${dates.map(d => `<button class="cal-day avail${d === selectedDate ? ' selected' : ''}" data-guest-date="${d}">${new Date(`${d}T00:00:00`).getDate()}</button>`).join('')}
            </div>
          </div>
          <div class="slots-title">${fmtDateLong(selectedDate)}</div>
          <div class="slots">${slots.length ? slots.map(s => `<button class="slot${s === selectedTime ? ' selected' : ''}" data-guest-time="${s}">${fmtTime(s)}</button>`).join('') : '<p class="muted-p">No slots available for this day.</p>'}</div>
          <div class="divider"></div>
          <form id="bookingForm" class="form-grid">
            <div class="form-head"><span class="badge">${I.home}</span><h3>Your information</h3></div>
            <div class="row-2"><label><span class="field-label">Full name</span><input class="form-input" name="inviteeName" required value="Alex Morgan"></label><label><span class="field-label">Email</span><input class="form-input" name="inviteeEmail" type="email" required value="alex@example.com"></label></div>
            ${prefs.collectPhoneNumber ? `<label><span class="field-label">Phone number</span><input class="form-input" name="phone" placeholder="+1 555 000 0000"></label>` : ''}
            <label><span class="field-label">LinkedIn profile <small>(optional)</small></span><input class="form-input" name="linkedinUrl" type="url" placeholder="https://www.linkedin.com/in/your-profile"></label>
            ${eventQuestionFields(ev)}
            <div>
              <label class="field-label">How would you like to meet?</label>
              <div class="meet-opts">${meetingMethods.map(m => `<button type="button" class="meet${m === selectedMethod ? ' selected' : ''}" data-meet="${m}"><span class="ico" style="background:${platformColor(m)}">${platformTag(m)}</span>${m}</button>`).join('')}</div>
            </div>
            <div class="summary"><div class="summary-line"><span>${escapeHtml(displayEventName(ev))}</span><strong>${money(ev.price)}</strong></div><div class="summary-line"><span>${fmtDate(selectedDate)} · ${selectedTime ? fmtTime(selectedTime) : t('No time selected')}</span><span>${ev.duration} min</span></div></div>
            <button class="lime lime-btn confirm-btn" ${selectedTime ? '' : 'disabled'}>Confirm booking</button>
            <div class="confirm-note">We'll send a calendar invite with reschedule and cancellation options.</div>
          </form>
        </section>
      </div>
    </div>`);
  $('#guestEvent').value = ev.id;
  $('#guestEvent').onchange = e => {
    sessionStorage.setItem('orbit_create_event_id', e.target.value);
    guest(e.target.value, selectedDate);
  };
  document.querySelectorAll('[data-guest-date]').forEach(b => b.onclick = () => guest(ev.id, b.dataset.guestDate));
  document.querySelectorAll('[data-guest-time]').forEach(b => b.onclick = () => {
    selectedTime = b.dataset.guestTime;
    document.querySelectorAll('[data-guest-time]').forEach(x => x.classList.remove('selected'));
    b.classList.add('selected');
    const confirm = $('#bookingForm .confirm-btn');
    if (confirm) confirm.disabled = false;
  });
  document.querySelectorAll('[data-meet]').forEach(b => b.onclick = () => {
    document.querySelectorAll('[data-meet]').forEach(x => x.classList.remove('selected'));
    b.classList.add('selected');
  });
  $('#bookingForm').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const bookingUrl = isPublicBookingPage ? `/api/public/${state.user.slug}/bookings` : '/api/bookings';
    const result = await withBusy(e.submitter, 'Confirming...', () => api(bookingUrl, { method: 'POST', body: {
        eventTypeId: ev.id,
        date: selectedDate,
        time: selectedTime,
        inviteeName: fd.get('inviteeName'),
        inviteeEmail: fd.get('inviteeEmail'),
        meetingMethod: $('[data-meet].selected').dataset.meet,
        answers: collectBookingAnswers(fd, ev)
      }}));
    state = result.state;
    if (result.checkoutUrl) {
      toast('Opening secure checkout');
      window.location.href = result.checkoutUrl;
      return;
    }
    toast('Booking confirmed');
    modal = `<div class="modal-backdrop"><div class="modal confirmation"><div class="conf-check">${I.check}</div><h2 class="conf-h">${t('Booking confirmed')}</h2><p class="conf-sub">${t('A calendar invite is on its way to')} <b>${fd.get('inviteeEmail')}</b> ${t('with the meeting link and options to reschedule or cancel.')}</p><button class="lime-btn head-btn" data-close-modal>Done</button></div></div>`;
    guest(ev.id, selectedDate);
  };
}

function mountModalOverlay() {
  app.querySelector(':scope > .modal-backdrop')?.remove();
  app.insertAdjacentHTML('beforeend', modal);
  document.querySelectorAll('.create-popover-backdrop').forEach(element => { element.hidden = true; });
  localizeDom(app);
  bind();
}

function openEventModal(id, draft = null, options = {}) {
  const ev = state.eventTypes.find(e => e.id === id) || draft || { name: '', slug: '', duration: 30, price: 0, location: state.settings?.preferences?.defaultMeetingMethod || 'Google Meet', color: '#c5f53c', active: true, description: '', questions: [], eventFormat: 'one-on-one', capacity: 1 };
  const routing = state.team?.eventRouting?.[ev.id] || { mode: 'individual', memberIds: [state.user.id] };
  const members = state.team?.members?.filter(member => member.active) || [];
  const format = ev.eventFormat || (routing.mode === 'round-robin' ? 'round-robin' : 'one-on-one');
  const formatFilter = options.formatFilter || '';
  const filteredMode = formatFilter === 'round-robin' ? 'round-robin' : formatFilter === 'collective' ? 'collective' : formatFilter === 'group' ? 'group' : 'individual';
  modal = `
    <div class="modal-backdrop${options.fromCreate ? ' create-event-backdrop' : ''}">
      <div class="modal event-modal${options.fromCreate ? ' create-event-drawer' : ''}" data-stop-propagation>
        <h2>${id ? 'Edit' : 'New'} event type</h2>
        <form id="eventForm" data-id="${id || ''}" data-format-filter="${formatFilter}" class="form-stack">
          ${id ? '' : `
            <section class="event-template-section">
              <div class="modal-subhead"><strong>Start from a template</strong><span>Choose a proven format or write your own from scratch.</span></div>
              <div class="event-template-grid">
                ${eventTemplates.map(template => {
                  const templateFormat = template.id === 'custom' && formatFilter ? formatFilter : template.format;
                  const disabled = Boolean(formatFilter && templateFormat !== formatFilter);
                  return `<button type="button" class="event-template-card${template.id === 'custom' && !disabled ? ' selected' : ''}${disabled ? ' format-disabled' : ''}" data-event-template="${template.id}" ${disabled ? 'disabled aria-disabled="true"' : ''}>
                    <span class="event-format-pill">${eventFormatLabel(templateFormat)}</span>
                    <strong>${escapeHtml(displayCopy(template.name))}</strong>
                    <small>${template.duration} min · ${template.capacity || 1} ${template.capacity > 1 ? 'seats' : 'host'}</small>
                  </button>`;
                }).join('')}
              </div>
            </section>`}
          <label>Name<input name="name" required value="${escapeHtml(ev.name)}"></label>
          <label>Public slug<input name="slug" value="${escapeHtml(ev.slug || '')}" placeholder="strategy-session"></label>
          <div class="form-3"><label>Duration<input name="duration" type="number" required value="${ev.duration}"></label><label>Price<input name="price" type="number" value="${ev.price || 0}"></label><label>Seats<input name="capacity" type="number" min="1" value="${ev.capacity || 1}"></label></div>
          <div class="form-3"><label>Color<input name="color" type="color" value="${ev.color || '#c5f53c'}"></label><label>Event format<select name="eventFormat" ${formatFilter ? 'disabled aria-disabled="true"' : ''}><option value="one-on-one">One-on-one</option><option value="group">Group</option><option value="collective">Collective</option><option value="round-robin">Round robin</option></select></label><label>Location<select name="location"><option>Orbit Video</option><option>Google Meet</option><option>Zoom</option><option>Microsoft Teams</option></select></label></div>
          <label>Host routing<select name="schedulingMode" ${formatFilter ? 'disabled aria-disabled="true"' : ''}><option value="individual">Individual host</option><option value="group">Group event</option><option value="collective">Collective availability</option><option value="round-robin">Round robin</option></select></label>
          <fieldset class="member-picker">
            <legend>Eligible hosts</legend>
            ${members.map(member => `<label class="member-check"><input type="checkbox" name="memberIds" value="${member.id}" ${routing.memberIds?.includes(member.id) ? 'checked' : ''}><span>${avatar(member.name, 28)}<span><strong>${escapeHtml(member.name)}</strong><small>${member.role}</small></span></span></label>`).join('')}
          </fieldset>
          <label>Description<textarea name="description">${escapeHtml(ev.description || '')}</textarea></label>
          <label>Invitee questions<textarea name="questions" placeholder="One question per line">${escapeHtml((ev.questions || []).join('\n'))}</textarea></label>
          <label class="setting-check"><input type="checkbox" name="active" ${ev.active !== false ? 'checked' : ''}><span><strong>Active booking page</strong><small>Guests can book this event type when active.</small></span></label>
          <div class="modal-actions"><button type="button" class="ghost-btn head-btn" data-close-modal>Cancel</button><button class="lime lime-btn head-btn">Save</button></div>
        </form>
      </div>
    </div>`;
  if (options.fromCreate) mountModalOverlay();
  else render();
  $('[name="location"]').value = ev.location || 'Google Meet';
  $('[name="eventFormat"]').value = format;
  $('[name="schedulingMode"]').value = formatFilter ? filteredMode : routing.mode || 'individual';
}

function applyEventTemplate(templateId) {
  const template = eventTemplates.find(item => item.id === templateId) || eventTemplates[0];
  const form = $('#eventForm');
  if (!form) return;
  form.name.value = template.id === 'custom' ? '' : template.name;
  form.slug.value = template.id === 'custom' ? '' : slugifyClient(template.name);
  form.duration.value = template.duration || 30;
  form.price.value = template.price || 0;
  form.capacity.value = template.capacity || 1;
  form.color.value = template.color || '#c5f53c';
  form.location.value = template.location || state.settings?.preferences?.defaultMeetingMethod || 'Google Meet';
  const format = form.dataset.formatFilter || template.format || 'one-on-one';
  form.eventFormat.value = format;
  form.schedulingMode.value = format === 'round-robin' ? 'round-robin' : format === 'collective' ? 'collective' : format === 'group' ? 'group' : 'individual';
  form.description.value = template.description || '';
  form.questions.value = (template.questions || []).join('\n');
  document.querySelectorAll('[data-event-template]').forEach(button => button.classList.toggle('selected', button.dataset.eventTemplate === template.id));
}

async function saveEvent(e) {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  const id = e.currentTarget.dataset.id;
  const payload = Object.fromEntries(fd.entries());
  payload.active = fd.has('active');
  payload.memberIds = fd.getAll('memberIds');
  payload.questions = String(payload.questions || '').split('\n').map(q => q.trim()).filter(Boolean);
  payload.eventFormat = payload.eventFormat || e.currentTarget.dataset.formatFilter || 'one-on-one';
  payload.schedulingMode = payload.schedulingMode || (payload.eventFormat === 'round-robin' ? 'round-robin' : payload.eventFormat === 'collective' ? 'collective' : payload.eventFormat === 'group' ? 'group' : 'individual');
  payload.capacity = Number(payload.capacity || 1);
  state = await withBusy(e.submitter, 'Saving...', () => api(id ? `/api/event-types/${id}` : '/api/event-types', { method: id ? 'PATCH' : 'POST', body: payload }));
  modal = '';
  toast('Event type saved');
  render();
}

function openInviteMemberModal() {
  modal = `
    <div class="modal-backdrop">
      <div class="modal">
        <h2>Invite teammate</h2>
        <p class="muted-p">Add a managed host now. Orbit will also send an account invitation when email delivery is configured.</p>
        <form id="inviteMemberForm" class="form-stack">
          <label>Name<input name="name" required placeholder="Alex Morgan"></label>
          <label>Email<input name="email" required type="email" placeholder="alex@company.com"></label>
          <label>Role<select name="role"><option>Member</option><option>Admin</option></select></label>
          <div class="modal-actions"><button type="button" class="ghost-btn head-btn" data-close-modal>Cancel</button><button class="lime-btn head-btn">Add teammate</button></div>
        </form>
      </div>
    </div>`;
  render();
}

async function inviteMember(event) {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
  try {
    const result = await withBusy(event.submitter, 'Adding...', () => api('/api/team/members', { method: 'POST', body: payload }));
    state = result;
    modal = '';
    toast(result.invitationEmail === 'sent' ? 'Teammate added and invitation sent' : 'Teammate added');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function saveAvailability() {
  const weekly = state.availability.weekly.map(w => {
    const row = $(`[data-day="${w.day}"]`);
    return {
      day: w.day,
      enabled: row.querySelector('.toggle').classList.contains('on'),
      ranges: [...row.querySelectorAll('.av-range')].map(r => [r.querySelector('[data-start]').value, r.querySelector('[data-end]').value])
    };
  });
  const overrides = $('#overrideDate')?.value
    ? [{
      date: $('#overrideDate').value,
      enabled: $('#overrideEnabled').checked,
      ranges: $('#overrideEnabled').checked ? [[$('#overrideStart').value, $('#overrideEnd').value]] : []
    }]
    : [];
  state = await withBusy(document.querySelector('[data-save-availability]'), 'Saving...', () => api('/api/availability', { method: 'PUT', body: {
    timezone: $('#timezone').value,
    rules: {
      bufferBefore: Number($('#bufferBefore').value),
      bufferAfter: Number($('#bufferAfter').value),
      minimumNoticeHours: Number($('#minimumNoticeHours').value)
    },
    weekly,
    overrides
  }}));
  toast('Availability saved');
  render();
}

async function saveProfile(e) {
  e?.preventDefault();
  const form = $('#profileForm');
  const fd = new FormData(form);
  try {
    state = await withBusy(document.querySelector('[data-save-profile]'), 'Saving...', () => api('/api/profile', { method: 'PATCH', body: Object.fromEntries(fd.entries()) }));
    toast('Profile saved');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function saveContact(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const email = form.dataset.contactForm;
  const payload = Object.fromEntries(new FormData(form).entries());
  try {
    state = await withBusy(form.querySelector('button[type="submit"]'), 'Saving...', () => api(`/api/customers/${encodeURIComponent(email)}`, {
      method: 'PATCH',
      body: payload
    }));
    toast('Contact saved');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function saveSettings(e) {
  e?.preventDefault();
  const form = $('#settingsForm');
  const fd = new FormData(form);
  const next = {
    ...(state.settings || {}),
    preferences: {
      ...(state.settings?.preferences || {}),
      language: fd.get('language'),
      dateFormat: fd.get('dateFormat'),
      startOfWeek: fd.get('startOfWeek'),
      defaultMeetingMethod: fd.get('defaultMeetingMethod'),
      theme: fd.get('theme'),
      bookingWindowDays: Number(fd.get('bookingWindowDays')),
      maxBookingsPerDay: Number(fd.get('maxBookingsPerDay')),
      cancellationNoticeHours: Number(fd.get('cancellationNoticeHours')),
      reminderHoursBefore: Number(fd.get('reminderHoursBefore')),
      allowGuestReschedule: fd.has('allowGuestReschedule'),
      allowGuestCancel: fd.has('allowGuestCancel'),
      requireApproval: fd.has('requireApproval'),
      collectPhoneNumber: fd.has('collectPhoneNumber'),
      emailConfirmations: fd.has('emailConfirmations'),
      emailReminders: fd.has('emailReminders'),
      showPricesOnPublicPage: fd.has('showPricesOnPublicPage')
    },
    branding: {
      ...(state.settings?.branding || {}),
      accentColor: fd.get('accentColor'),
      publicIntro: fd.get('publicIntro')
    },
    billing: { ...(state.settings?.billing || {}) }
  };
  state = await withBusy(document.querySelector('[data-save-settings]'), 'Saving...', () => api('/api/settings', { method: 'PUT', body: next }));
  toast('Settings saved');
  render();
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' });
  toast('Signed out');
  window.location.href = '/';
}

async function exportAccountData(button) {
  try {
    const exported = await withBusy(button, 'Preparing...', () => api('/api/account/export'));
    const file = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `orbit-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast('Workspace export downloaded');
  } catch (error) {
    toast(error.message);
  }
}

const readinessLabels = {
  database: 'Supabase database',
  databaseTables: 'Production database tables',
  email: 'Verified email sender',
  supportInbox: 'Support inbox',
  stripe: 'Stripe payments',
  stripeWebhook: 'Stripe webhook',
  googleOAuth: 'Google OAuth',
  googleSignup: 'Open Google sign-up',
  encryption: 'Session and token encryption',
  reminders: 'Scheduled reminders',
  productionUrl: 'Production URL'
};

async function loadReadiness() {
  const container = $('#readinessChecks');
  if (!container) return;
  try {
    const result = await api('/api/readiness');
    container.innerHTML = Object.entries(result.checks).map(([key, ready]) => `
      <div class="readiness-row ${ready ? 'ready' : 'blocked'}">
        <span class="readiness-icon">${ready ? I.check : I.x}</span>
        <div><strong>${readinessLabels[key] || cap(key)}</strong><small>${escapeHtml(result.details?.[key] || (ready ? 'Ready' : 'Setup required'))}</small></div>
      </div>`).join('');
  } catch (error) {
    container.innerHTML = `<p class="auth-error">${escapeHtml(error.message)}</p>`;
  }
}

async function sendTestEmail(button) {
  try {
    const result = await withBusy(button, 'Sending...', () => api('/api/readiness/test-email', { method: 'POST' }));
    toast(result.message);
  } catch (error) {
    toast(error.message);
  }
}

function openDeleteAccountModal() {
  modal = `<div class="modal-backdrop"><div class="modal security-modal">
    <div class="modal-head"><h2>Delete Orbit account</h2><button class="icon-btn" data-close-modal aria-label="Close">${I.x}</button></div>
    <p class="muted-p">This permanently deletes your workspace, event types, availability, customers, bookings, payment records, and integration connections.</p>
    <form id="deleteAccountForm" class="form-stack">
      <label>Type DELETE to confirm<input class="form-input" name="confirmation" autocomplete="off" required placeholder="DELETE"></label>
      <label>Confirm your account email<input class="form-input" name="email" type="email" autocomplete="email" required value="${escapeHtml(state.user.email || '')}"></label>
      <button class="lime-btn danger-solid" type="submit">Permanently delete account</button>
    </form>
  </div></div>`;
  render();
}

async function deleteAccount(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const fd = new FormData(form);
  try {
    await withBusy(button, 'Deleting...', () => api('/api/account', {
      method: 'DELETE',
      body: { confirmation: fd.get('confirmation'), email: fd.get('email') }
    }));
    window.location.href = '/?account_deleted=1';
  } catch (error) {
    toast(error.message);
  }
}

async function completeOnboarding(e) {
  e?.preventDefault();
  const form = $('#onboardingForm');
  const submit = form?.querySelector('.onboarding-finish');
  if (!form || submit?.disabled) return;
  const fd = new FormData(form);
  const days = [...document.querySelectorAll('[data-onboard-day].active')].map(b => Number(b.dataset.onboardDay));
  const eventTypes = fd.getAll('eventTypes');
  const originalSubmit = submit?.innerHTML;
  if (submit) {
    submit.disabled = true;
    submit.innerHTML = '<span class="button-spinner" aria-hidden="true"></span><span>Finishing...</span>';
  }
  try {
    state = await api('/api/onboarding', { method: 'POST', timeout: 45000, body: {
      profile: {
        name: fd.get('name'),
        title: fd.get('title'),
        slug: fd.get('slug'),
        timezone: fd.get('timezone')
      },
      availability: {
        days,
        start: fd.get('start'),
        end: fd.get('end'),
        bufferBefore: Number(fd.get('bufferBefore')),
        bufferAfter: Number(fd.get('bufferBefore')),
        minimumNoticeHours: Number(fd.get('minimumNoticeHours'))
      },
      eventTypes
    }});
    page = 'home';
    location.hash = 'home';
    toast('Workspace ready');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function googleOAuthReady() {
  try {
    const status = await api('/api/oauth/google/status');
    return status.clientIdConfigured && status.clientSecretConfigured;
  } catch {
    return false;
  }
}

async function startGoogleLogin(event) {
  const intent = event?.currentTarget?.dataset?.authIntent || (page === 'signup' ? 'signup' : 'login');
  if (await googleOAuthReady()) {
    window.location.href = `/api/auth/google?intent=${intent}`;
    return;
  }
  state = await api('/api/auth/google', { method: 'POST', body: { intent } });
  signedOut = false;
  toast('Google Client Secret needed for real login');
  window.location.href = '/#home';
}

async function applyAuthStatus() {
  try {
    const status = await api('/api/auth/status');
    document.querySelectorAll('[data-provider]').forEach(button => {
      const key = button.dataset.provider === 'azure' ? 'microsoft' : button.dataset.provider;
      setAuthOptionAvailability(button, status[key] !== false);
    });
    document.querySelectorAll('[data-action="passkey-login"]').forEach(button => {
      setAuthOptionAvailability(button, Boolean(status.passkeys && window.PublicKeyCredential));
    });
    document.querySelectorAll('[data-action="sso-login"]').forEach(button => {
      setAuthOptionAvailability(button, Boolean(status.sso));
    });
    document.querySelectorAll('[data-email-auth]').forEach(form => {
      form.classList.toggle('auth-option-unavailable', !status.email);
      form.querySelectorAll('input, button').forEach(control => { control.disabled = !status.email; });
      const submit = form.querySelector('button[type="submit"]');
      if (submit) {
        submit.dataset.readyLabel ||= submit.textContent;
        submit.textContent = status.email ? submit.dataset.readyLabel : 'Email setup required';
      }
    });
    document.querySelectorAll('[data-action="magic-link"]').forEach(button => {
      setAuthOptionAvailability(button, Boolean(status.email));
    });
    document.querySelectorAll('.auth-text-link').forEach(link => {
      link.classList.toggle('auth-link-unavailable', !status.email);
      link.setAttribute('aria-disabled', String(!status.email));
      link.onclick = status.email ? null : event => event.preventDefault();
    });
    const unavailable = [
      !status.email && 'email',
      !status.microsoft && 'Microsoft',
      !status.apple && 'Apple',
      !status.passkeys && 'passkeys',
      !status.sso && 'company SSO'
    ].filter(Boolean);
    if (unavailable.length) authFeedback(`${unavailable.join(', ')} require administrator setup before they can be used.`);
  } catch {}
}

function setAuthOptionAvailability(element, available) {
  element.disabled = !available;
  element.classList.toggle('auth-option-unavailable', !available);
  element.setAttribute('aria-disabled', String(!available));
  if (!available) element.title = 'This method requires administrator setup.';
  let badge = element.querySelector('.auth-setup-badge');
  if (!available && !badge) {
    badge = document.createElement('small');
    badge.className = 'auth-setup-badge';
    badge.textContent = 'Setup required';
    element.appendChild(badge);
  }
  if (available) badge?.remove();
}

function authFeedback(message, error = false) {
  const target = document.querySelector('[data-auth-feedback]');
  if (!target) return;
  target.textContent = message;
  target.classList.toggle('error', error);
}

async function submitEmailAuth(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const intent = form.dataset.emailAuth;
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const result = await withBusy(form.querySelector('button[type="submit"]'), intent === 'signup' ? 'Creating...' : 'Logging in...', () => api(`/api/auth/email/${intent}`, {
      method: 'POST',
      body: values
    }));
    if (result.authenticated) {
      window.location.href = '/#home';
      return;
    }
    authFeedback(result.message || 'Check your email.');
  } catch (error) {
    authFeedback(error.message, true);
  }
}

async function requestMagicLink(event) {
  const panel = event.currentTarget.closest('.signup-panel');
  const email = panel?.querySelector('input[name="email"]')?.value.trim();
  if (!email) {
    authFeedback('Enter your email address first.', true);
    panel?.querySelector('input[name="email"]')?.focus();
    return;
  }
  try {
    const result = await withBusy(event.currentTarget, 'Sending...', () => api('/api/auth/email/magic-link', {
      method: 'POST',
      body: { email, intent: event.currentTarget.dataset.authIntent }
    }));
    authFeedback(result.message);
  } catch (error) {
    authFeedback(error.message, true);
  }
}

function startOAuthLogin(event) {
  const provider = event.currentTarget.dataset.provider;
  const intent = event.currentTarget.dataset.authIntent || 'login';
  window.location.href = `/api/auth/oauth?provider=${encodeURIComponent(provider)}&intent=${intent}`;
}

async function startSsoLogin() {
  const panel = document.querySelector('.signup-panel');
  const emailInput = panel?.querySelector('input[name="email"]');
  const email = emailInput?.value.trim();
  if (!email) {
    authFeedback('Enter your company email address first.', true);
    emailInput?.focus();
    return;
  }
  try {
    const result = await api('/api/auth/sso', { method: 'POST', body: { email } });
    window.location.href = result.url;
  } catch (error) {
    authFeedback(error.message, true);
  }
}

function base64urlToBytes(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}

function bytesToBase64url(value) {
  const bytes = new Uint8Array(value);
  let binary = '';
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function serializeCredential(credential) {
  const response = credential.response;
  const serialized = {
    id: credential.id,
    rawId: bytesToBase64url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: bytesToBase64url(response.clientDataJSON)
    }
  };
  if ('attestationObject' in response) {
    serialized.response.attestationObject = bytesToBase64url(response.attestationObject);
    serialized.response.transports = response.getTransports?.() || [];
  } else {
    serialized.response.authenticatorData = bytesToBase64url(response.authenticatorData);
    serialized.response.signature = bytesToBase64url(response.signature);
    serialized.response.userHandle = response.userHandle ? bytesToBase64url(response.userHandle) : null;
  }
  return serialized;
}

function preparePublicKeyOptions(options, registration = false) {
  const prepared = { ...options, challenge: base64urlToBytes(options.challenge) };
  if (registration) {
    prepared.user = { ...options.user, id: base64urlToBytes(options.user.id) };
    prepared.excludeCredentials = (options.excludeCredentials || []).map(item => ({ ...item, id: base64urlToBytes(item.id) }));
  } else {
    prepared.allowCredentials = (options.allowCredentials || []).map(item => ({ ...item, id: base64urlToBytes(item.id) }));
  }
  return prepared;
}

async function loginWithPasskey(event) {
  if (!window.PublicKeyCredential) return authFeedback('Passkeys are not supported in this browser.', true);
  try {
    const options = await api('/api/auth/passkeys/options', { method: 'POST', body: {} });
    const credential = await navigator.credentials.get({ publicKey: preparePublicKeyOptions(options) });
    const result = await withBusy(event.currentTarget, 'Checking...', () => api('/api/auth/passkeys/verify', {
      method: 'POST',
      body: serializeCredential(credential)
    }));
    if (result.authenticated) window.location.href = '/#home';
  } catch (error) {
    authFeedback(error.message || 'Passkey sign-in was canceled.', true);
  }
}

async function completeAuthRedirect({ stayOnPage = false } = {}) {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const accessToken = hash.get('access_token');
  const refreshToken = hash.get('refresh_token');
  if (!accessToken) {
    if (!stayOnPage) authFeedback('The authentication link is invalid or has expired.', true);
    return;
  }
  try {
    const intent = new URLSearchParams(location.search).get('intent') || 'login';
    await api('/api/auth/supabase/session', {
      method: 'POST',
      body: {
        accessToken,
        refreshToken,
        expiresIn: Number(hash.get('expires_in') || 3600),
        intent
      }
    });
    history.replaceState({}, '', stayOnPage ? '/reset-password' : '/auth/complete');
    if (!stayOnPage) window.location.href = '/#home';
  } catch (error) {
    authFeedback(error.message, true);
  }
}

async function submitRecovery(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    if (form.dataset.recoveryForm === 'request') {
      const result = await withBusy(form.querySelector('button'), 'Sending...', () => api('/api/auth/email/forgot-password', { method: 'POST', body: values }));
      authFeedback(result.message);
      return;
    }
    const result = await withBusy(form.querySelector('button'), 'Updating...', () => api('/api/auth/password', { method: 'POST', body: values }));
    authFeedback(result.message);
    setTimeout(() => { window.location.href = '/#home'; }, 700);
  } catch (error) {
    authFeedback(error.message, true);
  }
}

async function loadAuthMethods() {
  const container = $('#authMethods');
  if (!container) return;
  try {
    const methods = await api('/api/auth/methods');
    const labels = { email: 'Email', google: 'Google', azure: 'Microsoft', apple: 'Apple', sso: 'Company SSO' };
    const identityRows = methods.identities.length
      ? methods.identities.map(identity => `<div class="auth-method-row"><span class="auth-method-icon">${(labels[identity.provider] || identity.provider).slice(0, 1)}</span><div><strong>${labels[identity.provider] || cap(identity.provider)}</strong><small>${escapeHtml(identity.email || state.user.email)}</small></div><span class="connected-label">Connected</span></div>`).join('')
      : '<p class="muted-p">Your current Google session is active. Connect a Supabase Auth method to manage additional security options.</p>';
    const passkeyRows = methods.passkeys.map(passkey => `<div class="auth-method-row"><span class="auth-method-icon">${I.check}</span><div><strong>${escapeHtml(passkey.name)}</strong><small>Passkey${passkey.lastUsedAt ? ` · last used ${new Date(passkey.lastUsedAt).toLocaleDateString()}` : ''}</small></div><button type="button" class="icon-btn danger" title="Remove passkey" data-remove-passkey="${passkey.id}">${I.x}</button></div>`).join('');
    const mfa = methods.factors.some(factor => factor.type === 'totp' && factor.status === 'verified');
    container.innerHTML = `${identityRows}${passkeyRows}<p class="security-status">${mfa ? `${I.check} Authenticator app enabled` : 'Authenticator app not enabled'}</p>`;
    document.querySelectorAll('[data-enable-mfa], [data-set-password]').forEach(button => {
      button.disabled = !methods.canManageSupabaseAuth;
      if (button.disabled) button.title = 'Log in using email, Microsoft, Apple, or SSO to manage this option.';
    });
    container.querySelectorAll('[data-remove-passkey]').forEach(button => {
      button.onclick = async () => {
        await api(`/api/auth/passkeys/${button.dataset.removePasskey}`, { method: 'DELETE' });
        toast('Passkey removed');
        loadAuthMethods();
      };
    });
  } catch (error) {
    container.innerHTML = `<p class="muted-p">${escapeHtml(error.message)}</p>`;
  }
}

async function addPasskey() {
  if (!window.PublicKeyCredential) return toast('Passkeys are not supported in this browser');
  try {
    const options = await api('/api/auth/passkeys/register-options', { method: 'POST', body: {} });
    const credential = await navigator.credentials.create({ publicKey: preparePublicKeyOptions(options, true) });
    await api('/api/auth/passkeys/register-verify', {
      method: 'POST',
      body: { name: 'Orbit passkey', credential: serializeCredential(credential) }
    });
    toast('Passkey added');
    loadAuthMethods();
  } catch (error) {
    toast(error.message || 'Passkey setup was canceled');
  }
}

async function openMfaSetup() {
  try {
    const enrollment = await api('/api/auth/mfa/enroll', { method: 'POST', body: {} });
    modal = `<div class="modal-backdrop"><div class="modal security-modal">
      <div class="modal-head"><h2>Enable authenticator app</h2><button class="icon-btn" data-close-modal>${I.x}</button></div>
      <p class="muted-p">Scan this code with Google Authenticator, Microsoft Authenticator, 1Password, or another TOTP app.</p>
      ${enrollment.qrCode ? `<img class="mfa-qr" src="${escapeHtml(enrollment.qrCode)}" alt="Authenticator QR code">` : ''}
      ${enrollment.secret ? `<div class="mfa-secret"><span>Manual key</span><code>${escapeHtml(enrollment.secret)}</code></div>` : ''}
      <form id="mfaVerifyForm" class="form-stack">
        <input type="hidden" name="factorId" value="${escapeHtml(enrollment.id)}">
        <label>6-digit code<input class="form-input" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code"></label>
        <div class="modal-actions"><button type="button" class="ghost-btn head-btn" data-close-modal>Cancel</button><button class="lime-btn head-btn">Enable MFA</button></div>
      </form>
    </div></div>`;
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function verifyMfa(event) {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());
  try {
    await withBusy(event.submitter, 'Verifying...', () => api('/api/auth/mfa/verify', { method: 'POST', body: values }));
    modal = '';
    toast('Authenticator app enabled');
    render();
  } catch (error) {
    toast(error.message);
  }
}

function openPasswordSetup() {
  modal = `<div class="modal-backdrop"><div class="modal security-modal">
    <div class="modal-head"><h2>Set account password</h2><button class="icon-btn" data-close-modal>${I.x}</button></div>
    <p class="muted-p">This adds email and password as another way to access the same Orbit workspace.</p>
    <form id="passwordSetupForm" class="form-stack">
      <label>New password<input class="form-input" name="password" type="password" minlength="8" required autocomplete="new-password"></label>
      <div class="modal-actions"><button type="button" class="ghost-btn head-btn" data-close-modal>Cancel</button><button class="lime-btn head-btn">Save password</button></div>
    </form>
  </div></div>`;
  render();
}

async function saveAccountPassword(event) {
  event.preventDefault();
  try {
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    await withBusy(event.submitter, 'Saving...', () => api('/api/auth/password', { method: 'POST', body: values }));
    modal = '';
    toast('Password updated');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function startGoogleCalendarConnect() {
  if (await googleOAuthReady()) {
    window.location.href = '/api/integrations/google-calendar';
    return;
  }
  state = await api('/api/integrations/google-calendar/connect', { method: 'POST' });
  toast('Google Client Secret needed for real calendar sync');
  render();
}

async function switchWorkspace(event) {
  const select = event.currentTarget;
  const previous = state.user.id;
  select.disabled = true;
  try {
    state = await api('/api/workspaces/switch', {
      method: 'POST',
      body: { workspaceId: select.value }
    });
    page = 'home';
    location.hash = 'home';
    toast(`Switched to ${state.user.name}'s workspace`);
    render();
  } catch (error) {
    select.value = previous;
    select.disabled = false;
    toast(error.message);
  }
}

async function syncLinkedInProfile(button) {
  const profile = state.integrations?.find(integration => integration.id === 'linkedin')?.profile;
  const form = $('#profileForm');
  if (!profile || !form) return;
  if (profile.name) form.elements.name.value = profile.name;
  if (profile.picture) form.elements.picture.value = profile.picture;
  try {
    const needsSync = (profile.name && profile.name !== state.user.name) || (profile.picture && profile.picture !== state.user.picture);
    if (needsSync) {
      state = await withBusy(button, 'Syncing...', () => api('/api/profile', {
        method: 'PATCH',
        body: Object.fromEntries(new FormData(form).entries())
      }));
    }
    openLinkedInProfileCompletion();
  } catch (error) {
    toast(error.message);
    if (submit) {
      submit.disabled = false;
      submit.innerHTML = originalSubmit;
    }
  }
}

function inferredProfileLocation() {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || state.user.timezone || 'UTC';
  const countryByZone = {
    'Europe/Lisbon': 'Portugal', 'Europe/London': 'United Kingdom', 'Europe/Paris': 'France',
    'Europe/Berlin': 'Germany', 'America/New_York': 'United States', 'America/Chicago': 'United States',
    'America/Los_Angeles': 'United States', 'America/Sao_Paulo': 'Brazil', 'Asia/Dubai': 'United Arab Emirates',
    'Asia/Singapore': 'Singapore', 'Asia/Tokyo': 'Japan', 'Australia/Sydney': 'Australia'
  };
  return { timezone, country: countryByZone[timezone] || state.user.country || 'Portugal' };
}

function openLinkedInProfileCompletion() {
  const location = inferredProfileLocation();
  const availableZones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [location.timezone, 'Europe/Lisbon', 'Europe/London', 'America/New_York', 'UTC'];
  const title = state.user.title && state.user.title !== 'Scheduling host' ? state.user.title : '';
  const welcome = state.user.welcomeMessage || `Welcome to ${state.user.name}'s scheduling page. Choose a time that works for you.`;
  modal = `<div class="modal-backdrop" data-close-modal><section class="modal linkedin-completion-modal" role="dialog" aria-modal="true" aria-labelledby="linkedinCompletionTitle" data-stop-propagation>
    <div class="modal-head"><div><span class="modal-eyebrow">LinkedIn connected</span><h2 id="linkedinCompletionTitle">Complete your Orbit profile</h2></div><button class="icon-btn" type="button" data-close-modal aria-label="Close">${I.x}</button></div>
    <p class="muted-p">LinkedIn supplied your verified identity. Review the professional details Orbit will use on your public booking page.</p>
    <form id="linkedinCompletionForm" class="form-stack">
      <label>Professional title<input class="form-input" name="title" value="${escapeHtml(title)}" placeholder="Consultant, founder, sales director" required></label>
      <div class="form-2"><label>Country<select class="form-select" name="country">${countryOptions.map(country => `<option ${country === location.country ? 'selected' : ''}>${country}</option>`).join('')}</select></label><label>Time zone<select class="form-select" name="timezone">${availableZones.map(zone => `<option ${zone === location.timezone ? 'selected' : ''}>${zone}</option>`).join('')}</select></label></div>
      <label>Welcome message<textarea class="form-textarea" name="welcomeMessage" required>${escapeHtml(welcome)}</textarea></label>
      <div class="linkedin-completion-note">${I.check}<span>Name and profile image came from LinkedIn. These additional fields remain under your control.</span></div>
      <div class="modal-actions"><button type="button" class="ghost-btn head-btn" data-close-modal>Not now</button><button type="submit" class="lime-btn head-btn">${I.check} Complete profile</button></div>
    </form>
  </section></div>`;
  render();
}

function openIntegrationSetup(provider) {
  if (provider === 'orbit-video') {
    modal = `<div class="modal-backdrop" data-close-modal><section class="modal integration-setup-modal" role="dialog" aria-modal="true" aria-labelledby="integrationSetupTitle" data-stop-propagation>
      <div class="modal-head"><div><span class="modal-eyebrow">Orbit infrastructure</span><h2 id="integrationSetupTitle">Activate Orbit Video</h2></div><button class="icon-btn" data-close-modal aria-label="Close">${I.x}</button></div>
      <p class="muted-p">LiveKit supplies the private realtime media network. Guests only see the Orbit interface, domain, theme, and meeting experience.</p>
      <div class="setup-steps">
        <div><span>1</span><p><strong>Create a LiveKit Cloud project</strong><small>Choose the region closest to your first customers.</small></p></div>
        <div><span>2</span><p><strong>Create server credentials</strong><small>Keep the API secret on the Orbit server. Never place it in browser code.</small></p></div>
        <div><span>3</span><p><strong>Add these variables in Vercel</strong><small><code>LIVEKIT_URL</code><code>LIVEKIT_API_KEY</code><code>LIVEKIT_API_SECRET</code></small></p></div>
        <div><span>4</span><p><strong>Redeploy Orbit</strong><small>Orbit Video will become available automatically in Calls and booking methods.</small></p></div>
      </div>
      <div class="modal-actions"><button class="ghost-btn head-btn" data-close-modal>Close</button><a class="lime-btn head-btn" href="https://cloud.livekit.io/" target="_blank" rel="noopener">Open LiveKit Cloud</a></div>
    </section></div>`;
    render();
    return;
  }
  const isZoom = provider === 'zoom';
  const title = isZoom ? 'Set up Zoom OAuth' : 'Set up Microsoft Teams';
  const callback = `${location.origin}/api/integrations/${isZoom ? 'zoom' : 'teams'}/callback`;
  const variables = isZoom
    ? ['ZOOM_CLIENT_ID', 'ZOOM_CLIENT_SECRET', 'ZOOM_REDIRECT_URI']
    : ['MICROSOFT_INTEGRATION_CLIENT_ID', 'MICROSOFT_INTEGRATION_CLIENT_SECRET', 'MICROSOFT_INTEGRATION_REDIRECT_URI'];
  modal = `<div class="modal-backdrop" data-close-modal><section class="modal integration-setup-modal" role="dialog" aria-modal="true" aria-labelledby="integrationSetupTitle" data-stop-propagation>
    <div class="modal-head"><div><span class="modal-eyebrow">Provider setup</span><h2 id="integrationSetupTitle">${title}</h2></div><button class="icon-btn" data-close-modal aria-label="Close">${I.x}</button></div>
    <div class="setup-steps">
      <div><span>1</span><p><strong>Create the OAuth application</strong><small>${isZoom ? 'Use a user-managed General App in Zoom and add only the meeting:write scope (or meeting:write:meeting when granular scopes are available).' : 'Create an app registration in Microsoft Entra.'}</small></p></div>
      <div><span>2</span><p><strong>Add this redirect URL</strong><code>${escapeHtml(callback)}</code><button class="ghost-btn setup-copy" data-copy-setup-value="${escapeHtml(callback)}">${I.copy} Copy URL</button></p></div>
      <div><span>3</span><p><strong>Add these variables in Vercel</strong><small>${variables.map(name => `<code>${name}</code>`).join('')}</small></p></div>
      <div><span>4</span><p><strong>Redeploy Orbit</strong><small>The card will change automatically from Setup required to Ready to connect.</small></p></div>
    </div>
    <div class="modal-actions"><button class="ghost-btn head-btn" data-close-modal>Close</button><a class="lime-btn head-btn" href="${isZoom ? 'https://marketplace.zoom.us/develop/create' : 'https://entra.microsoft.com/'}" target="_blank" rel="noopener">Open ${isZoom ? 'Zoom Marketplace' : 'Microsoft Entra'}</a></div>
  </section></div>`;
  render();
}

async function completeLinkedInProfile(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const payload = {
      name: state.user.name,
      picture: state.user.picture || '',
      slug: state.user.slug,
      language: state.settings?.preferences?.language || 'English',
      dateFormat: state.settings?.preferences?.dateFormat || 'Month day, year',
      timeFormat: state.settings?.preferences?.timeFormat || '24h',
      ...values
    };
    state = await withBusy(form.querySelector('[type="submit"]'), 'Saving...', () => api('/api/profile', { method: 'PATCH', body: payload }));
    modal = '';
    toast('Profile completed');
    render();
  } catch (error) { toast(error.message); }
}

function parseContactCsv(text) {
  const source = String(text || '').replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] || '';
  const delimiter = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') {
        value += '"';
        index += 1;
      } else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      row.push(value.trim());
      value = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      row.push(value.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      value = '';
    } else value += char;
  }
  row.push(value.trim());
  if (row.some(Boolean)) rows.push(row);
  if (rows.length < 2) throw new Error('CSV must contain a header and at least one contact.');
  const normalizeHeader = header => String(header || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const aliases = {
    name: ['name', 'fullname', 'contactname'],
    email: ['email', 'emailaddress', 'mail'],
    phone: ['phone', 'phonenumber', 'mobile', 'telephone'],
    linkedinUrl: ['linkedin', 'linkedinurl', 'linkedinprofile', 'profileurl'],
    notes: ['notes', 'note', 'comments']
  };
  const headers = rows[0].map(normalizeHeader);
  const indexFor = key => headers.findIndex(header => aliases[key].includes(header));
  const indexes = Object.fromEntries(Object.keys(aliases).map(key => [key, indexFor(key)]));
  if (indexes.email < 0) throw new Error('CSV needs an email column.');
  return rows.slice(1).map(values => Object.fromEntries(Object.keys(aliases).map(key => [key, indexes[key] >= 0 ? values[indexes[key]] || '' : ''])));
}

async function importContactsCsv(input) {
  const file = input.files?.[0];
  if (!file) return;
  try {
    const contacts = parseContactCsv(await file.text());
    const result = await api('/api/customers/import', { method: 'POST', body: { contacts } });
    state = result.state;
    toast(`${result.imported} contacts imported`);
    render();
  } catch (error) {
    toast(error.message);
  } finally {
    input.value = '';
  }
}

function handleProfilePhoto(input) {
  const file = input.files?.[0];
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/gif'].includes(file.type)) {
    toast('Use a JPG, PNG, or GIF profile picture');
    input.value = '';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    toast('Profile picture must be 5MB or smaller');
    input.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const value = String(reader.result || '');
    const hidden = $('#profileForm input[name="picture"]');
    const preview = $('[data-profile-photo-preview]');
    if (hidden) hidden.value = value;
    if (preview) preview.innerHTML = avatar($('#profileForm input[name="name"]')?.value || state.user.name, 88, value);
  };
  reader.onerror = () => toast('Could not read that image');
  reader.readAsDataURL(file);
}

function bind() {
  document.querySelectorAll('[data-beta-feedback]').forEach(button => { button.onclick = betaFeedbackModal; });
  const betaFeedbackForm = $('#betaFeedbackForm');
  if (betaFeedbackForm) betaFeedbackForm.onsubmit = submitBetaFeedback;
  document.querySelectorAll('[data-orbit-home-prompt]').forEach(button => {
    button.onclick = () => {
      const input = $('#orbitHomeIntent');
      input.value = button.dataset.orbitHomePrompt;
      input.focus();
    };
  });
  const orbitHomeForm = $('#orbitHomeForm');
  if (orbitHomeForm) orbitHomeForm.onsubmit = submitHomeCoordination;
  document.querySelectorAll('[data-orbit-core-prompt]').forEach(button => {
    button.onclick = () => {
      const input = $('#orbitCoreIntent');
      input.value = button.dataset.orbitCorePrompt;
      input.focus();
    };
  });
  const orbitCoreForm = $('#orbitCoreForm');
  if (orbitCoreForm) orbitCoreForm.onsubmit = submitOrbitCore;
  const coordinationForm = $('#coordinationForm');
  if (coordinationForm) coordinationForm.onsubmit = submitCoordination;
  document.querySelectorAll('[data-stop-propagation]').forEach(element => {
    element.onclick = event => event.stopPropagation();
  });
  document.querySelectorAll('[data-install-app]').forEach(button => {
    button.onclick = installOrbit;
  });
  document.querySelectorAll('[data-account-menu]').forEach(button => {
    button.onclick = () => {
      accountMenuModal();
      render();
    };
  });
  document.querySelectorAll('[data-settings-jump]').forEach(button => {
    button.onclick = () => document.getElementById(button.dataset.settingsJump)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.querySelectorAll('#settingsForm select[name="language"]').forEach(select => {
    select.onchange = () => {
      state.settings ||= {};
      state.settings.preferences ||= {};
      state.settings.preferences.language = select.value;
      applyBranding();
      toast(`${select.value} selected`);
      render();
    };
  });
  document.querySelectorAll('[data-create-menu]').forEach(button => {
    button.onclick = () => setCreateMenuVisibility(!createMenuOpen);
  });
  document.querySelectorAll('[data-sidebar-toggle]').forEach(button => {
    button.onclick = () => {
      sidebarCollapsed = !sidebarCollapsed;
      localStorage.setItem('orbit_sidebar_collapsed', String(sidebarCollapsed));
      render();
    };
  });
  document.querySelectorAll('[data-close-create-menu]').forEach(element => {
    element.onclick = () => setCreateMenuVisibility(false);
  });
  document.querySelectorAll('[data-create-option]').forEach(button => {
    button.onclick = () => openCreateOption(button.dataset.createOption);
  });
  document.querySelectorAll('#profileForm select[name="language"]').forEach(select => {
    select.onchange = () => {
      state.settings ||= {};
      state.settings.preferences ||= {};
      state.settings.preferences.language = select.value;
      applyBranding();
      toast(`${select.value} selected`);
      render();
    };
  });
  document.querySelectorAll('[data-upload-profile-photo]').forEach(button => {
    button.onclick = () => $('[data-profile-photo-input]')?.click();
  });
  document.querySelectorAll('[data-profile-photo-input]').forEach(input => {
    input.onchange = () => handleProfilePhoto(input);
  });
  document.querySelectorAll('[data-use-linkedin-profile]').forEach(button => {
    button.onclick = () => syncLinkedInProfile(button);
  });
  document.querySelectorAll('#profileForm select[name="timezone"]').forEach(select => {
    select.onchange = () => {
      const target = $('[data-current-profile-time]');
      if (target) target.textContent = currentTimeForZone(select.value);
    };
  });
  $('[data-mobile-more]')?.addEventListener('click', () => {
    mobileMoreModal();
    render();
  });
  document.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => go(b.dataset.nav));
  document.querySelectorAll('[data-workspace-switch]').forEach(select => select.onchange = switchWorkspace);
  document.querySelectorAll('[data-action="google-login"]').forEach(b => b.onclick = startGoogleLogin);
  document.querySelectorAll('[data-action="oauth-login"]').forEach(b => b.onclick = startOAuthLogin);
  document.querySelectorAll('[data-action="magic-link"]').forEach(b => b.onclick = requestMagicLink);
  document.querySelectorAll('[data-action="passkey-login"]').forEach(b => b.onclick = loginWithPasskey);
  document.querySelectorAll('[data-action="sso-login"]').forEach(b => b.onclick = startSsoLogin);
  document.querySelectorAll('[data-email-auth]').forEach(form => form.onsubmit = submitEmailAuth);
  document.querySelectorAll('[data-recovery-form]').forEach(form => form.onsubmit = submitRecovery);
  if (document.querySelector('.signup-panel')) applyAuthStatus();
  document.querySelectorAll('[data-action="connect-calendar"]').forEach(b => b.onclick = startGoogleCalendarConnect);
  document.querySelectorAll('[data-action="copy-link"]').forEach(b => b.onclick = async () => { await navigator.clipboard?.writeText(`${location.origin}/${state.user.slug}`); toast('Booking link copied'); });
  document.querySelectorAll('[data-copy-event]').forEach(b => b.onclick = async () => { await navigator.clipboard?.writeText(`${location.origin}/${state.user.slug}${b.dataset.copyEvent ? `?event=${b.dataset.copyEvent}` : ''}`); toast('Event link copied'); });
  document.querySelectorAll('[data-copy-extension-link]').forEach(b => b.onclick = async () => { await navigator.clipboard?.writeText(b.dataset.copyExtensionLink || `${location.origin}/${state.user.slug}`); toast('Extension link copied'); });
  document.querySelectorAll('[data-copy-bookmarklet]').forEach(b => b.onclick = async () => {
    const url = `${location.origin}/${state.user.slug}`;
    const bookmarklet = `javascript:(()=>{navigator.clipboard.writeText('${url}').then(()=>alert('Orbit booking link copied'));})()`;
    await navigator.clipboard?.writeText(bookmarklet);
    toast('Quick action copied');
  });
  document.querySelectorAll('[data-open-extension-store]').forEach(b => b.onclick = () => {
    const id = b.dataset.openExtensionStore || 'chrome';
    const slug = id === 'outlook' ? 'outlook-add-in' : `${id}-extension`;
    location.href = `/downloads/${slug}`;
  });
  const aiForm = $('#aiChatForm');
  if (aiForm) aiForm.onsubmit = sendOrbitAiChat;
  document.querySelectorAll('[data-ai-provider]').forEach(b => b.onclick = () => {
    sessionStorage.setItem('orbitAiProvider', b.dataset.aiProvider || 'orbit');
    render();
  });
  document.querySelectorAll('[data-ai-clear]').forEach(b => b.onclick = () => {
    sessionStorage.removeItem('orbitAiMessages');
    render();
  });
  document.querySelectorAll('[data-ai-run]').forEach(b => b.onclick = runOrbitAiAssistant);
  document.querySelectorAll('[data-ai-voice]').forEach(b => b.onclick = startOrbitVoiceInput);
  document.querySelectorAll('[data-ai-prompt]').forEach(b => b.onclick = () => {
    const input = $('#aiChatInput') || $('#aiPrompt');
    if (!input) return;
    input.value = b.dataset.aiPrompt || '';
    input.focus();
  });
  document.querySelectorAll('[data-ai-apply]').forEach(b => b.onclick = openAiReviewModal);
  document.querySelectorAll('[data-ai-create-booking]').forEach(b => b.onclick = openAiBookingModal);
  document.querySelectorAll('[data-ai-copy-review]').forEach(b => b.onclick = copyAiReviewPlan);
  document.querySelectorAll('[data-ai-open-settings]').forEach(b => b.onclick = () => { modal = ''; go('settings'); });
  document.querySelectorAll('[data-ai-create-event]').forEach(b => b.onclick = () => openEventModal(null, pendingAiEventDraft || aiEventDraftFromPrompt($('#aiPrompt')?.value || $('#aiChatInput')?.value || lastAiUserMessage())));
  const aiBookingForm = $('#aiBookingForm');
  if (aiBookingForm) aiBookingForm.onsubmit = submitAiBookingDraft;
  document.querySelectorAll('[data-new-event]').forEach(b => b.onclick = () => openEventModal());
  document.querySelectorAll('[data-edit-event]').forEach(b => b.onclick = () => openEventModal(b.dataset.editEvent));
  document.querySelectorAll('[data-event-template]').forEach(b => b.onclick = () => applyEventTemplate(b.dataset.eventTemplate));
  document.querySelectorAll('[data-toggle-event]').forEach(b => b.onclick = async () => { const ev = state.eventTypes.find(e => e.id === b.dataset.toggleEvent); state = await api(`/api/event-types/${ev.id}`, { method: 'PATCH', body: { active: !ev.active } }); toast('Event updated'); render(); });
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { sessionStorage.setItem('bookingTab', b.dataset.tab); render(); });
  const search = $('#bookingSearch');
  if (search) search.oninput = () => { sessionStorage.setItem('bookingSearch', search.value); bookings(); };
  document.querySelectorAll('[data-clear-booking-search]').forEach(button => button.onclick = () => {
    sessionStorage.removeItem('bookingSearch');
    bookings();
  });
  const contactSearch = $('#contactSearch');
  if (contactSearch) contactSearch.oninput = () => { sessionStorage.setItem('contactSearch', contactSearch.value); contacts(); };
  document.querySelectorAll('[data-import-contacts]').forEach(button => button.onclick = () => $('[data-contact-csv]')?.click());
  document.querySelectorAll('[data-contact-csv]').forEach(input => input.onchange = () => importContactsCsv(input));
  document.querySelectorAll('[data-contact-select]').forEach(button => button.onclick = () => {
    sessionStorage.setItem('selectedContactEmail', button.dataset.contactSelect);
    render();
  });
  document.querySelectorAll('[data-contact-form]').forEach(form => form.onsubmit = saveContact);
  document.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => { state = await api(`/api/bookings/${b.dataset.cancel}`, { method: 'PATCH', body: { action: 'cancel' } }); toast('Booking canceled'); render(); });
  document.querySelectorAll('[data-reschedule]').forEach(b => b.onclick = () => openRescheduleModal(b.dataset.reschedule));
  document.querySelectorAll('[data-av-toggle]').forEach(b => b.onclick = () => { const day = state.availability.weekly.find(w => w.day === Number(b.dataset.avToggle)); day.enabled = !day.enabled; if (day.enabled && !day.ranges.length) day.ranges = [['09:00','17:00']]; render(); });
  document.querySelectorAll('[data-add-range]').forEach(b => b.onclick = () => { const day = state.availability.weekly.find(w => w.day === Number(b.dataset.addRange)); day.ranges.push(['14:00','16:00']); render(); });
  document.querySelectorAll('[data-remove-range]').forEach(b => b.onclick = () => { const day = state.availability.weekly.find(w => w.day === Number(b.dataset.removeRange)); day.ranges.pop(); render(); });
  document.querySelectorAll('[data-save-availability]').forEach(b => b.onclick = saveAvailability);
  document.querySelectorAll('[data-save-profile]').forEach(b => b.onclick = saveProfile);
  document.querySelectorAll('[data-save-settings]').forEach(b => b.onclick = saveSettings);
  document.querySelectorAll('[data-invite-member]').forEach(b => b.onclick = openInviteMemberModal);
  document.querySelectorAll('[data-toggle-member]').forEach(b => b.onclick = async () => {
    const member = state.team.members.find(item => item.id === b.dataset.toggleMember);
    try {
      state = await api(`/api/team/members/${member.id}`, { method: 'PATCH', body: { active: !member.active } });
      toast(member.active ? 'Teammate deactivated' : 'Teammate activated');
      render();
    } catch (error) { toast(error.message); }
  });
  document.querySelectorAll('[data-remove-member]').forEach(b => b.onclick = async () => {
    try {
      state = await api(`/api/team/members/${b.dataset.removeMember}`, { method: 'DELETE' });
      toast('Teammate removed');
      render();
    } catch (error) { toast(error.message); }
  });
  document.querySelectorAll('[data-add-passkey]').forEach(b => b.onclick = addPasskey);
  document.querySelectorAll('[data-enable-mfa]').forEach(b => b.onclick = openMfaSetup);
  document.querySelectorAll('[data-set-password]').forEach(b => b.onclick = openPasswordSetup);
  document.querySelectorAll('[data-logout]').forEach(b => b.onclick = logout);
  document.querySelectorAll('[data-export-account]').forEach(b => b.onclick = () => exportAccountData(b));
  document.querySelectorAll('[data-delete-account]').forEach(b => b.onclick = openDeleteAccountModal);
  document.querySelectorAll('[data-refresh-readiness]').forEach(b => b.onclick = loadReadiness);
  document.querySelectorAll('[data-test-email]').forEach(b => b.onclick = () => sendTestEmail(b));
  document.querySelectorAll('[data-open-public]').forEach(b => b.onclick = () => window.open(`/${state.user.slug}`, '_blank'));
  document.querySelectorAll('[data-onboard-day]').forEach(b => b.onclick = () => b.classList.toggle('active'));
  document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { sessionStorage.setItem('integrationFilter', b.dataset.filter); render(); });
  document.querySelectorAll('[data-connect-integration]').forEach(b => b.onclick = () => { window.location.href = `/api/integrations/${b.dataset.connectIntegration}/connect`; });
  document.querySelectorAll('[data-setup-integration]').forEach(button => button.onclick = () => openIntegrationSetup(button.dataset.setupIntegration));
  document.querySelectorAll('[data-copy-setup-value]').forEach(button => button.onclick = async () => {
    await navigator.clipboard?.writeText(button.dataset.copySetupValue || '');
    toast('Redirect URL copied');
  });
  document.querySelectorAll('[data-test-integration]').forEach(b => b.onclick = async () => {
    try {
      const result = await api(`/api/integrations/${b.dataset.testIntegration}/test`, { method: 'POST' });
      toast(result.message || 'Connection test passed');
      state = await api('/api/state');
      render();
    } catch (error) { toast(error.message); }
  });
  document.querySelectorAll('[data-create-test-call]').forEach(button => button.onclick = async () => {
    const provider = button.dataset.createTestCall;
    try {
      const room = await withBusy(button, 'Creating...', () => api(`/api/integrations/${provider}/test-call`, { method: 'POST' }));
      const rooms = callRoomState();
      rooms[provider] = room;
      sessionStorage.setItem('orbitTestRooms', JSON.stringify(rooms));
      toast(`${provider === 'orbit-video' ? 'Orbit Video' : provider === 'teams' ? 'Microsoft Teams' : provider === 'zoom' ? 'Zoom' : 'Google Meet'} test room created`);
      render();
    } catch (error) { toast(error.message); }
  });
  document.querySelectorAll('[data-copy-call-link]').forEach(button => button.onclick = async () => {
    await navigator.clipboard?.writeText(button.dataset.copyCallLink || '');
    toast('Call link copied');
  });
  document.querySelectorAll('[data-disconnect-integration]').forEach(b => b.onclick = async () => {
    try {
      state = await api(`/api/integrations/${b.dataset.disconnectIntegration}/disconnect`, { method: 'POST' });
      toast('Integration disconnected');
      render();
    } catch (error) { toast(error.message); }
  });
  document.querySelectorAll('[data-close-modal]').forEach(b => b.onclick = () => { modal = ''; render(); });
  const eventForm = $('#eventForm');
  if (eventForm) eventForm.onsubmit = saveEvent;
  const inviteMemberForm = $('#inviteMemberForm');
  if (inviteMemberForm) inviteMemberForm.onsubmit = inviteMember;
  const profileForm = $('#profileForm');
  if (profileForm) profileForm.onsubmit = saveProfile;
  const linkedinCompletionForm = $('#linkedinCompletionForm');
  if (linkedinCompletionForm) linkedinCompletionForm.onsubmit = completeLinkedInProfile;
  const settingsForm = $('#settingsForm');
  if (settingsForm) settingsForm.onsubmit = saveSettings;
  const onboardingForm = $('#onboardingForm');
  if (onboardingForm) onboardingForm.onsubmit = completeOnboarding;
  const mfaVerifyForm = $('#mfaVerifyForm');
  if (mfaVerifyForm) mfaVerifyForm.onsubmit = verifyMfa;
  const passwordSetupForm = $('#passwordSetupForm');
  if (passwordSetupForm) passwordSetupForm.onsubmit = saveAccountPassword;
  const deleteAccountForm = $('#deleteAccountForm');
  if (deleteAccountForm) deleteAccountForm.onsubmit = deleteAccount;
}

function updateInstallButtons() {
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone;
  document.querySelectorAll('[data-install-app]').forEach(button => {
    button.hidden = standalone || !installPrompt;
  });
}

async function installOrbit() {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  updateInstallButtons();
}

function render() {
  if (isMarketingPage) return marketing(page);
  if (signedOut && !isPublicBookingPage) return signIn();
  if (!isPublicBookingPage && !allowedPages().includes(page) && page !== 'onboarding') {
    page = 'home';
    location.hash = 'home';
  }
  if (!isPublicBookingPage && !state.user.onboardingCompleted && page !== 'onboarding') {
    page = 'onboarding';
    location.hash = 'onboarding';
  }
  if (page === 'onboarding') return onboarding();
  if (page === 'home') return home();
  if (page === 'scheduling') return schedulingHome();
  if (page === 'events') return events();
  if (page === 'bookings') return bookings();
  if (page === 'calls') return calls();
  if (page === 'contacts') return contacts();
  if (page === 'availability') return availability();
  if (page === 'team') return team();
  if (page === 'ai') return aiAssistant();
  if (page === 'integrations') return integrationsV2();
  if (page === 'extensions') return extensions();
  if (page === 'guest') return guest(sessionStorage.getItem('orbit_create_event_id') || '');
  if (page === 'profile') return profile();
  if (page === 'settings') return settings();
  if (page === 'coordinations') return coordinationsPage();
  if (page === 'orbit-core') return orbitCoreLab();
  if (['landing', 'pricing', 'features', 'solutions', 'resources', 'integrations', 'company', 'downloads', 'contact', 'terms', 'privacy', 'login', 'signup', 'forgot-password', 'reset-password', 'auth'].includes(page)) return marketing(page);
  return home();
}

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
}

window.addEventListener('hashchange', () => {
  page = location.hash.replace('#', '') || 'home';
  render();
});

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  updateInstallButtons();
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  updateInstallButtons();
  toast('Orbit installed');
});

window.addEventListener('online', () => document.body.classList.remove('is-offline'));
window.addEventListener('offline', () => document.body.classList.add('is-offline'));
window.addEventListener('error', event => trackProductEvent('client_error', { message: String(event.message || 'Unknown client error').slice(0, 240) }));
window.addEventListener('unhandledrejection', event => trackProductEvent('client_error', { message: String(event.reason?.message || 'Unhandled request failure').slice(0, 240) }));
document.body.classList.toggle('is-offline', !navigator.onLine);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(error => console.warn('Orbit service worker:', error.message));
  });
}

if (isMarketingPage) {
  state = null;
} else {
  try {
    state = await api(isPublicBookingPage ? `/api/public/${publicSlug}/state` : '/api/state');
  } catch (error) {
    if (!isPublicBookingPage && error.statusCode === 401) {
      signedOut = true;
      state = null;
    } else {
      throw error;
    }
  }
}
render();
