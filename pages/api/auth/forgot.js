import crypto from 'node:crypto';
import { db, ensureAuthTables, getUserByEmail } from '../../../lib/authdb';
import { sendEmail } from '../../../lib/email';
import { checkRateLimit } from '../../../lib/rate-limit';

// Step 1 of password recovery. ALWAYS answers the same way whether or not the email has
// an account, so this can't be used to find out who is a member. If an account exists we
// email a single-use link that works for 60 minutes. Only a hash of the token is stored.
const SITE = () => (process.env.NEXTAUTH_URL || 'https://www.greatartclassics.org').replace(/\/$/, '');
const OK = { ok: true, message: 'If that email has an account, a reset link is on its way. It works for 1 hour.' };

export function resetEmailHtml(link) {
  return `<div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;padding:32px;color:#1F2B4D;background:#FBF6EA">
    <div style="font-size:22px;margin-bottom:18px">Great Art <span style="color:#B3262E;font-style:italic">Classics</span></div>
    <h2 style="font-weight:500;margin:0 0 12px">Reset your password</h2>
    <p style="line-height:1.6">Someone asked to reset the password for your Great Art Classics account. Tap the button to choose a new one. The link works for <b>1 hour</b> and can be used once.</p>
    <p style="margin:26px 0"><a href="${link}" style="background:#B3262E;color:#FFF8EC;text-decoration:none;padding:13px 24px;border-radius:999px;font-family:Arial,sans-serif;font-size:14px;font-weight:bold">Choose a new password</a></p>
    <p style="font-size:13px;color:#5E6584;line-height:1.6">Button not working? Copy this address into your browser:<br/><span style="word-break:break-all">${link}</span></p>
    <p style="font-size:13px;color:#5E6584;line-height:1.6">Didn't ask for this? You can ignore this email. Your password stays the same.</p>
  </div>`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const em = String((req.body || {}).email || '').toLowerCase().trim().slice(0, 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) {
    return res.status(400).json({ error: 'Please enter the email address you signed up with.' });
  }
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  try {
    const byIp = await checkRateLimit({ scope: 'forgot-ip', ip, limit: 8, windowSeconds: 900 });
    const byEmail = await checkRateLimit({ scope: 'forgot-email', ip: em, limit: 3, windowSeconds: 3600 });
    if (!byIp.allowed || !byEmail.allowed) {
      return res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
    }
    const sql = db();
    await ensureAuthTables(sql);
    const user = await getUserByEmail(sql, em);
    if (user) {
      const token = crypto.randomBytes(32).toString('hex');
      const hash = crypto.createHash('sha256').update(token).digest('hex');
      await sql`UPDATE password_resets SET used_at = NOW() WHERE user_id = ${user.id} AND used_at IS NULL`;
      await sql`INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (${hash}, ${user.id}, NOW() + INTERVAL '60 minutes')`;
      const r = await sendEmail({ to: em, subject: 'Reset your Great Art Classics password', html: resetEmailHtml(`${SITE()}/reset-password?token=${token}`) });
      if (!r.ok) console.error('forgot-password email not sent:', r.reason || r.error);
    }
  } catch (e) {
    console.error('forgot error:', e.message);
  }
  return res.status(200).json(OK);
}
