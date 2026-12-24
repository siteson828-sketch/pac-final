import { neon } from '@neondatabase/serverless';
import crypto from 'crypto';

// SMS through SignalHouse (https://docs.signalhouse.io). Marketing texts go ONLY to people
// who ticked the consent box on /sms. Everything here fails closed: no key, SMS_ENABLED not
// "true", opted out, outside the allowed hours, or (during testing) not the test number = no send.
const API = 'https://v2.signalhouse.io';

export const HELP_TEXT = 'Great Art Classics: help at hello@greatartclassics.org. Msg&data rates may apply. Reply STOP to cancel.';
export const STOP_FOOTER = ' Reply STOP to opt out.';

export function smsConfigured() {
  return process.env.SMS_ENABLED === 'true' && !!process.env.SIGNALHOUSE_API_KEY && !!process.env.SIGNALHOUSE_PHONE_NUMBER;
}

// US numbers only. Returns 11 digits starting with 1, or null.
export function normalizePhone(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length === 10) return '1' + d;
  if (d.length === 11 && d[0] === '1') return d;
  return null;
}

// Marketing texts only between 11:00 and 21:00 Eastern, which is 8:00 to 18:00 Pacific at the
// earliest and latest, so it is inside the legal 8am to 9pm window for every continental US number.
export function inSendWindow(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }).format(now));
  return h >= 11 && h < 21;
}

export function db() {
  if (!process.env.DATABASE_URL) return null;
  return neon(process.env.DATABASE_URL);
}

let ensured = false;
export async function ensureSmsTables(sql) {
  if (ensured) return;
  await sql`CREATE TABLE IF NOT EXISTS sms_contacts (
    phone TEXT PRIMARY KEY,
    name TEXT,
    email TEXT,
    consent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    consent_text TEXT,
    consent_source TEXT,
    consent_page TEXT,
    consent_ip TEXT,
    opted_out_at TIMESTAMPTZ,
    consent_marketing BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await sql`ALTER TABLE sms_contacts ADD COLUMN IF NOT EXISTS consent_marketing BOOLEAN NOT NULL DEFAULT TRUE`;
  await sql`CREATE TABLE IF NOT EXISTS sms_sends (
    phone TEXT NOT NULL,
    step TEXT NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    provider_id TEXT,
    PRIMARY KEY (phone, step)
  )`;
  ensured = true;
}

// Returns { ok, reason?, id? }. Never throws.
export async function sendSms(phone, body, { allowOutsideWindow = false, marketing = true } = {}) {
  try {
    if (!smsConfigured()) return { ok: false, reason: 'sms_disabled' };
    const to = normalizePhone(phone);
    if (!to) return { ok: false, reason: 'bad_number' };
    const only = normalizePhone(process.env.SMS_TEST_ONLY_NUMBER || '');
    if (process.env.SMS_TEST_ONLY_NUMBER && to !== only) return { ok: false, reason: 'test_mode' };
    if (!allowOutsideWindow && !inSendWindow()) return { ok: false, reason: 'quiet_hours' };
    const sql = db();
    if (!sql) return { ok: false, reason: 'consent_unavailable' };
    {
      await ensureSmsTables(sql);
      const rows = await sql`SELECT opted_out_at, consent_marketing FROM sms_contacts WHERE phone = ${to}`;
      if (!rows.length) return { ok: false, reason: 'no_consent' };
      if (rows[0].opted_out_at) return { ok: false, reason: 'opted_out' };
      if (marketing && !rows[0].consent_marketing) return { ok: false, reason: 'no_marketing_consent' };
    }
    const r = await fetch(`${API}/message/sms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.SIGNALHOUSE_API_KEY}` },
      body: JSON.stringify({
        senderPhoneNumber: normalizePhone(process.env.SIGNALHOUSE_PHONE_NUMBER) || String(process.env.SIGNALHOUSE_PHONE_NUMBER).replace(/\D/g, ''),
        recipientPhoneNumber: [to],
        messageBody: body,
        filterLandlinesAndInactiveNumbers: true,
      }),
    });
    const j = await r.json().catch(() => ({}));
    // A 201 can still mean the message failed: check enqueuedCount.
    if (!r.ok || !(j.enqueuedCount > 0)) return { ok: false, reason: 'provider_rejected', status: r.status };
    return { ok: true, id: j.insertedMessages?.[0]?._id };
  } catch (e) {
    return { ok: false, reason: 'error' };
  }
}

// X-SignalHouse-Signature is hex HMAC-SHA256 of `${timestamp}.${rawBody}` with the webhook signing secret.
export function verifySignature(rawBody, timestamp, signature, secret) {
  if (!rawBody || !timestamp || !signature || !secret) return false;
  const age = Math.abs(Date.now() - Number(timestamp));
  if (!(age < 5 * 60 * 1000)) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  const a = Buffer.from(expected); const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
