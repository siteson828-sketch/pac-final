import { db, ensureSmsTables, normalizePhone, sendSms, smsConfigured } from '../../lib/sms';
import { sendEmail, emailShell, hasEmail } from '../../lib/email';
import { printfulFetch, hasPrintfulKey } from '../../lib/printful';
import { createTracker, ship24Configured } from '../../lib/ship24';

export const dynamic = 'force-dynamic';
export const config = { maxDuration: 120 };

// Order updates: "shipped" (with tracking link) and "delivered". Each customer gets ONE channel:
//   text   if they ticked the optional order-update box at checkout (and have not texted STOP);
//   email  otherwise (an order update, not marketing, so no opt-in is needed).
// Polls Printful for each recent order and registers shipped orders with Ship24 so delivery is
// detected (the Ship24 webhook sets delivered_at). Safe to rerun: sms_shipped_at / sms_delivered_at
// make each message once per order. (Column names say "sms" for historical reasons; they cover both channels.)
// Auth: Vercel Cron bearer (CRON_SECRET).
const NOTIFY_FROM = '2026-12-11T22:00:00Z'; // only orders placed after this go live, never old ones

const link = (u) => `<a href="${u}" style="color:#B8942A;">${u}</a>`;

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();
  if (!hasPrintfulKey()) return res.status(200).json({ skipped: 'not_configured' });
  const sql = db(); if (!sql) return res.status(200).json({ skipped: 'no_db' });
  await ensureSmsTables(sql);
  await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS sms_shipped_at TIMESTAMPTZ`;
  await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS ship24_tracker_at TIMESTAMPTZ`;
  await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ`;
  await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS sms_delivered_at TIMESTAMPTZ`;
  const out = { checked: 0, shipped_sent: 0, trackers: 0, delivered_sent: 0, by_email: 0 };
  const tracking = ship24Configured();

  const rows = await sql`SELECT id, printful_order_id, recipient, work_title FROM orders
    WHERE printful_order_id IS NOT NULL AND created_at > ${NOTIFY_FROM}::timestamptz AND created_at > NOW() - INTERVAL '45 days'
      AND (sms_shipped_at IS NULL OR ship24_tracker_at IS NULL OR (delivered_at IS NOT NULL AND sms_delivered_at IS NULL))
    ORDER BY id LIMIT 50`;
  for (const o of rows) {
    out.checked++;
    try {
      const r = typeof o.recipient === 'string' ? JSON.parse(o.recipient) : (o.recipient || {});
      const phone = normalizePhone(r.phone);
      const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(r.email || '')) ? String(r.email).trim() : null;
      const wantsText = r.sms_updates === true && !!phone && smsConfigured();
      const first = String(r.name || '').trim().split(/\s+/)[0];
      let order = null;
      const loadOrder = async () => { if (!order) { const pf = await printfulFetch(`/orders/${encodeURIComponent(o.printful_order_id)}`); order = pf?.result || pf || {}; } return order; };

      // Sends one update: text if opted in, otherwise (or if they texted STOP) email.
      // Returns true when handled, false to retry on a later run (e.g. outside sending hours).
      const notify = async (smsBody, subject, html) => {
        if (wantsText) {
          const sent = await sendSms(phone, smsBody, { marketing: false });
          if (sent.ok) return 'sms';
          if (sent.reason !== 'opted_out') return false; // quiet hours, test mode, etc: retry later
        }
        if (email && hasEmail()) {
          const e = await sendEmail({ to: email, subject, html: emailShell(html, email, { transactional: true }) });
          return e.ok ? 'email' : false;
        }
        if (!email && !(r.sms_updates === true && phone)) return 'none'; // nobody to tell
        return false;
      };

      const row = (await sql`SELECT sms_shipped_at, ship24_tracker_at, delivered_at, sms_delivered_at FROM orders WHERE id = ${o.id}`)[0] || {};

      // 1) shipped
      if (!row.sms_shipped_at) {
        const od = await loadOrder();
        if (od.status !== 'fulfilled') continue; // not shipped yet
        const track = od.shipments?.[0]?.tracking_url;
        const how = await notify(
          `Great Art Classics: ${first ? first + ', ' : ''}your order shipped!${track ? ' Track it: ' + track : ''} Msg&data rates may apply. Reply STOP to opt out.`,
          'Your Great Art Classics order has shipped',
          `<p style="font-size:15px;line-height:1.8;">${first ? first + ', your' : 'Your'} order${o.work_title ? ' (' + String(o.work_title).replace(/[<>&]/g, '') + ')' : ''} has shipped.${track ? ' Track it here: ' + link(track) : ''}</p><p style="font-size:14px;color:#B0A898;">Thank you for supporting kids and teachers in North Carolina as they recover from Hurricane Helene.</p>`);
        if (!how) continue;
        await sql`UPDATE orders SET sms_shipped_at = NOW() WHERE id = ${o.id}`;
        if (how === 'sms') out.shipped_sent++; else if (how === 'email') out.by_email++;
      }
      // 2) register the tracking number so delivery can be detected
      if (tracking && !row.ship24_tracker_at) {
        const od = await loadOrder();
        const num = od.shipments?.[0]?.tracking_number;
        if (num && await createTracker(num, o.id)) { await sql`UPDATE orders SET ship24_tracker_at = NOW() WHERE id = ${o.id}`; out.trackers++; }
      }
      // 3) delivered (the Ship24 webhook set delivered_at)
      if (row.delivered_at && !row.sms_delivered_at) {
        const how = await notify(
          `Great Art Classics: ${first ? first + ', ' : ''}your order was delivered. We hope you love it! Your support helps NC kids & teachers recover from Helene. Reply STOP to opt out.`,
          'Your Great Art Classics order was delivered',
          `<p style="font-size:15px;line-height:1.8;">${first ? first + ', your' : 'Your'} order was delivered. We hope you love it!</p><p style="font-size:14px;color:#B0A898;">Every order helps kids and teachers in North Carolina recover from Hurricane Helene. <a href="https://www.greatartclassics.org/mission" style="color:#B8942A;">Read our mission</a>.</p>`);
        if (how) {
          await sql`UPDATE orders SET sms_delivered_at = NOW() WHERE id = ${o.id}`;
          if (how === 'sms') out.delivered_sent++; else if (how === 'email') out.by_email++;
        }
      }
    } catch (e) { /* try again next run */ }
  }
  return res.status(200).json(out);
}
