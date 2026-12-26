import Head from 'next/head';

// Shared shell for the Terms and Privacy pages. Plain, readable, cream on navy.
export default function LegalPage({ title, updated, description, children }) {
  return (
    <div style={{ minHeight: '100vh', background: '#14110E', color: '#E8E1D2', fontFamily: 'var(--sans, system-ui)' }}>
      <Head><title key="title">{title} | Great Art Classics</title>{description && <meta name="description" key="description" content={description} />}<meta name="robots" content="index,follow" /></Head>
      <nav style={{ padding: '20px 28px', borderBottom: '1px solid rgba(240,234,214,0.12)', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <a href="/" style={{ fontFamily: 'var(--serif, Georgia, serif)', fontSize: 22, color: '#F5F1E8', textDecoration: 'none' }}>Great Art <em style={{ color: '#D4B04A' }}>Classics</em></a>
        <span style={{ fontSize: 13 }}>
          <a href="/viewer" style={{ color: '#B0A898', marginRight: 16 }}>Gallery</a>
          <a href="/terms" style={{ color: '#B0A898', marginRight: 16 }}>Terms</a>
          <a href="/privacy" style={{ color: '#B0A898' }}>Privacy</a>
        </span>
      </nav>
      <main style={{ maxWidth: 760, margin: '0 auto', padding: '48px 24px 80px', lineHeight: 1.75, fontSize: 15 }}>
        <h1 style={{ fontFamily: 'var(--serif, Georgia, serif)', fontWeight: 400, fontSize: 38, marginBottom: 6 }}>{title}</h1>
        {updated && <p style={{ color: '#8A8178', fontSize: 13, marginBottom: 32 }}>Last updated {updated}</p>}
        {children}
        <p style={{ color: '#8A8178', fontSize: 13, marginTop: 40 }}>Questions? Email <a href="mailto:hello@greatartclassics.org" style={{ color: '#D4B04A' }}>hello@greatartclassics.org</a>.</p>
      </main>
    </div>
  );
}
export const H = ({ children }) => <h2 style={{ fontFamily: 'var(--serif, Georgia, serif)', fontWeight: 500, fontSize: 22, color: '#F5F1E8', margin: '30px 0 8px' }}>{children}</h2>;
