import { db, ensureSmsTables, sendSms, inSendWindow, smsConfigured } from '../../lib/sms';

export const dynamic = 'force-dynamic';
export const config = { maxDuration: 120 };

// Scheduled marketing texts for opted-in contacts: day 1, day 3, then weekly on Mondays.
// Each step is sent to a contact at most once (sms_sends primary key). sendSms re-checks consent,
// opt-out, quiet hours and test mode for every message.
// Auth: Vercel Cron bearer (CRON_SECRET).
const STEPS = {
  day1: { afterHours: 20, text: (n) => `Great Art Classics: ${n ? n + ', ' : ''}browse 2M+ museum artworks and find one to love: https://www.greatartclassics.org/viewer Reply STOP to opt out.` },
  day3: { afterHours: 68, text: (n) => `Great Art Classics: ${n ? n + ', ' : ''}holiday gifts made from the world's great art. Every order helps NC kids & teachers recover from Helene: https://www.greatartclassics.org/holiday Reply STOP to opt out.` },
};

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();
  if (!smsConfigured()) return res.status(200).json({ skipped: 'sms_disabled' });
  if (!inSendWindow()) return res.status(200).json({ skipped: 'quiet_hours' });
  const sql = db(); if (!sql) return res.status(200).json({ skipped: 'no_db' });
  await ensureSmsTables(sql);
  const out = { sent: 0, skipped: 0 };
  const step = String(req.query.type || '');
  let rows = [];
  if (STEPS[step]) {
    rows = await sql`SELECT c.phone, c.name FROM sms_contacts c
      WHERE c.opted_out_at IS NULL AND c.consent_marketing AND c.consent_at < NOW() - (${STEPS[step].afterHours} || ' hours')::interval
        AND NOT EXISTS (SELECT 1 FROM sms_sends s WHERE s.phone = c.phone AND s.step = ${step}) LIMIT 200`;
  } else if (step === 'weekly') {
    const key = 'weekly-' + new Date().toISOString().slice(0, 10);
    rows = await sql`SELECT c.phone, c.name FROM sms_contacts c
      WHERE c.opted_out_at IS NULL AND c.consent_marketing AND c.consent_at < NOW() - interval '7 days'
        AND NOT EXISTS (SELECT 1 FROM sms_sends s WHERE s.phone = c.phone AND s.step = ${key}) LIMIT 200`;
    STEPS[key] = { text: (n) => `Great Art Classics: new art arrives every week. See what's new: https://www.greatartclassics.org/viewer Reply STOP to opt out.` };
    rows = rows.map(r => ({ ...r, key }));
  } else return res.status(400).json({ error: 'type must be day1, day3 or weekly' });
  for (const r of rows) {
    const k = r.key || step;
    const first = String(r.name || '').trim().split(/\s+/)[0];
    const sent = await sendSms(r.phone, STEPS[k].text(first));
    if (sent.ok) {
      await sql`INSERT INTO sms_sends (phone, step, provider_id) VALUES (${r.phone}, ${k}, ${sent.id || null}) ON CONFLICT DO NOTHING`;
      out.sent++;
    } else out.skipped++;
  }
  return res.status(200).json(out);
}
