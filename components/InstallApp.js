import { useEffect, useState } from 'react';

// Registers the service worker and offers "Install the app" once, politely.
// Android/desktop Chrome uses the native install prompt; iPhone gets Add to Home Screen steps.
export default function InstallApp() {
  const [evt, setEvt] = useState(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    let dismissed = 0; try { dismissed = Number(localStorage.getItem('gac_install_dismissed') || 0); } catch (e) {}
    if (standalone || Date.now() - dismissed < 14 * 864e5) return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
    setIos(isIos);
    const onPrompt = e => { e.preventDefault(); setEvt(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    const t = setTimeout(() => setShow(true), 30000);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); clearTimeout(t); };
  }, []);

  if (!show || (!evt && !ios)) return null;
  const close = () => { try { localStorage.setItem('gac_install_dismissed', String(Date.now())); } catch (e) {} setShow(false); };
  const install = async () => { if (evt) { evt.prompt(); try { await evt.userChoice; } catch (e) {} } close(); };

  return (
    <div role="dialog" aria-label="Install the app" style={{ position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 900, maxWidth: 420, margin: '0 auto', background: '#1B2A41', color: '#F3EFE8', border: '1px solid #B8942A', borderRadius: 10, padding: '14px 16px', boxShadow: '0 12px 40px rgba(0,0,0,.4)', fontFamily: 'var(--sans, system-ui)' }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>Install Great Art Classics</div>
      <div style={{ fontSize: 13, lineHeight: 1.5, color: '#D8D2C4', marginBottom: 10 }}>
        {evt ? 'Add the app to your device for one-tap browsing and holiday gifts.' : 'On iPhone: tap the Share button, then “Add to Home Screen”.'}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        {evt && <button onClick={install} style={{ background: '#B8942A', color: '#14110E', border: 0, borderRadius: 6, padding: '9px 16px', fontWeight: 600, cursor: 'pointer' }}>Install</button>}
        <button onClick={close} style={{ background: 'transparent', color: '#D8D2C4', border: '1px solid rgba(240,234,214,.3)', borderRadius: 6, padding: '9px 16px', cursor: 'pointer' }}>{evt ? 'Not now' : 'Got it'}</button>
      </div>
    </div>
  );
}
