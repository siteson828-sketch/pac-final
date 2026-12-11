import { db, ensureSmsTables, normalizePhone, sendSms, smsConfigured, inSendWindow } from '../../lib/sms';
import { printfulFetch, hasPrintfulKey } from '../../lib/printful';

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
  const rows = await sql`SELECT id, printful_order_id, recipient, work_title FROM orders
    WHERE printful_order_id IS NOT NULL AND sms_shipped_at IS NULL
      AND recipient->>'sms_updates' = 'true' AND created_at > NOW() - INTERVAL '30 days' LIMIT 50`;
  const out = { checked: 0, sent: 0 };
  for (const o of rows) {
    out.checked++;
    try {
      const pf = await printfulFetch(`/orders/${encodeURIComponent(o.printful_order_id)}`);
      const order = pf?.result || pf || {};
      if (order.status !== 'fulfilled') continue; // not shipped yet
      const r = typeof o.recipient === 'string' ? JSON.parse(o.recipient) : (o.recipient || {});
      const phone = normalizePhone(r.phone);
      if (!phone) { await sql`UPDATE orders SET sms_shipped_at = NOW() WHERE id = ${o.id}`; continue; }
      const track = order.shipments?.[0]?.tracking_url;
      const first = String(r.name || '').trim().split(/\s+/)[0];
      const sent = await sendSms(phone, `Great Art Classics: ${first ? first + ', ' : ''}your order shipped!${track ? ' Track it: ' + track : ''} Msg&data rates may apply. Reply STOP to opt out.`, { marketing: false });
      if (sent.ok || sent.reason === 'opted_out') {
        await sql`UPDATE orders SET sms_shipped_at = NOW() WHERE id = ${o.id}`;
        if (sent.ok) out.sent++;
      }
    } catch (e) { /* try again next run */ }
  }
  return res.status(200).json(out);
}
