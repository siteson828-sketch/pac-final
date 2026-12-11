import { db, ensureSmsTables, normalizePhone, sendSms } from '../../lib/sms';
import { sendEmail, emailShell, hasEmail } from '../../lib/email';
import { checkRateLimit } from '../../lib/rate-limit';

// Public opt-in endpoint for /sms. Stores the consent record (what they agreed to, when, from where),
// then sends the confirmation text and, if they gave an email, a welcome email.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const { name = '', phone = '', email = '', consent, consent_text = '', page = '' } = req.body || {};
  if (consent !== true) return res.status(400).json({ error: 'Consent is required.' });
  const num = normalizePhone(phone);
  if (!num) return res.status(400).json({ error: 'Please enter a valid US mobile number.' });
  const rl = await checkRateLimit({ scope: 'sms-optin', ip, limit: 5, windowSeconds: 3600 });
  if (!rl.allowed) return res.status(429).json({ error: 'Too many attempts. Please try again later.' });
  const sql = db();
  if (!sql) return res.status(503).json({ error: 'Unavailable right now.' });
  await ensureSmsTables(sql);
  const cleanEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email.trim().toLowerCase() : null;
  const rows = await sql`
    INSERT INTO sms_contacts (phone, name, email, consent_text, consent_source, consent_page, consent_ip)
    VALUES (${num}, ${String(name).slice(0, 120)}, ${cleanEmail}, ${String(consent_text).slice(0, 1000)}, 'sms_page', ${String(page).slice(0, 300)}, ${ip})
    ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name, email = COALESCE(EXCLUDED.email, sms_contacts.email),
      consent_at = NOW(), consent_text = EXCLUDED.consent_text, consent_page = EXCLUDED.consent_page,
      consent_ip = EXCLUDED.consent_ip, opted_out_at = NULL
    RETURNING (xmax = 0) AS inserted`;
  // Confirmation text (a reply to their own request, so it may go outside the usual window).
  const first = String(name).trim().split(/\s+/)[0];
  await sendSms(num, `Great Art Classics: you're in${first ? ', ' + first : ''}! Texts about new art, offers and how your support helps NC kids recover from Helene. Msgs vary. Msg&data rates may apply. Reply STOP to opt out, HELP for help.`, { allowOutsideWindow: true });
  if (cleanEmail && hasEmail()) {
    await sendEmail({ to: cleanEmail, subject: 'Welcome to Great Art Classics', html: emailShell(`<p style="font-size:15px;line-height:1.8;">Thanks for signing up${first ? ', ' + first : ''}. You will hear from us about new art and holiday gifts, and how your support helps kids and teachers in North Carolina recover from Hurricane Helene. <a href="https://www.greatartclassics.org/mission">Read our mission</a>.</p>`) }).catch(() => {});
  }
  return res.status(200).json({ ok: true });
}
