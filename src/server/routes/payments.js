import { stripeSecretKey } from '../config.js';
import { isUuid } from '../util.js';
import { supabaseRequest, optionalSupabaseRequest } from '../supabase.js';
import { bookingManageToken, publicBookingManageLink } from '../email.js';
import { verifyStripeSignature, recordStripePayment } from '../stripe.js';
import { readDb, writeDb, writeAuditLog } from '../data.js';
import { send, redirect, rawBody } from '../http.js';

export async function paymentsRoutes(ctx) {
  const { req, res, url, method, db, userId, actorUserId } = ctx;
    if (method === 'POST' && url.pathname === '/api/payments/stripe/webhook') {
      let event;
      try {
        const raw = await rawBody(req);
        verifyStripeSignature(raw, req.headers['stripe-signature']);
        event = JSON.parse(raw);
        if (!event?.id || !event?.type || !event?.data?.object) throw new Error('Malformed Stripe event.');
  
        const existingEvents = await optionalSupabaseRequest('stripe_webhook_events', {
          query: `?stripe_event_id=eq.${encodeURIComponent(event.id)}&select=id,processed&limit=1`
        });
        if (existingEvents?.[0]?.processed) return send(res, 200, { received: true, duplicate: true });
  
        const session = event.data.object;
        const hostUserId = session.metadata?.host_user_id;
        const bookingId = session.client_reference_id || session.metadata?.booking_id;
        if (isUuid(hostUserId) && bookingId && [
          'checkout.session.completed',
          'checkout.session.async_payment_succeeded',
          'checkout.session.async_payment_failed'
        ].includes(event.type)) {
          const paymentDb = await readDb({ userId: hostUserId });
          const booking = paymentDb.bookings.find(item => item.id === bookingId);
          if (!booking) throw new Error('Stripe booking was not found.');
          const paid = event.type !== 'checkout.session.async_payment_failed' && session.payment_status === 'paid';
          booking.paymentStatus = paid ? 'paid' : 'payment_failed';
          booking.answers ||= {};
          booking.answers._payment = {
            ...(booking.answers._payment || {}),
            provider: 'stripe',
            status: paid ? 'paid' : 'failed',
            checkoutSessionId: session.id,
            paymentIntentId: session.payment_intent || '',
            amountCents: session.amount_total || booking.answers._payment?.amountCents || 0,
            currency: String(session.currency || booking.answers._payment?.currency || 'usd').toUpperCase(),
            updatedAt: new Date().toISOString()
          };
          const saved = await writeDb(paymentDb);
          await recordStripePayment(saved, booking, session, paid);
          await optionalSupabaseRequest('stripe_checkout_sessions', {
            method: 'PATCH',
            query: `?stripe_session_id=eq.${encodeURIComponent(session.id)}`,
            body: {
              status: session.status || 'complete',
              payment_status: session.payment_status || (paid ? 'paid' : 'unpaid'),
              raw: session,
              updated_at: new Date().toISOString()
            }
          });
          await writeAuditLog(saved.user.id, paid ? 'payment.succeeded' : 'payment.failed', 'booking', booking.id, {
            stripeEventId: event.id,
            checkoutSessionId: session.id
          });
        }
  
        if (existingEvents !== null) {
          const eventRow = {
            stripe_event_id: event.id,
            event_type: event.type,
            processed: true,
            payload: event,
            error: null
          };
          if (existingEvents.length) {
            await supabaseRequest('stripe_webhook_events', { method: 'PATCH', query: `?id=eq.${existingEvents[0].id}`, body: eventRow });
          } else {
            await supabaseRequest('stripe_webhook_events', { method: 'POST', body: eventRow });
          }
        }
        return send(res, 200, { received: true });
      } catch (error) {
        if (event?.id) {
          await optionalSupabaseRequest('stripe_webhook_events', {
            method: 'POST',
            body: {
              stripe_event_id: event.id,
              event_type: event.type || 'unknown',
              processed: false,
              payload: event,
              error: error.message
            }
          }).catch(() => null);
        }
        return send(res, 400, { error: error.message });
      }
    }
  
    if (method === 'GET' && url.pathname === '/api/payments/stripe/success') {
      try {
        const slug = url.searchParams.get('slug');
        const bookingId = url.searchParams.get('booking');
        const token = url.searchParams.get('token');
        const sessionId = url.searchParams.get('session_id') || '';
        const paymentDb = await readDb({ slug });
        const booking = paymentDb.bookings.find(b => b.id === bookingId);
        if (!booking || token !== bookingManageToken(booking)) throw new Error('Invalid payment return link.');
        if (stripeSecretKey && sessionId) {
          const stripeRes = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
            headers: { Authorization: `Bearer ${stripeSecretKey}` }
          });
          const stripeSession = await stripeRes.json().catch(() => ({}));
          if (!stripeRes.ok) throw new Error(stripeSession.error?.message || 'Could not verify Stripe payment.');
          if (stripeSession.client_reference_id !== booking.id || stripeSession.payment_status !== 'paid') {
            throw new Error('Stripe payment has not been completed.');
          }
        }
        booking.paymentStatus = 'paid';
        booking.answers ||= {};
        booking.answers._payment = {
          ...(booking.answers._payment || {}),
          provider: 'stripe',
          status: 'paid',
          checkoutSessionId: sessionId,
          paidAt: new Date().toISOString()
        };
        const saved = await writeDb(paymentDb);
        const savedBooking = saved.bookings.find(b => b.id === booking.id) || booking;
        return redirect(res, `${publicBookingManageLink(saved, savedBooking)}&payment=success`);
      } catch (error) {
        return send(res, 400, { error: error.message });
      }
    }
  
}
