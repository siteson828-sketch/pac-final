// Read-only launch audit. Runs in the account owner's authenticated environment.
// Never prints credentials, raw API responses, customer data or provider errors.
// No POST/PUT/DELETE. No order creation, Stripe charge, email, SMS, or DB writes.
import { CATALOG } from '../lib/printful-catalog.js';
import { chooseCatalogVariant } from '../lib/printful.js';

const env = process.env;
const report = {};
const present = key => !!env[key]?.trim();
function config(keys) {
  return { configured: keys.every(present), missing: keys.filter(k => !present(k)) };
}
async function get(url, key, basic = false) {
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Authorization: basic ? 'Basic ' + Buffer.from(key + ':').toString('base64') : 'Bearer ' + key },
      signal: AbortSignal.timeout(12000),
      redirect: 'error',
    });
    if (!response.ok) return { status: response.status };
    return { status: response.status, data: await response.json() };
  } catch { return { status: 'connection_failed' }; }
}
const stripe = path => get('https://api.stripe.com/v1' + path, env.STRIPE_SECRET_KEY, true);
report.configuration = {
  database: config(['DATABASE_URL']),
  auth: config(['NEXTAUTH_SECRET', 'NEXTAUTH_URL']),
  stripe: config(['STRIPE_SECRET_KEY', 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_EXPLORER', 'STRIPE_PRICE_COLLECTOR', 'STRIPE_PRICE_PATRON', 'STRIPE_GAC_PORTAL_CONFIGURATION']),
  printful: config(['PRINTFUL_API_KEY']),
  resend: config(['RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'MAIL_POSTAL_ADDRESS']),
  ship24: config(['SHIP24_API_KEY', 'SHIP24_WEBHOOK_SECRET']),
  aiSearch: config(['ANTHROPIC_API_KEY']),
  admin: config(['SYNC_SECRET', 'CRON_SECRET', 'ORDER_TOKEN_SECRET']),
};
report.controls = {
  smsDisabled: env.SMS_ENABLED !== 'true',
  syncFrozen: env.SYNC_ENABLED !== 'true',
  ghlDisabled: !present('GHL_API_KEY'),
  audienceLabConfigured: present('NEXT_PUBLIC_AUDIENCELAB_PIXEL_ID'),
};
if (present('DATABASE_URL')) {
  try {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(env.DATABASE_URL);
    const rows = await sql`SELECT 1 AS ok`;
    report.database = { connection: Number(rows[0]?.ok) === 1 ? 'verified' : 'unexpected_result' };
  } catch { report.database = { connection: 'failed' }; }
} else report.database = { connection: 'not_configured' };

if (present('STRIPE_SECRET_KEY')) {
  const account = await stripe('/account');
  report.stripe = { accountRead: account.status, chargesEnabled: account.data?.charges_enabled === true, payoutsEnabled: account.data?.payouts_enabled === true, keyMode: /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY) ? 'live' : /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY) ? 'test' : 'unknown', membership: {} };
  for (const [tier, cents] of Object.entries({ explorer: 999, collector: 1999, patron: 4999 })) {
    const key = 'STRIPE_PRICE_' + tier.toUpperCase();
    if (!present(key)) { report.stripe.membership[tier] = { configured: false }; continue; }
    const result = await stripe('/prices/' + encodeURIComponent(env[key]));
    const p = result.data;
    report.stripe.membership[tier] = { status: result.status, correct: !!p && p.active === true && p.currency === 'usd' && p.unit_amount === cents && p.recurring?.interval === 'month' && p.recurring?.interval_count === 1 && p.livemode === (report.stripe.keyMode === 'live') };
  }
  if (present('STRIPE_GAC_PORTAL_CONFIGURATION')) {
    const portal = await stripe('/billing_portal/configurations/' + encodeURIComponent(env.STRIPE_GAC_PORTAL_CONFIGURATION));
    report.stripe.portal = { status: portal.status, active: portal.data?.active === true, cancellationEnabled: portal.data?.features?.subscription_cancel?.enabled === true };
  } else report.stripe.portal = { status: 'not_configured' };
  const hooks = await stripe('/webhook_endpoints?limit=100');
  const required = ['payment_intent.succeeded', 'checkout.session.completed', 'invoice.payment_succeeded', 'customer.subscription.updated', 'customer.subscription.deleted'];
  const matches = (hooks.data?.data || []).filter(h => h.url === 'https://www.greatartclassics.org/api/stripe-webhook' || h.url === 'https://greatartclassics.org/api/stripe-webhook');
  report.stripe.webhook = {
    status: hooks.status, matched: matches.length,
    enabledWithEvents: matches.some(h => h.status === 'enabled' && required.every(e => h.enabled_events?.includes(e) || h.enabled_events?.includes('*'))),
    moreResults: hooks.data?.has_more === true,
    signingSecretVerified: false,
  };
} else report.stripe = { accountRead: 'not_configured' };

report.printful = { products: {} };
if (present('PRINTFUL_API_KEY')) {
  for (const [name, product] of Object.entries(CATALOG)) {
    const r = await get('https://api.printful.com/products/' + product.printfulProductId, env.PRINTFUL_API_KEY);
    const data = r.data?.result;
    const options = {};
    for (const size of Object.keys(product.prices)) {
      const v = chooseCatalogVariant(data?.variants, size);
      options[size] = v.variant_id ? { matched: true, providerSize: v.size } : { matched: false };
    }
    report.printful.products[name] = { status: r.status, providerProduct: data?.product?.title || null, options };
  }
} else report.printful.status = 'not_configured';

if (present('RESEND_API_KEY')) {
  const r = await get('https://api.resend.com/domains', env.RESEND_API_KEY);
  const domain = (r.data?.data || []).find(d => d.name === 'greatartclassics.org');
  report.resend = { status: r.status, domainVerified: domain?.status === 'verified', note: r.status === 401 || r.status === 403 ? 'A send-only key may be valid; verify sender in dashboard.' : 'No email was sent.' };
} else report.resend = { status: 'not_configured' };

report.ship24 = { configured: report.configuration.ship24.configured, note: 'Not called: tracking requests can consume credits or create trackers. Verify dashboard and webhook separately.' };
report.notTested = ['real payments', 'Printful order submission', 'shipping rates and tax', 'webhook signing secret match', 'email delivery', 'SMS', 'tracking delivery', 'AI search billing', 'account identity ownership'];
console.log(JSON.stringify(report, null, 2));
