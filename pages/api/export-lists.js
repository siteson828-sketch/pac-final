import { neon } from '@neondatabase/serverless';
import { ensureLeadsTable } from '../../lib/leads';
import { ensureSmsTables } from '../../lib/sms';

export const dynamic = 'force-dynamic';

// Owner-only download of the contact lists as CSV. The lists themselves live in the database
// (sms_contacts for text opt-ins with their consent records, leads for email sign-ups); this
// gives you your own copy for backups. Gated by SYNC_SECRET.
//   /api/export-lists?secret=...&list=sms     text opt-ins and consent records
//   /api/export-lists?secret=...&list=leads   email sign-ups (popup and /sms)
const esc = (v) => {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export default async function handler(req, res) {
  const secret = process.env.SYNC_SECRET;
  if (!secret || req.query.secret !== secret) return res.status(401).json({ error: 'Unauthorized' });
  if (!process.env.DATABASE_URL) return res.status(503).json({ error: 'No database' });
  const sql = neon(process.env.DATABASE_URL);
  const list = req.query.list === 'leads' ? 'leads' : 'sms';
  let rows;
  if (list === 'sms') {
    await ensureSmsTables(sql);
    rows = await sql`SELECT phone, name, email, consent_at, consent_source, consent_marketing, consent_text, consent_page, consent_ip, opted_out_at, created_at FROM sms_contacts ORDER BY created_at`;
  } else {
    await ensureLeadsTable(sql);
    rows = await sql`SELECT email, phone, name, source, sms_consent, consent_at, unsubscribed_at, welcome_sent_at, day1_sent_at, day3_sent_at, weekly_last_at FROM leads ORDER BY consent_at`;
  }
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const csv = [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${list}-list-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(csv);
}
