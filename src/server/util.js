import { defaultSettings } from './seed.js';

export function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

export function cents(price) {
  return Math.round(Number(price || 0) * 100);
}

export function slugify(value, fallback = 'user') {
  const slug = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return slug || fallback;
}

export function schedulingMode(value) {
  return ['individual', 'group', 'collective', 'round-robin'].includes(value) ? value : 'individual';
}

export function eventFormat(value, mode = 'individual') {
  if (['one-on-one', 'group', 'collective', 'round-robin'].includes(value)) return value;
  if (mode === 'group' || mode === 'collective' || mode === 'round-robin') return mode;
  return 'one-on-one';
}

export function deepMerge(base, override = {}) {
  const output = Array.isArray(base) ? [...base] : { ...base };
  for (const [key, value] of Object.entries(override || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value) && base?.[key] && typeof base[key] === 'object' && !Array.isArray(base[key])) {
      output[key] = deepMerge(base[key], value);
    } else if (value !== undefined) {
      output[key] = value;
    }
  }
  return output;
}

export function normalizeSettings(settings = {}) {
  return deepMerge(defaultSettings, settings);
}
