// Ship24 package tracking (https://docs.ship24.com). We register each shipped order's tracking
// number as a tracker, with shipmentReference = "order-<id>", and Ship24 posts updates to
// /api/ship24-webhook, authenticated by `Authorization: Bearer <SHIP24_WEBHOOK_SECRET>`.
import crypto from 'crypto';

const API = 'https://api.ship24.com';

export function ship24Configured() { return !!process.env.SHIP24_API_KEY; }

export async function createTracker(trackingNumber, orderId) {
  try {
    const r = await fetch(`${API}/public/v1/trackers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.SHIP24_API_KEY}` },
      body: JSON.stringify({ trackingNumber: String(trackingNumber), shipmentReference: `order-${orderId}` }),
    });
    // Ship24 returns the existing tracker for a duplicate, so a retry is harmless.
    return r.ok;
  } catch (e) { return false; }
}

export function bearerMatches(header, secret) {
  const m = /^Bearer\s+(.+)$/i.exec(String(header || ''));
  if (!m || !secret) return false;
  const a = Buffer.from(m[1].trim()); const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// The docs do not pin down the webhook's status field, so accept either a statusMilestone of
// "delivered" or a plain-text status that says delivered (but not "out for delivery", attempts, etc.).
export function isDelivered(tracking) {
  const items = [tracking?.shipment, ...(tracking?.events || [])].filter(Boolean);
  return items.some(x => {
    if (String(x.statusMilestone || '').toLowerCase() === 'delivered') return true;
    const st = String(x.status || '').toLowerCase();
    return /\bdelivered\b/.test(st) && !/(out for|attempt|not delivered|undeliver|failed|exception)/.test(st);
  });
}
