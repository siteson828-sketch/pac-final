import { db, ensureSmsTables, normalizePhone, sendSms, smsConfigured, inSendWindow } from '../../lib/sms';
import { printfulFetch, hasPrintfulKey } from '../../lib/printful';
import { createTracker, ship24Configured } from '../../lib/ship24';

export const dynamic = 'force-dynamic';
export const config = { maxDuration: 120 };

// "Your order shipped" texts, only for orders where the customer ticked the optional order-update
// box at checkout. Polls Printful for each recent confirmed order and texts once when it is fulfilled.
// Auth: Vercel Cron bearer (CRON_SECRET). Safe to rerun: sms_shipped_at makes each order one text.
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();
  if (!smsConfigured() || !hasPrintfulKey()) return res.status(200).json({ skipped: 'not_configured' });
  if (!inSendWindow()) return res.status(200).json({ skipped: 'quiet_hours' });
  const sql = db(); if (!sql) return res.status(200).json({ skipped: 'no_db' });
  await ensureSmsTables(sql);
  await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS sms_shipped_at TIMESTAMPTZ`;
  await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS ship24_tracker_at TIMESTAMPTZ`;
  await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ`;
  await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS sms_delivered_at TIMESTAMPTZ`;
  const out = { checked: 0, shipped_sent: 0, trackers: 0, delivered_sent: 0 };
  const tracking = ship24Configured();

  // Orders that still need a shipped text, a tracker, or a delivered text.
  const rows = await sql`SELECT id, printful_order_id, recipient FROM orders
    WHERE printful_order_id IS NOT NULL AND recipient->>'sms_updates' = 'true'
      AND created_at > NOW() - INTERVAL '45 days'
      AND (sms_shipped_at IS NULL OR (ship24_tracker_at IS NULL) OR (delivered_at IS NOT NULL AND sms_delivered_at IS NULL))
    LIMIT 50`;
  for (const o of rows) {
    out.checked++;
    try {
      const r = typeof o.recipient === 'string' ? JSON.parse(o.recipient) : (o.recipient || {});
      const phone = normalizePhone(r.phone);
      const first = String(r.name || '').trim().split(/\s+/)[0];
      let order = null;
      const loadOrder = async () => { if (!order) { const pf = await printfulFetch(`/orders/${encodeURIComponent(o.printful_order_id)}`); order = pf?.result || pf || {}; } return order; };

      // 1) shipped text
      const row = (await sql`SELECT sms_shipped_at, ship24_tracker_at, delivered_at, sms_delivered_at FROM orders WHERE id = ${o.id}`)[0] || {};
      if (!row.sms_shipped_at) {
        const od = await loadOrder();
        if (od.status !== 'fulfilled') continue; // not shipped yet
        const track = od.shipments?.[0]?.tracking_url;
        if (!phone) { await sql`UPDATE orders SET sms_shipped_at = NOW() WHERE id = ${o.id}`; continue; }
        const sent = await sendSms(phone, `Great Art Classics: ${first ? first + ', ' : ''}your order shipped!${track ? ' Track it: ' + track : ''} Msg&data rates may apply. Reply STOP to opt out.`, { marketing: false });
        if (sent.ok || sent.reason === 'opted_out') {
          await sql`UPDATE orders SET sms_shipped_at = NOW() WHERE id = ${o.id}`;
          if (sent.ok) out.shipped_sent++;
        } else continue;
      }
      // 2) register the tracking number so delivery can be detected
      if (tracking && !row.ship24_tracker_at) {
        const od = await loadOrder();
        const num = od.shipments?.[0]?.tracking_number;
        if (num && await createTracker(num, o.id)) { await sql`UPDATE orders SET ship24_tracker_at = NOW() WHERE id = ${o.id}`; out.trackers++; }
      }
      // 3) delivered text (the webhook set delivered_at)
      if (row.delivered_at && !row.sms_delivered_at && phone) {
        const sent = await sendSms(phone, `Great Art Classics: ${first ? first + ', ' : ''}your order was delivered. We hope you love it! Your support helps NC kids & teachers recover from Helene. Reply STOP to opt out.`, { marketing: false });
        if (sent.ok || sent.reason === 'opted_out') {
          await sql`UPDATE orders SET sms_delivered_at = NOW() WHERE id = ${o.id}`;
          if (sent.ok) out.delivered_sent++;
        }
      }
    } catch (e) { /* try again next run */ }
  }
  return res.status(200).json(out);
}
