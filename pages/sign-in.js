import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { signIn, useSession } from 'next-auth/react';

// Return the caller to where they were (e.g. mid-order on /viewer) after login,
// instead of always dumping them on /viewer. Only allow same-site relative paths.
function safeCallback(cb) {
  const s = Array.isArray(cb) ? cb[0] : cb;
  return (typeof s === 'string' && s.startsWith('/') && !s.startsWith('//')) ? s : '/viewer';
}

export default function SignInPage() {
  const router = useRouter();
  const { status } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === 'authenticated') router.replace(safeCallback(router.query.callbackUrl));
  }, [status, router]);

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await signIn('credentials', { redirect: false, email: email.trim(), password });
      if (res?.error) { try { sessionStorage.setItem('gac_email', email.trim()); } catch (e2) {} setError('mismatch'); }
      else router.replace(safeCallback(router.query.callbackUrl));
    } catch (err) {
      setError('We could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={wrap}>
      <div style={card}>
        <a href="/" style={{ ...brand, textDecoration: 'none', display: 'block', textAlign: 'center' }}>
          Great Art <span style={{ color: 'var(--gold-bright)', fontStyle: 'italic' }}>Classics</span>
        </a>
        <div style={eyebrow}>Members</div>
        <h1 style={title}>Sign in</h1>

        <form onSubmit={onSubmit}>
          <label style={label}>Email</label>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required style={input} autoComplete="email" />
          <label style={label}>Password</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required style={input} autoComplete="current-password" />
          {router.query.reset && !error && <div style={okBox}>Your password was updated. Sign in with your new password.</div>}
          {error === 'mismatch' ? (
            <div style={errBox}>
              <b>That email and password don&apos;t match.</b> Check for typos, or <a href="/forgot-password" style={{ ...link, textDecoration: 'underline' }}>reset your password</a>. We&apos;ll email you a link to choose a new one. No account yet? <a href="/sign-up" style={{ ...link, textDecoration: 'underline' }}>Create one</a>.
            </div>
          ) : error ? <div style={errBox}>{error}</div> : null}
          <div style={{ textAlign: 'right', marginTop: 10 }}><a href="/forgot-password" style={{ ...link, fontSize: 12 }}>Forgot your password?</a></div>
          <button type="submit" disabled={busy} style={{ ...primaryBtn, opacity: busy ? 0.6 : 1 }}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div style={foot}>
          No account? <a href={router.query.callbackUrl ? '/sign-up?callbackUrl=' + encodeURIComponent(safeCallback(router.query.callbackUrl)) : '/sign-up'} style={link}>Create one</a>
        </div>
      </div>
    </div>
  );
}

const wrap = { minHeight: '100vh', background: 'var(--charcoal)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'var(--sans)' };
const card = { width: '100%', maxWidth: 380, background: 'var(--charcoal-2)', border: '1px solid rgba(240,234,214,0.14)', boxShadow: 'inset 0 0 0 1px rgba(156,124,56,0.22)', borderRadius: 'var(--radius)', padding: '40px 38px' };
const brand = { fontFamily: 'var(--serif)', fontSize: 20, fontWeight: 500, color: '#F5F1E8', marginBottom: 22, letterSpacing: '.02em' };
const eyebrow = { textAlign: 'center', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.24em', color: 'var(--gold-bright)', marginBottom: 10 };
const title = { fontFamily: 'var(--serif)', fontWeight: 500, fontSize: 32, color: '#F5F1E8', textAlign: 'center', margin: '0 0 28px' };
const label = { display: 'block', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', color: 'var(--gold-bright)', margin: '16px 0 7px', letterSpacing: '.18em' };
const input = { width: '100%', boxSizing: 'border-box', background: '#1A1714', border: '1px solid rgba(240,234,214,0.2)', borderRadius: 'var(--radius)', padding: '12px 13px', color: '#F5F1E8', fontSize: 14, outline: 'none', fontFamily: 'var(--sans)' };
const primaryBtn = { width: '100%', marginTop: 26, background: 'var(--gold-bright)', color: 'var(--charcoal)', border: 'none', borderRadius: 'var(--radius)', padding: '13px', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.14em', cursor: 'pointer', fontFamily: 'var(--sans)' };
const errBox = { marginTop: 16, background: 'rgba(180,60,40,0.14)', border: '1px solid rgba(200,80,60,0.4)', color: '#E0A090', borderRadius: 'var(--radius)', padding: '10px 12px', fontSize: 13 };
const okBox = { marginTop: 16, background: 'rgba(60,140,90,0.16)', border: '1px solid rgba(90,180,120,0.4)', color: '#A8DDB8', borderRadius: 'var(--radius)', padding: '10px 12px', fontSize: 13 };
const foot = { marginTop: 24, textAlign: 'center', fontSize: 13, color: 'var(--muted-solid)' };
const link = { color: 'var(--gold-bright)', textDecoration: 'none' };
