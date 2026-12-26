// Minimal Printful API (v1) client. Requires the PRINTFUL_API_KEY env var
// (add it in Vercel → Project → Settings → Environment Variables).
const PRINTFUL_BASE = 'https://api.printful.com';

export function hasPrintfulKey() {
  return !!process.env.PRINTFUL_API_KEY;
}

export async function printfulFetch(path, { method = 'GET', body } = {}) {
  const key = process.env.PRINTFUL_API_KEY;
  if (!key) throw new Error('PRINTFUL_API_KEY not configured');
  const res = await fetch(`${PRINTFUL_BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const msg = data?.error?.message || data?.error || `Printful HTTP ${res.status}`;
    const error = new Error(typeof msg === 'string' ? msg : `Printful HTTP ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return data.result !== undefined ? data.result : data;
}

// Normalize equivalent dimensions without turning 8×10 into "810".
export function normalizeVariantSize(value) {
  return String(value || '').toLowerCase().replace(/[×✕]/g, 'x')
    .replace(/inches|inch|\bin\b/g, '').replace(/[^a-z0-9]/g, '');
}

// Exact size only. A different size is never an acceptable substitution.
// Explicit generic labels support catalog products with a single size/color family.
export function chooseCatalogVariant(variants, sizeLabel) {
  const target = normalizeVariantSize(sizeLabel);
  const items = (Array.isArray(variants) ? variants : []).filter(v => v && v.id && v.in_stock !== false);
  let v = items.find(x => target && normalizeVariantSize(x.size) === target);
  if (!v && ['standard', 'onesize'].includes(target)) {
    const distinct = new Set(items.map(x => normalizeVariantSize(x.size)).filter(Boolean));
    if (distinct.size === 1 && items.every(x => normalizeVariantSize(x.size))) v = items[0];
  }
  if (!v) return { error: 'Requested size unavailable', available: [...new Set(items.map(x => x.size).filter(Boolean))] };
  return { variant_id: v.id, name: v.name, size: v.size };
}

export async function resolveCatalogVariant(productId, sizeLabel) {
  const result = await printfulFetch(`/products/${productId}`);
  return chooseCatalogVariant(result?.variants, sizeLabel);
}
