import { neon } from '@neondatabase/serverless';
import { checkRateLimit } from '../../lib/rate-limit';

export const dynamic = 'force-dynamic';

// Artist list for the standalone Slideshow Maker's dropdown: the artists with the most
// licensed (commercial_ok) works in the collection, with their work counts. Read-only
// public data. The query scans the artworks table, so it takes no parameters (nothing to
// vary), is cached hard at the edge and in memory, and is rate limited per IP.
let memo = null; // { at, body }
const TTL_MS = 6 * 3600 * 1000;
const BAD = /(unknown|unidentified|anonymous|studio|company|museum|workshop|school of|attributed|follower|circle of|manufactory|factory|photographer|publisher|printer|collection|department|bureau|administration|society|club|association|college|university|\d)/i;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  if (memo && Date.now() - memo.at < TTL_MS) return res.status(200).json(memo.body);
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const rl = await checkRateLimit({ scope: 'artists-list', ip: fwd || 'unknown', limit: 6, windowSeconds: 3600 });
  if (!rl.allowed) return res.status(429).json({ error: 'Too many requests, try again later' });
  try {
    const sql = neon(process.env.DATABASE_URL);
    const rows = await sql`
      SELECT btrim(split_part(split_part(artist, ',', 1), '(', 1)) AS name, COUNT(*)::int AS n
      FROM artworks
      WHERE commercial_ok = true AND thumb_url LIKE 'http%' AND artist IS NOT NULL AND artist <> ''
      GROUP BY 1
      HAVING COUNT(*) >= 25
      ORDER BY n DESC
      LIMIT 1500`;
    const artists = rows
      .filter(r => r.name && r.name.length >= 4 && r.name.length < 60 && !BAD.test(r.name))
      .slice(0, 800)
      .map(r => ({ name: r.name, count: r.n }));
    const body = { artists, generated: new Date().toISOString() };
    memo = { at: Date.now(), body };
    return res.status(200).json(body);
  } catch (e) {
    console.error('artists error:', e.message);
    return res.status(500).json({ error: 'An error occurred' });
  }
}
