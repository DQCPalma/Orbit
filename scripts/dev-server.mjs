// Local development server: forces the JSON provider and mock OAuth so the
// preview never touches production Supabase or real OAuth apps. Real secrets in
// .env are ignored here. Use `node server.js` for a production-shaped run.
process.env.DATABASE_PROVIDER = 'json';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.GOOGLE_OAUTH_MODE = process.env.GOOGLE_OAUTH_MODE || 'mock';
process.env.INTEGRATION_OAUTH_MODE = process.env.INTEGRATION_OAUTH_MODE || 'mock';
process.env.ORBIT_SESSION_SECRET = process.env.ORBIT_SESSION_SECRET || 'orbit-local-dev-secret';
process.env.PORT = process.env.PORT || '4173';

await import('../server.js');
