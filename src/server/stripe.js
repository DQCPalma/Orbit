import crypto from 'node:crypto';
import { appUrl, databaseProvider, stripeSecretKey, stripeWebhookSecret } from './config.js';
import { cents, normalizeSettings } from './util.js';
import { supabaseRequest, optionalSupabaseRequest } from './supabase.js';
import { bookingManageToken, publicBookingManageLink } from './email.js';

export function verifyStripeSignature(raw, signatureHeader) {
  if (!stripeWebhookSecret) throw new Error('STRIPE_WEBHOOK_SECRET is not configured.');
  const parts = String(signatureHeader || '').split(',').map(part => part.trim().split('='));
  const timestamp = Number(parts.find(([key]) => key === 't')?.[1]);
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value);
  if (!timestamp || !signatures.length || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) {
    throw new Error('Invalid or expired Stripe signature.');
  }
  const expected = crypto.createHmac('sha256', stripeWebhookSecret).update(`${timestamp}.${raw}`).digest('hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  const matches = signatures.some(signature => {
    const actualBuffer = Buffer.from(signature, 'hex');
    return actualBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
  });
  if (!matches) {
    throw new Error('Invalid Stripe signature.');
  }
}

export function stripeCheckoutEnabled(db) {
  db.settings = normalizeSettings(db.settings);
  return Boolean(stripeSecretKey && db.settings.billing.provider === 'stripe' && db.settings.billing.mode !== 'mock');
}

export function stripeCurrency(db) {
  return String(db.settings?.billing?.currency || 'USD').toLowerCase();
}

export async function createStripeCheckoutSession(db, booking, ev) {
  if (!stripeCheckoutEnabled(db) || Number(ev.price || 0) <= 0) return null;
  const token = bookingManageToken(booking);
  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('success_url', `${appUrl}/api/payments/stripe/success?slug=${encodeURIComponent(db.user.slug)}&booking=${encodeURIComponent(booking.id)}&token=${token}&session_id={CHECKOUT_SESSION_ID}`);
  params.set('cancel_url', publicBookingManageLink(db, booking));
  params.set('customer_email', booking.inviteeEmail);
  params.set('client_reference_id', booking.id);
  params.set('line_items[0][quantity]', '1');
  params.set('line_items[0][price_data][currency]', stripeCurrency(db));
  params.set('line_items[0][price_data][unit_amount]', String(cents(ev.price)));
  params.set('line_items[0][price_data][product_data][name]', ev.name);
  params.set('line_items[0][price_data][product_data][description]', `${ev.duration} minute booking with ${db.user.name}`);
  params.set('metadata[booking_id]', booking.id);
  params.set('metadata[host_user_id]', db.user.id);

  const stripeConnection = db.integrationConnections?.stripe;
  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeSecretKey}`,
      ...(stripeConnection?.accountId ? { 'Stripe-Account': stripeConnection.accountId } : {}),
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `Stripe checkout failed with ${res.status}`);
  return data;
}

export async function recordStripeCheckout(db, booking, checkout, ev) {
  if (databaseProvider !== 'supabase' || !checkout?.id) return;
  const existing = await optionalSupabaseRequest('stripe_checkout_sessions', {
    query: `?stripe_session_id=eq.${encodeURIComponent(checkout.id)}&select=id&limit=1`
  });
  if (existing === null) return;
  const row = {
    owner_user_id: db.user.id,
    booking_id: booking.id,
    stripe_session_id: checkout.id,
    checkout_url: checkout.url || '',
    amount_cents: checkout.amount_total || cents(ev.price),
    currency: checkout.currency || stripeCurrency(db),
    status: checkout.status || 'created',
    payment_status: checkout.payment_status || 'unpaid',
    raw: checkout,
    updated_at: new Date().toISOString()
  };
  if (existing.length) {
    await supabaseRequest('stripe_checkout_sessions', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: row });
  } else {
    await supabaseRequest('stripe_checkout_sessions', { method: 'POST', body: row });
  }
}

export async function recordStripePayment(db, booking, session, paid) {
  if (databaseProvider !== 'supabase') return;
  const paymentIntentId = session.payment_intent || null;
  const query = paymentIntentId
    ? `?provider=eq.stripe&provider_payment_id=eq.${encodeURIComponent(paymentIntentId)}&select=id&limit=1`
    : `?provider=eq.stripe&booking_id=eq.${booking.id}&select=id&limit=1`;
  const existing = await optionalSupabaseRequest('payments', { query });
  if (existing === null) return;
  const row = {
    owner_user_id: db.user.id,
    booking_id: booking.id,
    provider: 'stripe',
    amount_cents: session.amount_total || booking.answers?._payment?.amountCents || 0,
    currency: session.currency || 'usd',
    status: paid ? 'paid' : 'failed',
    provider_payment_id: paymentIntentId
  };
  if (existing.length) {
    await supabaseRequest('payments', { method: 'PATCH', query: `?id=eq.${existing[0].id}`, body: row });
  } else {
    await supabaseRequest('payments', { method: 'POST', body: row });
  }
}

export async function stripeAccountReadiness() {
  if (!stripeSecretKey) return { ready: false, detail: 'Add STRIPE_SECRET_KEY in Vercel.' };
  if (!/^sk_(test|live)_/.test(stripeSecretKey)) return { ready: false, detail: 'STRIPE_SECRET_KEY has an invalid format.' };
  try {
    const response = await fetch('https://api.stripe.com/v1/account', {
      headers: { Authorization: `Bearer ${stripeSecretKey}` },
      signal: AbortSignal.timeout(5000)
    });
    const account = await response.json().catch(() => ({}));
    if (!response.ok) return { ready: false, detail: account.error?.message || `Stripe rejected the API key (${response.status}).` };
    const liveMode = stripeSecretKey.startsWith('sk_live_');
    const accountReady = !liveMode || account.charges_enabled !== false;
    return {
      ready: accountReady,
      detail: `${liveMode ? 'Live' : 'Test'} account ${account.id || ''} is reachable${account.charges_enabled === false ? '; charges are not enabled yet' : ''}.`
    };
  } catch (error) {
    return { ready: false, detail: `Could not reach Stripe: ${error.message}` };
  }
}
