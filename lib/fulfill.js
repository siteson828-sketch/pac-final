import { createHash } from 'node:crypto';
import { CATALOG } from './printful-catalog';
import { retrievePaymentIntent } from './stripe';
import { printfulFetch, resolveCatalogVariant, hasPrintfulKey } from './printful';
import { notifyOrderSms } from './smsOrder';

// Paid-order safety net.
//
// Problem this solves: the browser used to be the ONLY thing that sent a paid
// order to Printful. If the customer closed the tab (or Printful hiccuped)
// right after paying, the card was charged and nothing shipped.
//
// Now every paid order is (1) saved server-side in `pending_orders` when the
// PaymentIntent is created, and (2) fulfilled by ONE guarded function that can be
// triggered by the browser, the Stripe webhook, or the reconcile cron. An atomic
// claim and a unique Printful external ID protect against duplicate orders.
// Older attempts without an external ID are held for manual reconciliation.

export async function ensureFulfillTables(sql) {
  await sql`CREATE TABLE IF NOT EXISTS pending_orders (
    payment_intent_id TEXT PRIMARY KEY,
    created_at TIMESTAMP DEFAULT NOW(),
    claimed_at TIMESTAMP,
    status TEXT DEFAULT 'pending',
    attempts INT DEFAULT 0,
    last_error TEXT,
    user_id TEXT,
    product TEXT, size TEXT, quantity INT,
    print_url TEXT, work_title TEXT, retail_price TEXT,
    recipient JSONB, gift JSONB
  )`;
  await sql`CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    created_at TIMESTAMP DEFAULT NOW(),
    product TEXT, size TEXT, material TEXT, frame TEXT, quantity INT,
    print_url TEXT, work_title TEXT, retail_price TEXT,
    recipient JSONB,
    printful_order_id TEXT, printful_status TEXT,
    status TEXT, error TEXT
  )`;
  await sql`ALTER TABLE pending_orders ADD COLUMN IF NOT EXISTS external_order_id TEXT`;
  await sql`ALTER TABLE pending_orders ADD COLUMN IF NOT EXISTS amount_cents INT`;
  await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_intent_id TEXT`;
  await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status TEXT`;
  // One Printful order per payment, enforced by the database too. Best effort:
  // skipped silently if old duplicate rows already exist.
  try {
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS orders_pi_printful_uniq
              ON orders (payment_intent_id) WHERE printful_order_id IS NOT NULL`;
  } catch (e) {}
}

// Printful permits at most 32 characters. A stable 112-bit fingerprint avoids
// depending on the length of a Stripe ID and never changes across retries.
export function externalOrderId(piId) {
  return 'gac-' + createHash('sha256').update(piId).digest('hex').slice(0, 28);
}

// Save the order details at payment start. First writer wins (ON CONFLICT DO
// NOTHING) so a later browser call can't overwrite what the server stored.
export async function savePendingOrder(sql, p) {
  await ensureFulfillTables(sql);
  await sql`INSERT INTO pending_orders
    (payment_intent_id, user_id, product, size, quantity, print_url, work_title, retail_price, recipient, gift, external_order_id, amount_cents)
    VALUES (${p.payment_intent_id}, ${p.user_id ? String(p.user_id) : null}, ${p.product}, ${p.size || ''},
            ${p.quantity || 1}, ${p.print_url}, ${p.work || ''}, ${p.retail_price || null},
            ${JSON.stringify(p.recipient)}, ${JSON.stringify(p.gift || {})}, ${externalOrderId(p.payment_intent_id)}, ${p.amount_cents})
    ON CONFLICT (payment_intent_id) DO NOTHING`;
  // Never hand out payment credentials unless the authoritative record exists.
  const rows = await sql`SELECT user_id, amount_cents, external_order_id FROM pending_orders WHERE payment_intent_id=${p.payment_intent_id}`;
  if (rows.length !== 1 || rows[0].user_id !== String(p.user_id) ||
      Number(rows[0].amount_cents) !== p.amount_cents || rows[0].external_order_id !== externalOrderId(p.payment_intent_id)) {
    throw new Error('Pending order could not be verified');
  }
}

// Submit one PAID order to Printful, exactly once. Safe to call repeatedly and
// concurrently. `deps` exists only so tests can stub Stripe/Printful.
export async function fulfillPaidOrder(sql, piId, deps = {}) {
  const d = { retrievePaymentIntent, resolveCatalogVariant, printfulFetch, hasPrintfulKey, ...deps };
  await ensureFulfillTables(sql);

  // Already sent to Printful for this payment? Done.
  const done = await sql`SELECT id, printful_order_id, printful_status FROM orders
                         WHERE payment_intent_id=${piId} AND printful_order_id IS NOT NULL LIMIT 1`;
  if (done.length) {
    // Older code could mark a draft as fulfilled. Keep its remote ID and
    // flag the order for operator review instead of submitting a duplicate.
    if (!['pending', 'inprocess', 'partial', 'fulfilled'].includes(done[0].printful_status)) {
      await sql`UPDATE pending_orders SET status='needs_review', last_error='Existing Printful order requires status review' WHERE payment_intent_id=${piId}`;
      return { ok: false, reason: 'existing_order_needs_review' };
    }
    await sql`UPDATE pending_orders SET status='fulfilled' WHERE payment_intent_id=${piId} AND status<>'fulfilled'`;
    return { ok: true, already: true, orderId: done[0].id, printful_order_id: done[0].printful_order_id };
  }

  // Atomic claim: only one caller wins. A claim abandoned >3 minutes ago (a
  // crashed function) can be taken over.
  const claimed = await sql`UPDATE pending_orders
    SET status='processing', claimed_at=NOW(), attempts=attempts+1
    WHERE payment_intent_id=${piId}
      AND (status IN ('pending','failed') OR (status='processing' AND claimed_at < NOW() - INTERVAL '3 minutes'))
    RETURNING *`;
  if (!claimed.length) {
    const ex = await sql`SELECT status FROM pending_orders WHERE payment_intent_id=${piId}`;
    if (!ex.length) return { ok: false, reason: 'no_pending', retry: true };
    if (ex[0].status === 'needs_review') return { ok: false, reason: 'needs_review', retry: false };
    if (ex[0].status === 'fulfilled') {
      await sql`UPDATE pending_orders SET status='needs_review', last_error='Fulfilled without a local Printful order record' WHERE payment_intent_id=${piId} AND status='fulfilled'`;
      return { ok: false, reason: 'missing_fulfillment_record' };
    }
    if (ex[0].status !== 'processing') return { ok: false, reason: ex[0].status };
    return { ok: true, inProgress: true };
  }
  const row = claimed[0];

  const setStatus = (status, err, undoAttempt) => sql`UPDATE pending_orders
    SET status=${status}, last_error=${err || null},
        attempts = attempts - ${undoAttempt ? 1 : 0}
    WHERE payment_intent_id=${piId} AND status='processing' AND attempts=${row.attempts}`;

  try {
    const pi = await d.retrievePaymentIntent(piId);
    if (pi?.status !== 'succeeded') {
      await setStatus(pi?.status === 'canceled' ? 'abandoned' : 'pending', `payment ${pi?.status || 'unknown'}`, true);
      return { ok: false, reason: 'not_paid', status: pi?.status };
    }
    // A legacy attempt may already have reached Printful without an external
    // identifier. Do not automatically resubmit it; an operator must reconcile.
    if (!row.external_order_id) {
      await setStatus('needs_review', 'Legacy paid order: match against Printful before resubmission');
      return { ok: false, reason: 'legacy_needs_review' };
    }
    // Stripe test-mode payments must never trigger a real Printful charge.
    if (pi.livemode !== true) {
      await setStatus('needs_review', 'Test-mode payment; live fulfillment blocked');
      return { ok: false, reason: 'test_payment' };
    }
    if (pi.currency !== 'usd' || !Number.isInteger(row.amount_cents) ||
        pi.amount_received !== row.amount_cents || pi.metadata?.order_user_id !== row.user_id) {
      await setStatus('needs_review', 'Payment amount, currency or owner does not match saved order');
      return { ok: false, reason: 'payment_mismatch' };
    }
    if (!d.hasPrintfulKey()) {
      await setStatus('failed', 'PRINTFUL_API_KEY not set');
      return { ok: false, reason: 'no_printful_key', retry: true, error: 'PRINTFUL_API_KEY not set' };
    }
    const cfg = CATALOG[row.product];
    if (!cfg) {
      await setStatus('failed', `unknown product ${row.product}`);
      return { ok: false, reason: 'bad_product', error: `unknown product ${row.product}` };
    }

    // A GET before POST also recovers a previous successful creation whose
    // response or database write was lost. Only a real HTTP 404 allows creation.
    const externalPath = '/orders/@' + encodeURIComponent(row.external_order_id);
    let pf;
    try {
      pf = await d.printfulFetch(externalPath);
    } catch (e) {
      if (e.status !== 404) throw e;
    }
    const variant = pf ? null : await d.resolveCatalogVariant(cfg.printfulProductId, row.size);
    if (!pf && (!variant || variant.error)) {
      const msg = `Could not map "${row.product} / ${row.size || '(no size)'}" to a Printful variant`;
      await setStatus('failed', msg);
      return { ok: false, reason: 'variant', retry: true, error: msg };
    }

    const r = row.recipient || {};
    const g = row.gift || {};
    const payload = pf ? null : {
      external_id: row.external_order_id,
      recipient: {
        name: r.name, email: r.email || undefined, phone: r.phone || undefined,
        address1: r.address1, city: r.city, state_code: r.state_code || undefined,
        country_code: r.country_code, zip: r.zip,
      },
      items: [{
        variant_id: variant.variant_id,
        quantity: row.quantity || 1,
        files: [{ url: row.print_url }],
        retail_price: row.retail_price || undefined,
        name: `${row.work_title || row.product}${row.size ? ` — ${row.size}` : ''} (${row.product})`,
      }],
      gift: g.message ? {
        subject: g.occasion ? String(g.occasion).replace(/_/g, ' ') : 'A gift for you',
        message: g.message + (g.recipient ? '\n\nFor: ' + g.recipient : ''),
      } : undefined,
    };

    // Confirm is a query parameter in Printful v1, not a JSON body property.
    // Never use update_existing: a retry must not mutate an existing order.
    if (!pf) pf = await d.printfulFetch('/orders?confirm=1', { method: 'POST', body: payload });
    if (!pf?.id || pf.external_id !== row.external_order_id) throw new Error('Unexpected Printful order response');
    // Printful may return a held order to draft after calculating costs.
    // Confirm the same persisted order, not a newly created one.
    if (pf.status === 'draft') {
      pf = await d.printfulFetch(externalPath + '/confirm', { method: 'POST' });
    }
    if (!pf?.id || pf.external_id !== row.external_order_id) throw new Error('Unexpected Printful confirmation response');
    if (!['pending', 'inprocess', 'partial', 'fulfilled'].includes(pf.status)) {
      if (['failed', 'canceled'].includes(pf.status)) {
        await setStatus('needs_review', `Printful order ${pf.id}: ${pf.status}`);
        return { ok: false, reason: 'printful_needs_review' };
      }
      await setStatus('failed', `Printful order ${pf.id} awaiting confirmation: ${pf.status || 'unknown'}`);
      return { ok: false, reason: 'printful_not_confirmed', retry: true };
    }

    let orderId;
    let inserted = false;
    {
      const ins = await sql`INSERT INTO orders
        (product,size,quantity,print_url,work_title,retail_price,recipient,printful_order_id,printful_status,status,payment_intent_id,payment_status)
        VALUES (${row.product},${row.size || ''},${row.quantity || 1},${row.print_url},${row.work_title || ''},${row.retail_price},
                ${JSON.stringify(r)},${String(pf.id)},${pf.status || null},'order_confirmed',${piId},'succeeded')
        ON CONFLICT (payment_intent_id) WHERE printful_order_id IS NOT NULL DO NOTHING
        RETURNING id`;
      if (ins.length) { orderId = ins[0].id; inserted = true; }
      else {
        const existing = await sql`SELECT id, printful_order_id FROM orders WHERE payment_intent_id=${piId} AND printful_order_id IS NOT NULL LIMIT 1`;
        if (existing[0]?.printful_order_id !== String(pf.id)) throw new Error('Conflicting local fulfillment record');
        orderId = existing[0].id;
      }
      if (!orderId) throw new Error('Order record not persisted');
    }
    await setStatus('fulfilled', null);
    if (inserted) await notifyOrderSms(r, row.work_title || row.product); // best effort, never throws
    return { ok: true, orderId, printful_order_id: pf.id, printful_status: pf.status, retail_price: row.retail_price };
  } catch (e) {
    await setStatus('failed', String(e.message || e).slice(0, 500));
    return { ok: false, reason: 'error', retry: true, error: e.message };
  }
}
