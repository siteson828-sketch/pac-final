import { useRef, useState } from 'react';
import Head from 'next/head';

// Slideshow maker: ~30 seconds of paintings and photographs from the collection, set to
// classical music with a poem. Runs entirely in the browser: it picks works from the site's own
// curated API, draws them on a canvas with a slow zoom, plays an original piano-and-strings
// arrangement of the Canon-in-D chord progression (or a music file you choose), and records the
// result as a downloadable video.
const W = 1280, H = 720, FPS = 30, SLIDES = 8, SLIDE_S = 3.75; // 8 x 3.75s = 30s

const POEM = [
  ['Love is the first light on a winter morning,', 'it finds every window and stays.'],
  ['The seasons turn like pages in a story:', "spring's green promise, autumn's quiet gold."],
  ['At Christmas the candles remind us', 'that joy is a gift we pass from hand to hand.'],
  ['Believe in small miracles:', 'a kind word, an open door, a lamp left burning.'],
  ['Here you belong, among friends', 'and strangers who are not yet friends.'],
  ['Make something. Paint, sing, plant, begin.', 'Creation is how the heart says yes.'],
  ['Beauty asks only that we look,', 'and in looking, we find peace.'],
  ['May we live in harmony with the earth,', 'and leave the world lovelier than we found it.'],
];

const CATS = ['famous-favorites', 'starry-nights', 'winter-wonderland', 'flowers-and-gardens', 'nativity-and-angels', 'candlelight', 'festive-feasts'];
// Only paintings, drawings, prints and photographs. Anything that is a physical object is out.
const PICTURE = /(oil|canvas|tempera|water-?colou?r|gouache|panel|acrylic|fresco|pastel|photograph|albumen|gelatin|silver print|daguerreotype|etching|engraving|lithograph|woodcut|woodblock|screenprint|drawing|ink|charcoal|print)/i;
const OBJECT = /(porcelain|ceramic|earthenware|stoneware|bronze|marble|terracotta|glass|silver(?! print)|gold|ivory|jade|textile|tapestry|embroider|furniture|vase|jewel|sculpt|statue|figurine|mask|armou?r|sword|bowl|cup|plate|dish|ewer|jug|coin|medal|clock|chair|table|cabinet|lamp|box|fan|carpet|rug|costume|dress)/i;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const imgSrc = (u) => `/api/img?url=${encodeURIComponent(u)}`;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => (im.naturalWidth > 200 ? resolve(im) : reject(new Error('tiny')));
    im.onerror = () => reject(new Error('load'));
    im.src = src;
  });
}

async function pickWorks(setNote) {
  setNote('Choosing paintings and photographs…');
  const lists = await Promise.all(CATS.map(c => fetch(`/api/holiday-curated?cat=${c}`).then(r => r.json()).catch(() => ({}))));
  const seen = new Set(); const pool = [];
  lists.forEach(l => (l.famous || []).forEach(w => {
    const k = `${w.title}|${w.artist}`;
    if (seen.has(k)) return; seen.add(k);
    const medium = `${w.medium || ''}`, title = `${w.title || ''}`;
    if (OBJECT.test(medium) || OBJECT.test(title)) return;
    if (!PICTURE.test(medium)) return;
    if (!(w.full_url || w.print_url || w.thumb_url)) return;
    pool.push(w);
  }));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const chosen = [];
  for (const w of pool) {
    if (chosen.length >= SLIDES) break;
    const urls = [w.full_url, w.print_url, w.thumb_url].filter(Boolean);
    let im = null;
    for (const u of urls) { try { im = await loadImage(imgSrc(u)); break; } catch (e) { /* try next */ } }
    if (im) { chosen.push({ im, title: w.title, artist: w.artist }); setNote(`Loaded ${chosen.length} of ${SLIDES} works…`); }
  }
  if (chosen.length < SLIDES) throw new Error('Could not load enough paintings. Try again in a moment.');
  return chosen;
}

// ---- music: original arrangement of the Canon-in-D progression (public-domain harmony) ----
const CHORDS = [[62, 66, 69], [57, 61, 64], [59, 62, 66], [54, 57, 61], [55, 59, 62], [62, 66, 69], [55, 59, 62], [57, 61, 64]];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function buildReverb(ctx) {
  const len = ctx.sampleRate * 2.6, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  const cv = ctx.createConvolver(); cv.buffer = buf; return cv;
}

function note(ctx, out, midi, t, dur, vol, type = 'triangle') {
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o2.type = 'sine'; o.frequency.value = mtof(midi); o2.frequency.value = mtof(midi) * 2;
  const g2 = ctx.createGain(); g2.gain.value = 0.25;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
  o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}

function pad(ctx, out, midis, t, dur, vol) {
  const g = ctx.createGain(), f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 0.5;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 1.1); g.gain.setValueAtTime(vol, t + dur - 1.1); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.2);
  f.connect(g); g.connect(out);
  midis.forEach((m, i) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m + 12); o.detune.value = (i - 1) * 6; o.connect(f); o.start(t); o.stop(t + dur + 0.3); });
}

async function scheduleMusic(ctx, dest, userFile) {
  const master = ctx.createGain(); master.gain.setValueAtTime(0.0001, ctx.currentTime);
  const t0 = ctx.currentTime + 0.15, total = SLIDES * SLIDE_S;
  master.gain.exponentialRampToValueAtTime(0.9, t0 + 1.2);
  master.gain.setValueAtTime(0.9, t0 + total - 2.2); master.gain.exponentialRampToValueAtTime(0.0001, t0 + total - 0.05);
  master.connect(dest); master.connect(ctx.destination);
  if (userFile) {
    const buf = await ctx.decodeAudioData(await userFile.arrayBuffer());
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(master); src.start(t0); src.stop(t0 + total);
    return t0;
  }
  const dry = ctx.createGain(), wet = ctx.createGain(), rev = buildReverb(ctx);
  dry.gain.value = 0.75; wet.gain.value = 0.55; dry.connect(master); rev.connect(wet); wet.connect(master);
  const bus = ctx.createGain(); bus.connect(dry); bus.connect(rev);
  CHORDS.forEach((ch, ci) => {
    const t = t0 + ci * SLIDE_S;
    note(ctx, bus, ch[0] - 12, t, SLIDE_S + 0.4, 0.34, 'sine'); // bass
    pad(ctx, bus, ch, t, SLIDE_S + 0.2, 0.05);
    const arp = [ch[0], ch[1], ch[2], ch[1] + 12, ch[2] + 12, ch[1] + 12, ch[2], ch[1]];
    arp.forEach((m, i) => note(ctx, bus, m + 12, t + i * (SLIDE_S / 8), 1.5, 0.2)); // piano-like arpeggio
    note(ctx, bus, ch[2] + 24 + (ci % 2 ? 2 : 0), t + SLIDE_S / 2, 2.2, 0.1); // gentle bell on top
  });
  return t0;
}

// ---- drawing ----
function drawCover(g, im, zoom, blur) {
  const s = Math.max(W / im.naturalWidth, H / im.naturalHeight) * (blur ? 1.15 : 1);
  g.save(); if (blur) g.filter = 'blur(28px) brightness(0.55)';
  g.drawImage(im, (W - im.naturalWidth * s) / 2, (H - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
  g.restore();
}
function drawSlide(g, s, p, alpha) {
  // p 0..1 progress through the slide; slow Ken Burns zoom. Portrait/odd shapes sit on a blurred backdrop.
  const im = s.im, ratio = im.naturalWidth / im.naturalHeight, zoom = 1 + 0.07 * p;
  g.save(); g.globalAlpha = alpha;
  if (ratio < 1.5) drawCover(g, im, 1, true);
  const base = ratio < 1.5 ? Math.min(W / im.naturalWidth, (H * 0.94) / im.naturalHeight) : Math.max(W / im.naturalWidth, H / im.naturalHeight);
  const sc = base * zoom, w = im.naturalWidth * sc, h = im.naturalHeight * sc;
  g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
  g.restore();
}
function drawCaption(g, lines, credit, a) {
  g.save();
  const grad = g.createLinearGradient(0, H * 0.62, 0, H); grad.addColorStop(0, 'rgba(10,8,6,0)'); grad.addColorStop(1, 'rgba(10,8,6,0.82)');
  g.fillStyle = grad; g.fillRect(0, H * 0.62, W, H * 0.38);
  g.globalAlpha = a; g.textAlign = 'center'; g.fillStyle = '#F6F0E2'; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 10;
  g.font = 'italic 40px Georgia, "Times New Roman", serif';
  g.fillText(lines[0], W / 2, H - 112); g.fillText(lines[1], W / 2, H - 62);
  g.shadowBlur = 0; g.globalAlpha = 0.85; g.textAlign = 'left'; g.fillStyle = '#E8C766'; g.font = '15px Georgia, serif';
  g.fillText(credit, 24, H - 18); g.textAlign = 'right'; g.fillText('Great Art Classics  ·  greatartclassics.org', W - 24, H - 18);
  g.restore();
}

export default function Slideshow() {
  const canvasRef = useRef(null), fileRef = useRef(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function make() {
    setBusy(true); setError(''); setResult(null);
    try {
      const slides = await pickWorks(setNote);
      setNote('Recording your 30-second slideshow…');
      const canvas = canvasRef.current; canvas.width = W; canvas.height = H;
      const g = canvas.getContext('2d');
      const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC();
      await ctx.resume();
      const dest = ctx.createMediaStreamDestination();
      const stream = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...dest.stream.getAudioTracks()]);
      const mime = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6e6, audioBitsPerSecond: 192e3 });
      const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      const done = new Promise(r => { rec.onstop = r; });
      const userFile = fileRef.current?.files?.[0] || null;
      const musicStart = await scheduleMusic(ctx, dest, userFile);
      const startAt = performance.now() + Math.max(0, (musicStart - ctx.currentTime) * 1000);
      rec.start(250);
      const total = SLIDES * SLIDE_S, FADE = 0.8;
      await new Promise(resolve => {
        const frame = () => {
          const t = Math.max(0, (performance.now() - startAt) / 1000);
          if (t >= total) return resolve();
          const i = Math.min(SLIDES - 1, Math.floor(t / SLIDE_S)), local = t - i * SLIDE_S;
          g.fillStyle = '#0B0907'; g.fillRect(0, 0, W, H);
          if (i > 0 && local < FADE) drawSlide(g, slides[i - 1], 1, 1);
          drawSlide(g, slides[i], local / SLIDE_S, i > 0 && local < FADE ? local / FADE : 1);
          const ca = Math.min(1, local / 0.6, (SLIDE_S - local) / 0.6);
          drawCaption(g, POEM[i], `${slides[i].title || ''}${slides[i].artist ? ', ' + slides[i].artist : ''}`.slice(0, 90), Math.max(0, ca));
          requestAnimationFrame(frame);
        };
        frame();
      });
      await sleep(300); rec.stop(); await done; ctx.close();
      const blob = new Blob(chunks, { type: mime.split(';')[0] });
      setResult({ url: URL.createObjectURL(blob), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' });
      setNote('Done.');
    } catch (e) { setError(e.message || 'Something went wrong.'); setNote(''); }
    setBusy(false);
  }

  const box = { background: '#14110E', color: '#E8E1D2', minHeight: '100vh', fontFamily: 'system-ui, sans-serif', padding: '32px 20px' };
  return (
    <div style={box}>
      <Head><title>Slideshow maker | Great Art Classics</title><meta name="robots" content="noindex" /></Head>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <h1 style={{ fontFamily: 'Georgia, serif', fontWeight: 400, fontSize: 32, margin: '0 0 6px' }}>Slideshow maker</h1>
        <p style={{ color: '#B0A898', lineHeight: 1.6, margin: '0 0 18px' }}>Makes a 30-second video of eight paintings and photographs from the collection, set to classical music, with a poem about love, the seasons, Christmas, joy, belief, belonging, creativity, beauty, friends, peace, harmony and the world we share. Objects like vases and sculptures are left out. Each click picks a fresh set.</p>
        <canvas ref={canvasRef} width={W} height={H} style={{ width: '100%', background: '#000', borderRadius: 8, display: result ? 'none' : 'block' }} />
        {result && <video src={result.url} controls autoPlay style={{ width: '100%', borderRadius: 8, background: '#000' }} />}
        <div style={{ margin: '16px 0', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <button onClick={make} disabled={busy} style={{ background: busy ? '#5a5143' : '#B8942A', color: '#14110E', border: 0, borderRadius: 6, padding: '13px 26px', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', fontSize: 13, cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Working…' : result ? 'Make another' : 'Make my slideshow'}</button>
          {result && <a href={result.url} download={`great-art-classics-slideshow.${result.ext}`} style={{ background: '#1B2A41', color: '#F3EFE8', border: '1px solid #B8942A', borderRadius: 6, padding: '12px 22px', textDecoration: 'none', fontWeight: 600, fontSize: 13 }}>Download .{result.ext}</a>}
          <span style={{ color: '#D4B04A', fontSize: 14 }}>{note}</span>
        </div>
        {error && <p style={{ color: '#E0A090' }}>{error}</p>}
        <p style={{ color: '#8A8178', fontSize: 13, lineHeight: 1.6 }}>
          Music: by default an original piano-and-strings arrangement of the Canon-in-D chord progression is played. To use a real recording instead, choose a file here (public-domain performances are free from Musopen or the Internet Archive):{' '}
          <input ref={fileRef} type="file" accept="audio/*" style={{ color: '#B0A898' }} />
        </p>
        <p style={{ color: '#8A8178', fontSize: 13 }}>Keep this tab open and in front while it records (about 30 seconds). Use Chrome or Edge.</p>
      </div>
    </div>
  );
}
