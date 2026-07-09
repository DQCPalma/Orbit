import { supabaseUrl, supabaseServiceRoleKey, supabaseAnonKey } from './config.js';

function supabaseHeaders(extra = {}) {
  if (!supabaseUrl || !supabaseServiceRoleKey) throw new Error('Supabase is not configured.');
  return {
    apikey: supabaseServiceRoleKey,
    Authorization: `Bearer ${supabaseServiceRoleKey}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

export async function supabaseRequest(table, { method = 'GET', query = '', body: payload, headers = {} } = {}) {
  const res = await fetch(`${supabaseUrl}/rest/v1/${table}${query}`, {
    method,
    headers: supabaseHeaders(method === 'POST' || method === 'PATCH' ? { Prefer: 'return=representation', ...headers } : headers),
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const error = new Error(data?.message || data?.error || `Supabase ${table} request failed with ${res.status}`);
    error.statusCode = res.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}

export async function optionalSupabaseRequest(table, options = {}) {
  if (!supabaseUrl || !supabaseServiceRoleKey) return null;
  try {
    return await supabaseRequest(table, options);
  } catch (error) {
    if (error.statusCode === 404 || ['PGRST205', '42P01'].includes(error.code)) return null;
    throw error;
  }
}

export async function supabaseAuthRequest(endpoint, { method = 'GET', body: payload, accessToken = '', query = '' } = {}) {
  if (!supabaseUrl || !supabaseServiceRoleKey) throw new Error('Supabase Auth is not configured.');
  const response = await fetch(`${supabaseUrl}/auth/v1/${endpoint}${query}`, {
    method,
    headers: {
      apikey: supabaseAnonKey || supabaseServiceRoleKey,
      Authorization: `Bearer ${accessToken || supabaseServiceRoleKey}`,
      'Content-Type': 'application/json'
    },
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.msg || data.message || data.error_description || data.error || `Authentication failed (${response.status}).`);
    error.statusCode = response.status;
    error.code = data.error_code || data.code;
    throw error;
  }
  return data;
}
