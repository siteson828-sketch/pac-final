import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db, ensureAuthTables } from '../../../lib/authdb';
import { checkRateLimit } from '../../../lib/rate-limit';

// Step 2: swap a valid, unused, unexpired token for a new password. The claim is one
// atomic UPDATE...RETURNING, so a token can never be used twice, even by two clicks at once.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { token, password } = req.body || {};
  if (!/^[a-f0-9]{64}$/.test(String(token || ''))) {
    return res.status(400).json({ error: 'This reset link is not valid. Please request a new one.', code: 'bad_token' });
  }
  if (!password || String(password).length < 8) {
    return res.status(400).json({ error: 'Your new password needs at least 8 characters.', code: 'weak' });
  }
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  try {
    const rl = await checkRateLimit({ scope: 'reset-ip', ip, limit: 20, windowSeconds: 900 });
    if (!rl.allowed) return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    const sql = db();
    await ensureAuthTables(sql);
    const hash = crypto.createHash('sha256').update(String(token)).digest('hex');
    const claimed = await sql`UPDATE password_resets SET used_at = NOW()
      WHERE token_hash = ${hash} AND used_at IS NULL AND expires_at > NOW()
      RETURNING user_id`;
    if (!claimed.length) {
      return res.status(400).json({ error: 'This reset link has expired or was already used. Please request a new one.', code: 'expired' });
    }
    const passwordHash = await bcrypt.hash(String(password), 10);
    await sql`UPDATE users SET password_hash = ${passwordHash} WHERE id = ${claimed[0].user_id}`;
    await sql`UPDATE password_resets SET used_at = NOW() WHERE user_id = ${claimed[0].user_id} AND used_at IS NULL`;
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('reset error:', e.message);
    return res.status(500).json({ error: 'We could not reset your password. Please try again.' });
  }
}
