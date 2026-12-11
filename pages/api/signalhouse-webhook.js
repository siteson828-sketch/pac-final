import { db, ensureSmsTables, normalizePhone, sendSms, verifySignature, HELP_TEXT } from '../../lib/sms';

export const config = { api: { bodyParser: false } };

// Receives SignalHouse events: inbound replies (STOP / START / HELP) and delivery failures.
// Signed with HMAC-SHA256; requests without a valid signature are rejected.
async function raw(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}
const STOP = /^\s*(stop|stopall|unsubscribe|cancel|end|quit)\s*[.!]?\s*$/i;
const START = /^\s*(start|unstop|yes)\s*[.!]?\s*$/i;
const HELP = /^\s*help\s*[.!]?\s*$/i;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const secret = process.env.SIGNALHOUSE_WEBHOOK_SECRET;
  if (!secret) return res.status(503).end();
  const body = await raw(req);
  if (!verifySignature(body, req.headers['x-signalhouse-timestamp'], req.headers['x-signalhouse-signature'], secret)) {
    return res.status(401).end();
  }
  let evt; try { evt = JSON.parse(body); } catch (e) { return res.status(400).end(); }
  const sql = db();
  try {
    const m = evt?.metaData?.Message || {};
    if (sql) await ensureSmsTables(sql);
    if (evt.event === 'MESSAGE_RECEIVED' && sql) {
      const from = normalizePhone(m.senderPhoneNumber);
      const text = String(m.messageBody || '');
      if (from && STOP.test(text)) await sql`UPDATE sms_contacts SET opted_out_at = NOW() WHERE phone = ${from}`;
      else if (from && START.test(text)) await sql`UPDATE sms_contacts SET opted_out_at = NULL WHERE phone = ${from} AND consent_at IS NOT NULL`;
      else if (from && HELP.test(text)) await sendSms(from, HELP_TEXT, { allowOutsideWindow: true });
    } else if (evt.event === 'MESSAGE_FAILED' && sql) {
      const to = normalizePhone(Array.isArray(m.recipientPhoneNumber) ? m.recipientPhoneNumber[0] : m.recipientPhoneNumber);
      if (to && /OUT/i.test(String(m.successOrFailureReason || m.errorCode || ''))) {
        await sql`UPDATE sms_contacts SET opted_out_at = NOW() WHERE phone = ${to}`;
      }
    }
  } catch (e) { /* always acknowledge so SignalHouse does not hammer retries */ }
  return res.status(200).json({ ok: true });
}
