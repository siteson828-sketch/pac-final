import { getServerSession } from 'next-auth/next';
import { authOptions } from './auth/[...nextauth]';

// Tells the browser whether the signed-in user is the site owner. The owner's email(s)
// live in the OWNER_EMAILS env var (comma-separated), never in the code or the page.
// Used only to decide who still sees the sign-up popup. It is not a security gate.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const session = await getServerSession(req, res, authOptions);
    const email = (session?.user?.email || '').toLowerCase().trim();
    const owners = (process.env.OWNER_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    return res.status(200).json({ owner: !!email && owners.includes(email) });
  } catch (e) {
    return res.status(200).json({ owner: false });
  }
}
