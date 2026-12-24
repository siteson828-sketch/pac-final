// All dependencies are synthetic. No live Stripe, Printful, Neon or SMS calls.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

async function loadModule(file, stubs) {
  const context = vm.createContext({ console: { error() {}, log() {} }, process: { env: {} }, Buffer });
  const module = new vm.SourceTextModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { context });
  await module.link(async (specifier) => {
    assert.ok(Object.hasOwn(stubs, specifier), 'Unmocked dependency: ' + specifier);
    const exports = stubs[specifier];
    return new vm.SyntheticModule(Object.keys(exports), function () {
      for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
    }, { context });
  });
  await module.evaluate();
  return module.namespace;
}

const fixedPi = 'pi_fake_123';
async function fixture(options = {}) {
  let notifications = 0;
  const f = await loadModule('lib/fulfill.js', {
    'node:crypto': { createHash: crypto.createHash },
    './printful-catalog': { CATALOG: { Print: { printfulProductId: 1 } } },
    './stripe': { retrievePaymentIntent: async () => ({ status: 'succeeded', amount_received: 1800, currency: 'usd', livemode: true, metadata: { order_user_id: '7' }, ...options.payment }) },
    './printful': { hasPrintfulKey: () => true, resolveCatalogVariant: async () => ({ variant_id: 5 }), printfulFetch: async () => { throw new Error('Live call forbidden'); } },
    './smsOrder': { notifyOrderSms: async () => { notifications++; } },
  });
  const row = { user_id: '7', amount_cents: 1800, external_order_id: f.externalOrderId(fixedPi), status: 'pending', attempts: 0, product: 'Print', recipient: {}, quantity: 1, ...options.row };
  let local, remote, createCount = 0, confirmCount = 0, insertFailures = options.insertFailures || 0, lost = !!options.lostResponse;
  if (options.remoteStatus) remote = { id: 301, external_id: row.external_order_id, status: options.remoteStatus };
  const sql = async (parts, ...values) => {
    const q = parts.join('?').replace(/\s+/g, ' ').trim();
    if (/^(CREATE|ALTER)/.test(q)) return [];
    if (q.startsWith('SELECT id, printful_order_id')) return local ? [local] : [];
    if (q.startsWith("UPDATE pending_orders SET status='processing'")) {
      if (!['pending','failed'].includes(row.status)) return [];
      row.status = 'processing'; row.attempts++; return [{ ...row }];
    }
    if (q.startsWith('SELECT status FROM pending_orders')) return [{ status: row.status }];
    if (q.startsWith("UPDATE pending_orders SET status='fulfilled'")) { row.status = 'fulfilled'; return []; }
    if (q.startsWith("UPDATE pending_orders SET status='needs_review'")) { row.status = 'needs_review'; return []; }
    if (q.startsWith('UPDATE pending_orders SET status=?')) { row.status = values[0]; row.attempts -= values[2]; return []; }
    if (q.startsWith('INSERT INTO orders')) {
      if (insertFailures-- > 0) throw new Error('database offline');
      if (local) return [];
      local = { id: 42, printful_order_id: String(values[7]), printful_status: values[8] };
      return [local];
    }
    throw new Error('Unexpected SQL: ' + q);
  };
  const deps = { printfulFetch: async (url, opts = {}) => {
    if (url === '/orders/@' + row.external_order_id) {
      if (options.lookupError) throw Object.assign(new Error('lookup unavailable'), { status: 503 });
      if (!remote) throw Object.assign(new Error('not found'), { status: 404 });
      return remote;
    }
    if (url === '/orders?confirm=1') {
      createCount++;
      assert.equal(opts.method, 'POST');
      assert.equal(opts.body.external_id, row.external_order_id);
      assert.equal(Object.hasOwn(opts.body, 'confirmed'), false);
      assert.equal(remote, undefined, 'Duplicate create attempted');
      remote = { id: 301, external_id: row.external_order_id, status: 'pending' };
      if (lost) { lost = false; throw new Error('response lost'); }
      return remote;
    }
    if (url === '/orders/@' + row.external_order_id + '/confirm') {
      confirmCount++; assert.equal(opts.method, 'POST'); remote.status = 'pending'; return remote;
    }
    throw new Error('Unexpected Printful path: ' + url);
  }};
  return { f, row, run: () => f.fulfillPaidOrder(sql, fixedPi, deps), counts: () => ({ createCount, confirmCount, notifications }) };
}

test('stable provider ID is exactly 32 safe characters', async () => {
  const { f } = await fixture();
  assert.match(f.externalOrderId(fixedPi), /^gac-[0-9a-f]{28}$/);
  assert.equal(f.externalOrderId(fixedPi), f.externalOrderId(fixedPi));
  assert.notEqual(f.externalOrderId(fixedPi), f.externalOrderId('pi_other'));
});
test('lost Printful response: retry attaches existing order, no duplicate', async () => {
  const t = await fixture({ lostResponse: true });
  assert.equal((await t.run()).ok, false);
  assert.equal((await t.run()).ok, true);
  assert.equal((await t.run()).already, true);
  assert.equal(t.counts().createCount, 1);
  assert.equal(t.counts().notifications, 1);
});
test('database write failure after provider accepted: retry repairs local record', async () => {
  const t = await fixture({ insertFailures: 1 });
  assert.equal((await t.run()).ok, false);
  assert.equal((await t.run()).ok, true);
  assert.equal(t.counts().createCount, 1);
});
test('unavailable lookup must not create an order', async () => {
  const t = await fixture({ lookupError: true });
  assert.equal((await t.run()).ok, false);
  assert.equal(t.counts().createCount, 0);
});
test('existing draft is confirmed without creating a second order', async () => {
  const t = await fixture({ remoteStatus: 'draft' });
  assert.equal((await t.run()).ok, true);
  assert.equal(t.counts().createCount, 0);
  assert.equal(t.counts().confirmCount, 1);
});
test('unpaid, test-mode, and mismatched-owner payments cannot fulfill', async () => {
  for (const payment of [{ status: 'processing' }, { livemode: false }, { amount_received: 1 }, { metadata: { order_user_id: '8' } }]) {
    const t = await fixture({ payment });
    assert.equal((await t.run()).ok, false);
    assert.equal(t.counts().createCount, 0);
  }
});
test('ambiguous historical payment is flagged, never blindly resubmitted', async () => {
  const t = await fixture({ row: { external_order_id: null } });
  assert.equal((await t.run()).reason, 'legacy_needs_review');
  assert.equal(t.row.status, 'needs_review');
  assert.equal(t.counts().createCount, 0);
});

async function paymentStart({ saveFails = false, invalidAddress = false, variantUnavailable = false, printfulMissing = false } = {}) {
  let calls = 0;
  const m = await loadModule('pages/api/create-payment-intent.js', {
    'next-auth/next': { getServerSession: async () => ({ user: { id: 7 } }) },
    './auth/[...nextauth]': { authOptions: {} },
    '../../lib/stripe': { hasStripe: () => true, createPaymentIntent: async () => { calls++; return { id: fixedPi, client_secret: 'fake-secret' }; } },
    '../../lib/printful-catalog': { CATALOG: { Print: { printfulProductId: 1 } }, getPrice: () => '18.00' },
    '../../lib/printful': { hasPrintfulKey: () => !printfulMissing, resolveCatalogVariant: async () => variantUnavailable ? { error: 'Unavailable' } : { variant_id: 123 } },
    '../../lib/rate-limit': { checkRateLimit: async () => ({ allowed: true }) },
    '../../lib/sanitize': { cleanStr: v => String(v || ''), isEmail: () => true, sameOrigin: () => true, clientIp: () => '', sanitizeRecipient: () => ({ recipient: invalidAddress ? {} : { name: 'Test', address1: 'Test', city: 'Test', country_code: 'US', zip: '00000' }, errors: [] }) },
    '../../lib/fulfill': { savePendingOrder: async (_sql, order) => { assert.equal(order.amount_cents, 1800); if (saveFails) throw new Error('DB failure'); } },
    '@neondatabase/serverless': { neon: () => ({}) },
    '../../lib/authdb': { db: () => ({}), getTierForUser: async () => 'free', tierDiscount: () => 0 },
  });
  const res = { status(n) { this.code = n; return this; }, json(body) { this.body = body; return this; } };
  await m.default({ method: 'POST', body: { productName: 'Print', print_url: 'https://example.invalid/image' } }, res);
  return { ...res, calls };
}
test('payment startup fails closed when pending order persistence fails', async () => {
  const res = await paymentStart({ saveFails: true });
  assert.equal(res.code, 502);
  assert.equal(res.body.client_secret, undefined);
});
test('shipping validation happens before Stripe intent creation', async () => {
  const res = await paymentStart({ invalidAddress: true });
  assert.equal(res.code, 400);
  assert.equal(res.calls, 0);
});
test('valid persisted checkout releases payment credentials', async () => {
  const res = await paymentStart();
  assert.equal(res.code, 200);
  assert.equal(res.body.client_secret, 'fake-secret');
});

async function webhook({ ledgerFails = false, authFails = false, paidOrder = false } = {}) {
  const event = paidOrder
    ? { type: 'payment_intent.succeeded', data: { object: { id: fixedPi, metadata: { product: 'Print' } } } }
    : { type: 'checkout.session.completed', data: { object: { client_reference_id: '7', metadata: { tier: 'collector' }, subscription: 'sub_fake', customer_details: {} } } };
  const module = await loadModule('pages/api/stripe-webhook.js', {
    '../../lib/authdb': { db: () => async () => [], ensureAuthTables: async () => { if (authFails) throw new Error('db unavailable'); } },
    '../../lib/stripe': { constructWebhookEvent: () => event, retrieveSubscription: async () => ({ current_period_end: 2000000000 }) },
    '../../lib/giving': { ensureGivingTable: async () => {}, recordGiving: async () => { if (ledgerFails) throw new Error('ledger unavailable'); } },
    '../../lib/fulfill': { fulfillPaidOrder: async () => ({ ok: false, reason: 'no_pending', retry: true }) },
  });
  const res = { status(n) { this.code = n; return this; }, json(body) { this.body = body; return this; } };
  const req = { method: 'POST', headers: {}, async *[Symbol.asyncIterator]() { yield '{}'; } };
  await module.default(req, res);
  return res.code;
}
test('webhook returns retryable error when membership database or giving ledger fails', async () => {
  assert.equal(await webhook({ ledgerFails: true }), 500);
  assert.equal(await webhook({ authFails: true }), 500);
  assert.equal(await webhook({ paidOrder: true }), 500);
  assert.equal(await webhook(), 200);
});

test('security status cannot be accessed with an unset admin secret', async () => {
  const forbidden = () => { throw new Error('No database or telemetry calls expected'); };
  const m = await loadModule('pages/api/security-status.js', {
    '@neondatabase/serverless': { neon: forbidden },
    '../../lib/sanitize': { clientIp: forbidden },
    '../../lib/security': { isIpBlocked: forbidden, recordAuthFailure: forbidden, logSecurityEvent: forbidden, SECURITY: {} },
    '../../lib/validateEnv': { validateEnv: forbidden },
  });
  const res = { status(n) { this.code = n; return this; }, json() {} };
  await m.default({ query: {}, headers: {} }, res);
  assert.equal(res.code, 503);
});

test('follow-up cannot run with missing cron and admin secrets', async () => {
  const forbidden = () => { throw new Error('No email or database calls expected'); };
  const m = await loadModule('pages/api/send-followup.js', {
    '@neondatabase/serverless': { neon: forbidden },
    '../../lib/leads': { ensureLeadsTable: forbidden, markStageSent: forbidden },
    '../../lib/email': { sendEmail: forbidden, emailShell: forbidden, hasEmail: forbidden },
  });
  for (const headers of [{}, { authorization: 'Bearer undefined' }]) {
    const res = { status(n) { this.code = n; return this; }, json() {} };
    await m.default({ headers, query: {} }, res);
    assert.equal(res.code, 401);
  }
});

test('unavailable Printful variant blocks payment before creation', async () => {
  const res = await paymentStart({ variantUnavailable: true });
  assert.equal(res.code, 422);
  assert.equal(res.calls, 0);
});
test('missing fulfillment credentials block payment before creation', async () => {
  const res = await paymentStart({ printfulMissing: true });
  assert.equal(res.code, 503);
  assert.equal(res.calls, 0);
});
test('Printful dimensions match across multiplication and inch notation', async () => {
  const m = await loadModule('lib/printful.js', {});
  assert.equal(m.chooseCatalogVariant([{id:12,size:'8x10 inches'}], '8×10"').variant_id, 12);
});
test('Printful must not silently substitute the wrong size or out-of-stock variant', async () => {
  const m = await loadModule('lib/printful.js', {});
  assert.ok(m.chooseCatalogVariant([{id:12,size:'11 oz'}], '15oz').error);
  assert.ok(m.chooseCatalogVariant([{id:13,size:'15 oz',in_stock:false}], '15oz').error);
  assert.equal(m.chooseCatalogVariant([{id:14,size:'16 oz'}], '16oz').variant_id, 14);
  assert.equal(m.chooseCatalogVariant([{id:15,size:'15x15'}], 'Standard').variant_id, 15);
});
test('server rejects unlisted options instead of charging the default price', async () => {
  const m = await loadModule('lib/printful-catalog.js', {});
  assert.equal(m.getPrice('Mug', '11oz'), '14.00');
  assert.equal(m.getPrice('Mug', 'unknown'), null);
  assert.equal(m.getPrice('Mug', ''), null);
});
