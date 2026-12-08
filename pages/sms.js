import { useState } from 'react';
import Head from 'next/head';

// Public SMS opt-in page (carrier / 10DLC review). Consent is an unchecked box,
// the disclosure sits next to the button, and consent is not a condition of purchase.
export default function SmsOptIn() {
  const [f, setF] = useState({ name: '', phone: '', agree: false });
  const [state, setState] = useState('idle');
  const input = { width: '100%', padding: 12, marginBottom: 12, borderRadius: 6, border: '1px solid #3a342c', background: '#1d1913', color: '#F5F1E8', fontSize: 15, boxSizing: 'border-box' };

  async function submit(e) {
    e.preventDefault();
    if (!f.agree) return;
    setState('busy');
    try {
      const r = await fetch('/api/track', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: f.name, phone: f.phone, source: 'sms_opt_in', sms_consent: true, sms_consent_text: 'Agreed on /sms to receive recurring marketing texts from Great Art Classics', landing_page: window.location.href, journey_stage: 'interested' }),
      });
      setState(r.ok ? 'done' : 'error');
    } catch (err) { setState('error'); }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#14110E', color: '#E8E1D2', fontFamily: 'var(--sans, system-ui)' }}>
      <Head><title>Text Updates | Great Art Classics</title></Head>
      <nav style={{ padding: '20px 28px', borderBottom: '1px solid rgba(240,234,214,0.12)' }}>
        <a href="/" style={{ fontFamily: 'var(--serif, Georgia, serif)', fontSize: 22, color: '#F5F1E8', textDecoration: 'none' }}>Great Art <em style={{ color: '#D4B04A' }}>Classics</em></a>
      </nav>
      <main style={{ maxWidth: 480, margin: '0 auto', padding: '48px 24px 80px', lineHeight: 1.65 }}>
        <h1 style={{ fontFamily: 'var(--serif, Georgia, serif)', fontWeight: 400, fontSize: 34, marginBottom: 8 }}>Get art deals by text</h1>
        <p style={{ color: '#B0A898', marginBottom: 24 }}>Occasional texts about new collections, print offers and holiday gift deadlines from Great Art Classics.</p>
        {state === 'done' ? (
          <p style={{ color: '#D4B04A', fontSize: 18 }}>You&apos;re on the list. Reply STOP to any text to opt out.</p>
        ) : (
          <form onSubmit={submit}>
            <input style={input} placeholder="Your name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required />
            <input style={input} placeholder="Mobile number" type="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} required />
            <label style={{ display: 'flex', gap: 10, fontSize: 12.5, color: '#B0A898', marginBottom: 16, alignItems: 'flex-start' }}>
              <input type="checkbox" checked={f.agree} onChange={e => setF({ ...f, agree: e.target.checked })} required style={{ marginTop: 3 }} />
              <span>By checking this box and submitting, I agree to receive recurring automated marketing text messages (such as offers and updates) from Great Art Classics at the number provided. Consent is not a condition of any purchase. Message frequency varies. Message and data rates may apply. Reply STOP to cancel, HELP for help. See our <a href="/terms" style={{ color: '#D4B04A' }}>Terms of Service</a> and <a href="/privacy" style={{ color: '#D4B04A' }}>Privacy Policy</a>.</span>
            </label>
            {state === 'error' && <p style={{ color: '#E0A090', fontSize: 13 }}>Something went wrong. Please try again.</p>}
            <button type="submit" disabled={!f.agree || state === 'busy'} style={{ width: '100%', padding: 14, border: 'none', borderRadius: 6, background: f.agree ? '#B8942A' : '#5a5143', color: '#14110E', fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', fontSize: 12, cursor: f.agree ? 'pointer' : 'not-allowed' }}>
              {state === 'busy' ? 'Signing up…' : 'Sign me up'}
            </button>
          </form>
        )}
        <p style={{ fontSize: 12, color: '#8A8178', marginTop: 24 }}>Need help? Email hello@publicartcollections.net. We never sell or share mobile numbers or SMS consent with third parties for their marketing.</p>
      </main>
    </div>
  );
}
