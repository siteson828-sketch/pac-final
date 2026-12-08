import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';

export default function ResetPasswordPage() {
  const router = useRouter();
  const token = String(router.query.token || '');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    if (pw.length < 8) return setError('Your new password needs at least 8 characters.');
    if (pw !== pw2) return setError('The two passwords do not match. Please type them again.');
    setBusy(true);
    try {
      const r = await fetch('/api/auth/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password: pw }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { router.replace('/sign-in?reset=1'); return; }
      if (d.code === 'expired' || d.code === 'bad_token') setExpired(true);
      setError(d.error || 'Something went wrong. Please try again.');
    } catch (err) {
      setError('We could not reach the server. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  const noToken = mounted && router.isReady && !token;
  return (
    <div style={wrap}>
      <div style={card}>
        <a href="/" style={{ ...brand, textDecoration: 'none', display: 'block', textAlign: 'center' }}>
          Great Art <span style={{ color: 'var(--gold-bright)', fontStyle: 'italic' }}>Classics</span>
        </a>
        <div style={eyebrow}>Members</div>
        <h1 style={title}>Choose a new password</h1>
        {(expired || noToken) ? (
          <div>
            <div style={errBox}>{noToken ? 'This page needs the link from your reset email.' : error}</div>
            <p style={text}>Reset links work for 1 hour and only once. You can ask for a fresh one in a few seconds.</p>
            <a href="/forgot-password" style={{ ...primaryBtn, display: 'block', textAlign: 'center', textDecoration: 'none', boxSizing: 'border-box' }}>Get a new link</a>
          </div>
        ) : (
          <form onSubmit={onSubmit}>
            <p style={text}>Pick something at least 8 characters long. After this you&apos;ll sign in with it.</p>
            <label style={label}>New password</label>
            <input type="password" value={pw} onChange={e => setPw(e.target.value)} required style={input} autoComplete="new-password" autoFocus />
            <label style={label}>Type it again</label>
            <input type="password" value={pw2} onChange={e => setPw2(e.target.value)} required style={input} autoComplete="new-password" />
            {error && <div style={errBox}>{error}</div>}
            <button type="submit" disabled={busy || !mounted || !router.isReady} style={{ ...primaryBtn, opacity: busy ? 0.6 : 1 }}>{busy ? 'Saving…' : 'Save new password'}</button>
          </form>
        )}
        <div style={foot}><a href="/sign-in" style={link}>← Back to sign in</a></div>
      </div>
    </div>
  );
}

const wrap = { minHeight: '100vh', background: 'var(--charcoal)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'var(--sans)' };
const card = { width: '100%', maxWidth: 400, background: 'var(--charcoal-2)', border: '1px solid rgba(240,234,214,0.14)', boxShadow: 'inset 0 0 0 1px rgba(156,124,56,0.22)', borderRadius: 'var(--radius)', padding: '40px 38px' };
const brand = { fontFamily: 'var(--serif)', fontSize: 20, fontWeight: 500, color: '#F5F1E8', marginBottom: 22, letterSpacing: '.02em' };
const eyebrow = { textAlign: 'center', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.24em', color: 'var(--gold-bright)', marginBottom: 10 };
const title = { fontFamily: 'var(--serif)', fontWeight: 500, fontSize: 28, color: '#F5F1E8', textAlign: 'center', margin: '0 0 18px' };
const text = { fontSize: 14, lineHeight: 1.6, color: '#CFC8B6', margin: '14px 0 8px' };
const label = { display: 'block', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', color: 'var(--gold-bright)', margin: '16px 0 7px', letterSpacing: '.18em' };
const input = { width: '100%', boxSizing: 'border-box', background: '#1A1714', border: '1px solid rgba(240,234,214,0.2)', borderRadius: 'var(--radius)', padding: '12px 13px', color: '#F5F1E8', fontSize: 14, outline: 'none', fontFamily: 'var(--sans)' };
const primaryBtn = { width: '100%', marginTop: 22, background: 'var(--gold-bright)', color: 'var(--charcoal)', border: 'none', borderRadius: 'var(--radius)', padding: '13px', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.14em', cursor: 'pointer', fontFamily: 'var(--sans)' };
const errBox = { marginTop: 16, background: 'rgba(180,60,40,0.14)', border: '1px solid rgba(200,80,60,0.4)', color: '#E0A090', borderRadius: 'var(--radius)', padding: '10px 12px', fontSize: 13 };
const foot = { marginTop: 24, textAlign: 'center', fontSize: 13, color: 'var(--muted-solid)' };
const link = { color: 'var(--gold-bright)', textDecoration: 'none' };
