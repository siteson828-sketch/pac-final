import { db, ensureAuthTables } from '../../lib/authdb';
import { constructWebhookEvent, retrieveSubscription } from '../../lib/stripe';
import { ensureGivingTable, recordGiving } from '../../lib/giving';
import { fulfillPaidOrder } from '../../lib/fulfill';

// Stripe webhook: keeps users.tier in sync with subscription lifecycle.
// Requires the RAW body for signature verification, so Next's body parser is off.
export const config = { api: { bodyParser: false } };

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks);
}

function tierForPrice(priceId) {
  if (!priceId) return null;
  if (priceId === process.env.STRIPE_PRICE_EXPLORER) return 'explorer';
  if (priceId === process.env.STRIPE_PRICE_COLLECTOR) return 'collector';
  if (priceId === process.env.STRIPE_PRICE_PATRON) return 'patron';
  return null;
}

const STORE = 'greatartclassics';
const knownTier = tier => ['explorer', 'collector', 'patron'].includes(tier);
const invoicePrice = line => line?.pricing?.price_details?.price || line?.price?.id;
const invoiceSubscription = invoice => invoice?.parent?.subscription_details?.subscription || invoice?.subscription;
const invoiceMetadata = invoice => invoice?.parent?.subscription_details?.metadata || invoice?.subscription_details?.metadata;
const toIso = sec => (sec ? new Date(sec * 1000).toISOString() : null);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  let event;
  try {
    const raw = await readRawBody(req);
    event = constructWebhookEvent(raw, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (e) {
    console.error('stripe-webhook signature error:', e.message);
    return res.status(400).json({ error: `Webhook Error: ${e.message}` });
  }

  // A Stripe account may serve several unrelated stores. Webhook destinations
  // receive account-wide events, so acknowledge foreign events before DB access.
  const obj = event.data?.object;
  if (!obj || event.livemode !== true) return res.status(200).json({ received: true, ignored: true });
  const type = event.type;
  let eventTier = null;
  if (type === 'payment_intent.succeeded') {
    if (obj.metadata?.store !== STORE || !obj.metadata?.product || !obj.metadata?.order_user_id) return res.status(200).json({ received: true, ignored: true });
  } else if (type === 'checkout.session.completed') {
    if (obj.metadata?.store !== STORE || obj.mode !== 'subscription' || obj.payment_status !== 'paid' ||
        !knownTier(obj.metadata?.tier) || !obj.subscription || !/^\d+$/.test(String(obj.client_reference_id || '')) ||
        String(obj.metadata.userId) !== String(obj.client_reference_id)) return res.status(200).json({ received: true, ignored: true });
  } else if (type === 'invoice.payment_succeeded') {
    const tiers = new Set((obj.lines?.data || []).map(line => tierForPrice(invoicePrice(line))).filter(Boolean));
    if (invoiceMetadata(obj)?.store !== STORE || !invoiceSubscription(obj) || tiers.size !== 1 ||
        obj.billing_reason !== 'subscription_cycle') return res.status(200).json({ received: true, ignored: true });
    eventTier = [...tiers][0];
  } else if (type === 'customer.subscription.updated' || type === 'customer.subscription.deleted') {
    if (obj.metadata?.store !== STORE) return res.status(200).json({ received: true, ignored: true });
  } else return res.status(200).json({ received: true, ignored: true });

  // Paid print orders: submit to Printful here too, so the order ships even if the
  // customer's browser never reaches /api/create-order. Idempotent. A 500 makes
  // Stripe retry the delivery automatically (for up to ~3 days).
  if (type === 'payment_intent.succeeded') {
    try {
      const out = await fulfillPaidOrder(db(), event.data.object.id);
      if (!out.ok && (out.retry || out.reason === 'no_pending')) {
        console.error('stripe-webhook: print order fulfillment failed, asking Stripe to retry:', out);
        return res.status(500).json({ error: 'fulfillment failed, retry' });
      }
    } catch (e) {
      console.error('stripe-webhook: print order fulfillment error:', e.message);
      return res.status(500).json({ error: 'fulfillment error, retry' });
    }
    return res.status(200).json({ received: true });
  }

  try {
    const sql = db();
    await ensureAuthTables(sql);
    await ensureGivingTable(sql);

    // The giving ledger has a unique dedupe key, so retries are safe.
    // Propagate write failures instead of acknowledging a lost payment record.
    const logGiving = (args) => recordGiving(sql, args);

    switch (event.type) {
      case 'checkout.session.completed': {
        const userId = parseInt(obj.client_reference_id, 10);
        const tier = obj.metadata?.tier;
        const customerId = obj.customer || null;
        const subId = obj.subscription || null;
        let subEnd = null;
        const sub = await retrieveSubscription(subId);
        const subPrice = sub.items?.data?.[0]?.price?.id;
        if (sub.metadata?.store !== STORE || tierForPrice(subPrice) !== tier ||
            String(sub.metadata?.userId) !== String(userId) || sub.customer !== customerId)
          return res.status(200).json({ received: true, ignored: true });
        subEnd = toIso(sub.current_period_end || sub.items?.data?.[0]?.current_period_end);
        if (Number.isFinite(userId) && tier) {
          await sql`UPDATE users SET tier=${tier}, stripe_customer_id=${customerId},
                    stripe_subscription_id=${subId}, subscription_end=${subEnd} WHERE id=${userId}`;
        }
        // First (signup) payment → giving fund. Dedup by subscription id so a
        // retried delivery of this event can't double-record.
        if (tier) {
          const addr = obj.customer_details?.address || {};
          await logGiving({
            tier,
            subscriberEmail: obj.customer_details?.email || obj.metadata?.email,
            subscriberName: obj.customer_details?.name,
            city: addr.city, state: addr.state, country: addr.country,
            stripeSubscriptionId: subId,
            dedupeKey: subId ? `sub:${subId}:signup` : `sess:${obj.id}`,
          });
        }
        break;
      }
      // Recurring monthly renewals. Only delivered if 'invoice.payment_succeeded'
      // is enabled on the Stripe webhook endpoint; harmless no-op until then.
      // Skipped for the very first invoice (billing_reason 'subscription_create'),
      // which checkout.session.completed already recorded.
      case 'invoice.payment_succeeded': {
        const tier = eventTier;
        if (tier) {
          const addr = obj.customer_address || {};
          await logGiving({
            tier,
            subscriberEmail: obj.customer_email,
            subscriberName: obj.customer_name,
            city: addr.city, state: addr.state, country: addr.country,
            stripeSubscriptionId: invoiceSubscription(obj) || null,
            dedupeKey: `inv:${obj.id}`,
          });
        }
        break;
      }
      case 'customer.subscription.updated': {
        const priceId = obj.items?.data?.[0]?.price?.id;
        const tier = tierForPrice(priceId);
        const active = ['active', 'trialing'].includes(obj.status);
        const newTier = active && tier ? tier : 'free';
        const subEnd = active ? toIso(obj.current_period_end || obj.items?.data?.[0]?.current_period_end) : null;
        await sql`UPDATE users SET tier=${newTier}, subscription_end=${subEnd},
                  stripe_customer_id=COALESCE(stripe_customer_id, ${obj.customer || null})
                  WHERE stripe_subscription_id=${obj.id}`;
        break;
      }
      case 'customer.subscription.deleted': {
        await sql`UPDATE users SET tier='free', subscription_end=NULL
                  WHERE stripe_subscription_id=${obj.id}`;
        break;
      }
      default:
        break;
    }
  } catch (e) {
    console.error('stripe-webhook handler error:', e.message);
    // Acknowledge only after durable processing; Stripe can retry transient
    // failures. Membership and giving writes are idempotent for the same event.
    return res.status(500).json({ error: 'Webhook processing failed; retry' });
  }

  return res.status(200).json({ received: true });
}
