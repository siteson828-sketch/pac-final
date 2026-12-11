import { db, ensureSmsTables, normalizePhone, sendSms } from './sms';

// Order-update texts. Only when the customer ticked the separate, optional checkbox at checkout
// (recipient.sms_updates === true) and gave a phone number. This is consent for ORDER updates only:
// consent_marketing stays false, so these contacts never get the marketing drip.
// Best effort: never throws and never affects the order.
export async function notifyOrderSms(recipient, orderLabel) {
  try {
    const r = recipient || {};
    if (r.sms_updates !== true) return { skipped: 'no_consent' };
    const phone = normalizePhone(r.phone);
    const sql = db();
    if (!phone || !sql) return { skipped: 'no_phone' };
    await ensureSmsTables(sql);
    // DO NOTHING on conflict: a person who texted STOP is not silently re-subscribed by a checkbox.
    await sql`INSERT INTO sms_contacts (phone, name, email, consent_text, consent_source, consent_marketing)
      VALUES (${phone}, ${String(r.name || '').slice(0, 120)}, ${r.email || null},
              'Checked the optional "Text me updates about this order" box at checkout', 'checkout', FALSE)
      ON CONFLICT (phone) DO NOTHING`;
    const first = String(r.name || '').trim().split(/\s+/)[0];
    return await sendSms(phone, `Great Art Classics: ${first ? first + ', ' : ''}your order${orderLabel ? ' (' + orderLabel + ')' : ''} is confirmed and going to print. Thank you for supporting NC kids! Msg&data rates may apply. Reply STOP to opt out.`, { allowOutsideWindow: true, marketing: false });
  } catch (e) { return { skipped: 'error' }; }
}
