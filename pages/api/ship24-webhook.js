import { neon } from '@neondatabase/serverless';
import { bearerMatches, isDelivered } from '../../lib/ship24';

// Ship24 tracking updates. When a tracked order reports delivered, mark the order. The hourly
// /api/sms-order-updates job then sends the "delivered" text (inside the allowed hours, once).
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!bearerMatches(req.headers.authorization, process.env.SHIP24_WEBHOOK_SECRET)) return res.status(401).end();
  try {
    const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
    if (sql) {
      await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ`;
      for (const t of (req.body?.trackings || [])) {
        const ref = String(t?.tracker?.shipmentReference || '');
        const m = /^order-(\d+)$/.exec(ref);
        if (m && isDelivered(t)) await sql`UPDATE orders SET delivered_at = NOW() WHERE id = ${Number(m[1])} AND delivered_at IS NULL`;
      }
    }
  } catch (e) { /* acknowledge anyway; Ship24 resends only on non-2xx */ }
  return res.status(200).json({ ok: true });
}
