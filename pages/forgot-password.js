import { useState, useEffect } from 'react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState('form'); // form | sent
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try { const e = sessionStorage.getItem('gac_email'); if (e) setEmail(e); } catch (e) {}
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const r = await fetch('/api/auth/forgot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) setState('sent'); else setError(d.error || 'Something went wrong. Please try again.');
    } catch (err) {
      setError('We could not reach the server. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  return (
    <div style={wrap}>
      <div style={card}>
        <a href="/" style={{ ...brand, textDecoration: 'none', display: 'block', textAlign: 'center' }}>
          Great Art <span style={{ color: 'var(--gold-bright)', fontStyle: 'italic' }}>Classics</span>
        </a>
        <div style={eyebrow}>Members</div>
        <h1 style={title}>{state === 'sent' ? 'Check your email' : 'Forgot your password?'}</h1>

        {state === 'form' ? (
          <form onSubmit={onSubmit}>
            <p style={text}>No problem. Enter the email you signed up with and we&apos;ll send you a link to choose a new password. The link works for 1 hour.</p>
            <label style={label}>Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required style={input} autoComplete="email" autoFocus />
            {error && <div style={errBox}>{error}</div>}
            <button type="submit" disabled={busy} style={{ ...primaryBtn, opacity: busy ? 0.6 : 1 }}>{busy ? 'Sending…' : 'Email me a reset link'}</button>
            <p style={{ ...text, fontSize: 12, marginTop: 18 }}>Used a different email? Try the one you gave when you joined or ordered. Still stuck? Write to <a href="mailto:hello@publicartcollections.net" style={link}>hello@publicartcollections.net</a> and we&apos;ll help.</p>
          </form>
        ) : (
          <div>
            <p style={text}>If <b style={{ color: '#F5F1E8' }}>{email.trim()}</b> has an account, a reset link is on its way. It works for 1 hour.</p>
            <ul style={tips}>
              <li>It can take a few minutes to arrive.</li>
              <li>Check your spam or promotions folder.</li>
              <li>Nothing yet? You can send it again, or write to <a href="mailto:hello@publicartcollections.net" style={link}>hello@publicartcollections.net</a>.</li>
            </ul>
            <button type="button" onClick={() => setState('form')} style={ghostBtn}>Send it again</button>
          </div>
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
const text = { fontSize: 14, lineHeight: 1.6, color: '#CFC8B6', margin: '0 0 8px' };
const tips = { fontSize: 13, lineHeight: 1.7, color: '#CFC8B6', paddingLeft: 18, margin: '12px 0 20px' };
const label = { display: 'block', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', color: 'var(--gold-bright)', margin: '16px 0 7px', letterSpacing: '.18em' };
const input = { width: '100%', boxSizing: 'border-box', background: '#1A1714', border: '1px solid rgba(240,234,214,0.2)', borderRadius: 'var(--radius)', padding: '12px 13px', color: '#F5F1E8', fontSize: 14, outline: 'none', fontFamily: 'var(--sans)' };
const primaryBtn = { width: '100%', marginTop: 22, background: 'var(--gold-bright)', color: 'var(--charcoal)', border: 'none', borderRadius: 'var(--radius)', padding: '13px', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.14em', cursor: 'pointer', fontFamily: 'var(--sans)' };
const ghostBtn = { width: '100%', background: 'none', color: '#F5F1E8', border: '1px solid rgba(240,234,214,0.3)', borderRadius: 'var(--radius)', padding: '12px', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.14em', cursor: 'pointer', fontFamily: 'var(--sans)' };
const errBox = { marginTop: 16, background: 'rgba(180,60,40,0.14)', border: '1px solid rgba(200,80,60,0.4)', color: '#E0A090', borderRadius: 'var(--radius)', padding: '10px 12px', fontSize: 13 };
const foot = { marginTop: 24, textAlign: 'center', fontSize: 13, color: 'var(--muted-solid)' };
const link = { color: 'var(--gold-bright)', textDecoration: 'none' };
