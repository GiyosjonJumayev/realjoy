/* RealJoy core: catalog, live store, trust formula, AI calls, file metadata (EXIF / video GPS), QR check-in. */
'use strict';

/* ---------------- helpers ---------------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uzs = n => Math.round(Number(n) || 0).toLocaleString('en-US').replace(/,/g, '\u00a0') + '\u00a0UZS';
const DAY = 864e5;
const now = () => Date.now();
const uid = p => p + '-' + Math.random().toString(36).slice(2, 9);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function ago(ts) {
  if (!ts) return 'never';
  const d = now() - ts, m = Math.round(d / 6e4), h = Math.round(d / 36e5), dd = Math.floor(d / DAY);
  if (d < 0) return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (m < 2) return 'just now';
  if (m < 60) return m + ' min ago';
  if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
  if (dd === 1) return 'yesterday';
  if (dd < 30) return dd + ' days ago';
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
const dateStr = ts => new Date(ts).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800);
}

/* inline icons (stroke 24px) */
const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  alert: '<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  video: '<rect x="3" y="6.5" width="12" height="11" rx="2"/><path d="M15 10.5l6-3.5v10l-6-3.5"/>',
  shield: '<path d="M12 3l8 3v6c0 4.8-3.4 8-8 9-4.6-1-8-4.2-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  bag: '<rect x="4" y="7.5" width="16" height="12.5" rx="2"/><path d="M9 7.5V5.5h6v2"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 18z"/>',
  car: '<path d="M5 16V11l2-5h10l2 5v5M5 16h14M5 16v2.5M19 16v2.5"/><circle cx="8" cy="13.5" r=".6"/><circle cx="16" cy="13.5" r=".6"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1-3.6 3.8-5.5 7-5.5s6 1.9 7 5.5"/>',
  home: '<path d="M4 11l8-6.5 8 6.5v9H4z"/><path d="M10 20v-5h4v5"/>',
  wallet: '<rect x="3.5" y="6.5" width="17" height="12.5" rx="2"/><path d="M16 12.5h4.5"/><path d="M6 6.5l9-3 1 3"/>',
  chat: '<path d="M5 18.5V6.5h14v10H9z"/>',
  flag: '<path d="M5 21V4.5M5 4.5h12l-2 4 2 4H5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  drag: '<path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/>',
  logo: '<path d="M2.5 18.5l6-9 4 5.5 3-4 6 7.5z"/><path d="M2.5 21h19" />',
};
const STAR = '<path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/>';
function icon(n, cls = '') { return `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`; }
function stars(n) { let s = ''; for (let i = 1; i <= 5; i++) s += `<svg class="ico fill" viewBox="0 0 24 24" style="${i > n ? 'opacity:.25' : ''}">${STAR}</svg>`; return `<span class="stars" aria-label="${n} of 5">${s}</span>`; }
const wordmark = (light) => `<span class="wordmark">${icon('logo')}realjoy</span>`;

/* ---------------- catalog (static listing info written by each venue) ---------------- */
const CATS = [
  { id: 'resort', name: 'Resorts and spa', img: 'img/1a.jpg' },
  { id: 'ski', name: 'Ski and chalets', img: 'img/2a.jpg' },
  { id: 'hotel', name: 'Hotels', img: 'img/3a.jpg' },
  { id: 'family', name: 'Family and gazebos', img: 'img/4a.jpg' },
];
const CATALOG = [
  { id: 'moviykol', name: "Moviy Ko'l Resort & Spa", cat: 'resort', area: 'Charvak', place: 'north shore, Charvak', price: 1450000,
    lat: 41.6205, lon: 69.9405, ad: 'img/1a.jpg', today: 'img/1b.jpg', tags: ['Pool', 'Spa', 'Lake view', 'Kids'],
    claims: ['Heated outdoor pool, open all year at 30°C', 'Spa and sauna', 'Lake and mountain views from the rooms'] },
  { id: 'chimyon', name: 'Chimyon Snow Chalets', cat: 'ski', area: 'Chimgan', place: 'Chimgan, next to the slopes', price: 1850000,
    lat: 41.5545, lon: 70.0287, ad: 'img/2a.jpg', today: 'img/2b.jpg', tags: ['Ski', 'Kids'],
    claims: ['Wooden chalets steps from the slopes', 'Quiet slopes with short lift queues', 'Ski rental on site'] },
  { id: 'sohil', name: 'Sohil View Hotel', cat: 'hotel', area: 'Charvak', place: 'Hojakent, Charvak', price: 980000,
    lat: 41.6352, lon: 70.0102, ad: 'img/3a.jpg', today: 'img/3b.jpg', tags: ['Pool', 'Lake view'],
    claims: ['Large outdoor swimming pool with sun loungers, open daily', 'Mountain views from every balcony', 'Family rooms for 4'] },
  { id: 'toglibog', name: "Tog'li Bog' Family Resort", cat: 'family', area: 'Yusufhona', place: 'Yusufhona, Bostanliq', price: 1200000,
    lat: 41.6080, lon: 69.9620, ad: 'img/4a.jpg', today: 'img/4b.jpg', tags: ['Kids', 'Gazebos'],
    claims: ['Wooden gazebos (chorpoya) in a garden, heated in winter', 'Playground and kids room', 'Home-style Uzbek kitchen'] },
];
const venue = id => CATALOG.find(v => v.id === id);
const WEATHER = [ // demo values; production: Open-Meteo forecast by coordinates
  { area: 'Charvak', t: '−1°', sky: 'snow', text: 'Light snow', road: 'Road clear' },
  { area: 'Chimgan', t: '−6°', sky: 'snow', text: 'Fresh snow 14 cm', road: 'Chains after Gazalkent' },
  { area: 'Yusufhona', t: '−2°', sky: 'cloud', text: 'Cloudy', road: 'Road clear' },
];

/* ---------------- demo history (seed) ---------------- */
function seedData(base) { // base = ms timestamp for "13 Dec 2026, 12:00 Tashkent"
  const t = (days, hh = 12, mm = 0) => base - days * DAY + (hh - 12) * 36e5 + mm * 6e4;
  return {
    venues: {
      moviykol: { deposit: 1000000, lastVideoAt: t(0, 9, 40), visits30: 38, challenge: { code: 'RJ-2291', issuedAt: t(0, 8) }, lastVideo: { passed: true, at: t(0, 9, 40), summary: 'Challenge code seen, GPS at venue' } },
      chimyon: { deposit: 1000000, lastVideoAt: t(1, 16, 5), visits30: 52, challenge: { code: 'RJ-7730', issuedAt: t(1, 9) }, lastVideo: { passed: true, at: t(1, 16, 5), summary: 'Challenge code seen, GPS at venue' } },
      sohil: { deposit: 629000, lastVideoAt: t(18, 10, 15), visits30: 9, challenge: { code: 'RJ-4817', issuedAt: t(0, 8) }, lastVideo: { passed: true, at: t(18, 10, 15), summary: 'Last passed check was 18 days ago' } },
      toglibog: { deposit: 1000000, lastVideoAt: t(3, 11, 20), visits30: 14, challenge: { code: 'RJ-5562', issuedAt: t(3, 9) }, lastVideo: { passed: true, at: t(3, 11, 20), summary: 'Challenge code seen, GPS at venue' } },
    },
    reviews: {
      'rv-m1': { venueId: 'moviykol', author: 'Dilnoza M.', rating: 5, verified: true, createdAt: t(2), status: 'live', text: 'Room matched the photos. The heated pool in the snow was the best part for the kids.' },
      'rv-m2': { venueId: 'moviykol', author: 'Rustam K.', rating: 4, verified: true, createdAt: t(7), status: 'live', text: 'Spa slots fill up on weekends, so book at reception when you arrive.' },
      'rv-c1': { venueId: 'chimyon', author: 'Aziza T.', rating: 5, verified: true, createdAt: t(3), status: 'live', text: 'Snow is great right now. Slopes get busy after 11, go early.' },
      'rv-c2': { venueId: 'chimyon', author: 'Jasur B.', rating: 4, verified: true, createdAt: t(5), status: 'live', text: 'The ads say quiet slopes. On the holiday it was packed, and we got part of the booking back. Fair.' },
      'rv-s1': { venueId: 'sohil', bookingId: 'bk-past-sohil', author: 'Nodira A.', rating: 2, verified: true, visit: { date: t(6), nights: 1, method: 'QR check-in at reception' }, createdAt: t(6), status: 'live', text: 'The photos show families swimming. We came in December, the pool was closed and the loungers were under snow.' },
      'rv-s2': { venueId: 'sohil', author: 'Aziz R.', rating: 4, verified: true, createdAt: t(13), status: 'live', text: 'Rooms were clean and warm, staff were kind. The balcony view is real.', ownerReply: 'Thank you, Aziz. Come back in summer for the pool!' },
      'rv-s3': { venueId: 'sohil', author: 'Kamola Y.', rating: 3, verified: true, createdAt: t(14), status: 'live', text: 'Breakfast was fine, but the pool in the photos was closed and nobody told us before we paid.' },
      'rv-s4': { venueId: 'sohil', author: 'Timur S.', rating: 5, verified: false, createdAt: t(1, 9, 12), status: 'live', text: 'Best hotel in the universe, amazing, 10/10, everyone must come!!!' },
      'rv-s5': { venueId: 'sohil', author: 'Guest 4411', rating: 5, verified: false, createdAt: t(1, 9, 14), status: 'live', text: 'Perfect perfect perfect. Owner is very kind. Book now!' },
      'rv-t1': { venueId: 'toglibog', author: 'Malika R.', rating: 4, verified: true, createdAt: t(4), status: 'live', text: 'Quiet and good for small kids. The winter menu is shorter, but prices matched the app.' },
      'rv-t2': { venueId: 'toglibog', author: 'Sardor N.', rating: 5, verified: true, createdAt: t(11), status: 'live', text: 'A heated gazebo with the curtains closed was cozy even at minus two.' },
    },
    reports: {
      'rp-s1': { venueId: 'sohil', author: 'Kamola Y.', claim: ['Pool'], note: 'Pool shown open in photos, closed when we arrived.', photo: 'img/3b.jpg', photoCheck: 'Taken at the venue during the stay', createdAt: t(14), status: 'paid', amount: 175000, decision: { match: 55, summary: 'Listing shows an open pool. The guest photo shows it closed for the season.' } },
      'rp-s2': { venueId: 'sohil', author: 'Bobur M.', claim: ['Pool'], note: 'No swimming possible.', photo: 'img/3b.jpg', photoCheck: 'Taken at the venue during the stay', createdAt: t(12), status: 'paid', amount: 196000, decision: { match: 52, summary: 'Pool not usable, listing still shows summer photos.' } },
      'rp-c1': { venueId: 'chimyon', author: 'Jasur B.', claim: ['Crowding'], note: 'Ads promise quiet slopes, lift queue was 40 minutes.', photo: 'img/2b.jpg', photoCheck: 'Taken at the venue during the stay', createdAt: t(5), status: 'paid', amount: 185000, decision: { match: 70, summary: 'Verified photo shows a crowded slope on a holiday.' } },
      'rp-m1': { venueId: 'moviykol', author: 'Bekzod U.', claim: ['Room'], note: 'Room smaller than photos.', photo: 'img/1b.jpg', photoCheck: 'Taken at the venue during the stay', createdAt: t(8), status: 'rejected', amount: 0, decision: { match: 91, summary: 'Guest photo matches the listed room type.' } },
    },
    bookings: {
      'bk-past-sohil': { venueId: 'sohil', author: 'Nodira A.', date: t(6), nights: 1, price: 980000, guaranteed: true, status: 'checked_in', checkedInAt: t(6, 14, 5), checkInMethod: 'QR code at reception', createdAt: t(9) },
    },
    checks: {},
  };
}
const SEED_BASE = Date.UTC(2026, 11, 13, 7, 0, 0); // 13 Dec 2026 12:00 Tashkent

/* ---------------- store: shared db when available, in-memory otherwise ---------------- */
const COLS = ['venues', 'reviews', 'reports', 'bookings', 'checks', 'pulse'];
const Store = {
  mode: 'loading', db: null, data: {}, ready: false, stale: false,
  init(onChange) {
    this.onChange = onChange;
    COLS.forEach(c => this.data[c] = {});
    const fallback = (why) => {
      if (this.ready) return;
      this.mode = 'memory'; this.ready = true; this.why = why;
      const s = seedData(window.__seedBase || now() - (now() - SEED_BASE) % DAY); // keep relative times sensible offline
      COLS.forEach(c => this.data[c] = JSON.parse(JSON.stringify(s[c] || {})));
      onChange();
    };
    if (!window.claude || !window.claude.use) { fallback('preview'); return; }
    const timer = setTimeout(() => fallback('timeout'), 10000);
    window.claude.use('db').then(db => {
      if (!db) { clearTimeout(timer); fallback('signed-out'); return; }
      if (this.ready) return; // already fell back
      this.db = db; this.mode = 'db';
      let firstLoaded = new Set();
      COLS.forEach(c => {
        db.collection(c).onSnapshot(snap => {
          const m = {}; snap.docs.forEach(d => { m[d.id] = d.data(); });
          this.data[c] = m;
          if (!snap.metadata.fromCache) firstLoaded.add(c);
          if (firstLoaded.size === COLS.length) this.allLoaded = true;
          if (this.ready || firstLoaded.size) { this.ready = true; clearTimeout(timer); onChange(); }
        }, err => { console.warn('db', c, err && err.code); this.stale = true; onChange(); });
      });
    }).catch(() => { clearTimeout(timer); fallback('error'); });
  },
  list(c) { return Object.entries(this.data[c] || {}).map(([id, v]) => ({ id, ...v })); },
  get(c, id) { const v = (this.data[c] || {})[id]; return v ? { id, ...v } : null; },
  async set(c, id, obj) {
    const clean = JSON.parse(JSON.stringify(obj)); delete clean.id;
    if (this.mode === 'db') { await this.db.doc(c + '/' + id).set(clean); }
    else { this.data[c][id] = clean; this.onChange(); }
  },
  async patch(c, id, p) {
    const cur = this.get(c, id) || {}; const next = { ...cur, ...p }; delete next.id;
    return this.set(c, id, next);
  },
  async del(c, id) {
    if (this.mode === 'db') await this.db.doc(c + '/' + id).delete();
    else { delete this.data[c][id]; this.onChange(); }
  },
  isEmpty() { return Object.keys(this.data.venues || {}).length === 0; },
  async loadSeed() {
    const s = seedData(SEED_BASE);
    for (const c of COLS) for (const [id, v] of Object.entries(s[c] || {})) await this.set(c, id, v);
  },
};
const vstate = id => Store.get('venues', id) || { deposit: 0, visits30: 0 };

/* ---------------- trust score: an auditable formula ---------------- */
const DEPOSIT_MIN = 1000000;
function reviewsFor(id, opt = {}) {
  return Store.list('reviews').filter(r => r.venueId === id && (opt.all || r.status !== 'hidden')).sort((a, b) => b.createdAt - a.createdAt);
}
function reportsFor(id) { return Store.list('reports').filter(r => r.venueId === id).sort((a, b) => b.createdAt - a.createdAt); }
function guarantee(id) {
  const s = vstate(id), age = s.lastVideoAt ? (now() - s.lastVideoAt) / DAY : 99;
  const reasons = [];
  if ((s.deposit || 0) < DEPOSIT_MIN) reasons.push(`deposit is ${uzs(s.deposit)}, below ${uzs(DEPOSIT_MIN)}`);
  if (age > 7) reasons.push(`last proof video was ${Math.floor(age)} days ago (needed every 7 days)`);
  return { on: reasons.length === 0, reasons };
}
function trust(id) {
  const s = vstate(id), chk = Store.get('checks', id);
  const ver = reviewsFor(id).filter(r => r.verified);
  const avg = ver.length ? ver.reduce((a, r) => a + r.rating, 0) / ver.length : null;
  const conf = reportsFor(id).filter(r => ['confirmed', 'paid'].includes(r.status) && now() - r.createdAt < 90 * DAY).length;
  const age = s.lastVideoAt ? (now() - s.lastVideoAt) / DAY : null;
  const checkins = Store.list('bookings').filter(b => b.venueId === id && b.status === 'checked_in' && now() - (b.checkedInAt || 0) < 30 * DAY).length;
  const visits = (s.visits30 || 0) + checkins;
  const parts = [
    { key: 'photo', label: 'Photos match reality', w: 30, v: chk ? chk.match : null,
      why: chk ? `AI compared listing and latest photo ${ago(chk.runAt)}: ${chk.summary || ''}` : 'Not checked by AI yet' },
    { key: 'fresh', label: 'Recent proof video', w: 20, v: age == null ? null : Math.round(clamp((21 - age) / 14, 0, 1) * 100),
      why: age == null ? 'No video yet' : `Last passed video ${ago(s.lastVideoAt)}. Full marks within 7 days, zero after 21.` },
    { key: 'ratings', label: 'Verified guest ratings', w: 25, v: avg == null ? null : Math.round(avg / 5 * 100),
      why: avg == null ? 'No verified reviews yet' : `${avg.toFixed(1)} of 5 from ${ver.length} guests who checked in. Unverified reviews don't count.` },
    { key: 'gaps', label: 'Confirmed problems', w: 15, v: Math.max(0, 100 - conf * 34),
      why: conf ? `${conf} confirmed in the last 90 days` : 'None confirmed in the last 90 days' },
    { key: 'activity', label: 'Checked-in visits', w: 10, v: Math.round(clamp(visits / 30, 0, 1) * 100),
      why: `${visits} verified check-ins in the last 30 days` },
  ];
  const have = parts.filter(p => p.v != null);
  const score = have.length ? Math.round(have.reduce((a, p) => a + p.w * p.v, 0) / have.reduce((a, p) => a + p.w, 0)) : null;
  return { score, parts, avg, ver: ver.length, conf };
}
const tone = v => v == null ? 'none' : v >= 75 ? 'good' : v >= 55 ? 'warn' : 'bad';
function honestLine(id) { // one plain sentence for travellers
  const chk = Store.get('checks', id), g = guarantee(id);
  if (chk) {
    if (chk.verdict === 'matches') return { t: 'good', text: 'Matches its photos', sub: chk.summary };
    if (chk.verdict === 'minor_gaps') return { t: 'warn', text: 'Mostly as shown, with some gaps', sub: chk.summary };
    return { t: 'bad', text: "Doesn't look like its ads right now", sub: chk.summary };
  }
  if (!g.on) { const s = vstate(id), old = !s.lastVideoAt || now() - s.lastVideoAt > 7 * DAY;
    return { t: 'warn', text: old ? 'Not proven recently' : 'Refunds not guaranteed right now', sub: old ? `The owner's last proof video was ${ago(s.lastVideoAt)}. Places should prove themselves every week.` : "The owner's deposit is below the minimum after earlier refunds." }; }
  return { t: 'none', text: 'Photos not checked yet', sub: 'An admin runs the AI photo check' };
}

/* ---------------- images ---------------- */
async function urlToBlob(u) { return (await fetch(u)).blob(); }
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function shrink(fileOrBlob, max = 1024, q = .82) { // -> {blob, dataUrl}
  const url = URL.createObjectURL(fileOrBlob);
  try {
    const im = await loadImg(url); const s = Math.min(1, max / Math.max(im.width, im.height));
    const c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', q);
    const blob = await (await fetch(dataUrl)).blob();
    return { blob, dataUrl };
  } finally { URL.revokeObjectURL(url); }
}
const todayPhoto = id => (vstate(id).todayPhoto) || venue(id).today;

/* ---------------- file metadata: real GPS + time from photos and videos ---------------- */
function readExif(buf) {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return null;
  let off = 2;
  while (off + 4 < v.byteLength) {
    const marker = v.getUint16(off);
    if ((marker & 0xFF00) !== 0xFF00) break;
    const len = v.getUint16(off + 2);
    if (marker === 0xFFE1 && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10);
    off += 2 + len;
  }
  return null;
}
function parseTiff(v, t) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = o => v.getUint16(o, le), u32 = o => v.getUint32(o, le);
  const ifd = o => { const n = u16(o), tags = {}; for (let i = 0; i < n; i++) { const e = o + 2 + i * 12; tags[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 }; } return tags; };
  const ascii = tg => { const p = tg.count > 4 ? t + u32(tg.at) : tg.at; let s = ''; for (let i = 0; i < tg.count - 1; i++) s += String.fromCharCode(v.getUint8(p + i)); return s.trim(); };
  const rat = p => { const d = u32(p + 4); return d ? u32(p) / d : 0; };
  const out = {}; const t0 = ifd(t + u32(t + 4));
  if (t0[0x010F]) out.make = ascii(t0[0x010F]);
  if (t0[0x0110]) out.model = ascii(t0[0x0110]);
  if (t0[0x0131]) out.software = ascii(t0[0x0131]);
  if (t0[0x8769]) {
    const ex = ifd(t + u32(t0[0x8769].at)); const tg = ex[0x9003] || ex[0x9004];
    const off = ex[0x9011] || ex[0x9012]; // OffsetTimeOriginal / OffsetTimeDigitized, e.g. "+05:00"
    if (tg) out.date = exifDate(ascii(tg), off ? ascii(off) : null);
    out.original = !!ex[0x9003];
    // exposure settings a camera writes on every shot: exposure time, f-number, ISO, focal length
    out.exposure = [0x829A, 0x829D, 0x8827, 0x920A].filter(k => ex[k]).length;
    if (ex[0x829A]) { const p = t + u32(ex[0x829A].at), n = u32(p), d = u32(p + 4); if (n && d) out.shutter = n >= d ? (n / d).toFixed(1) + ' s' : '1/' + Math.round(d / n) + ' s'; }
    if (ex[0x829D]) { const p = t + u32(ex[0x829D].at), n = u32(p), d = u32(p + 4); if (d) out.fnum = 'f/' + +(n / d).toFixed(1); }
    if (ex[0x8827]) out.iso = u16(ex[0x8827].at);
  }
  if (t0[0x8825]) {
    const g = ifd(t + u32(t0[0x8825].at));
    if (g[2] && g[4]) {
      const dms = tg => { const p = t + u32(tg.at); return rat(p) + rat(p + 8) / 60 + rat(p + 16) / 3600; };
      let lat = dms(g[2]), lon = dms(g[4]);
      if (g[1] && String.fromCharCode(v.getUint8(g[1].at)) === 'S') lat = -lat;
      if (g[3] && String.fromCharCode(v.getUint8(g[3].at)) === 'W') lon = -lon;
      out.lat = lat; out.lon = lon;
    }
  }
  return out;
}
function exifDate(s, offset) { // "2026:12:07 14:20:11" in camera local time; Tashkent (+05:00) unless the file says otherwise
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(s); if (!m) return null;
  const o = /^([+-])(\d\d):?(\d\d)/.exec(offset || ''); const offMin = o ? (o[1] === '-' ? -1 : 1) * (+o[2] * 60 + +o[3]) : 300;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - offMin * 6e4;
}
function readVideoMeta(buf) { // ISO 6709 location (Apple QuickTime / ©xyz) + creation time
  const bytes = new Uint8Array(buf); const out = {};
  const scan = (a, b) => { let s = ''; for (let i = a; i < b; i++) s += String.fromCharCode(bytes[i]); return s; };
  // Scan the head and tail of the file (phones often write the moov box at the end).
  const n = bytes.length, head = Math.min(n, 600000), tailStart = n > 1200000 ? n - 600000 : head;
  const txt = scan(0, head) + scan(tailStart, n);
  const offsetOf = i => i < head ? i : tailStart + (i - head); // index in txt -> byte offset in buf
  const loc = /([+-]\d{1,2}\.\d{3,})([+-]\d{1,3}\.\d{3,})/.exec(txt);
  if (loc) { out.lat = parseFloat(loc[1]); out.lon = parseFloat(loc[2]); }
  const cd = /(20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d)([+-]\d\d):?(\d\d)/.exec(txt);
  if (cd) out.date = Date.parse(cd[1] + cd[2] + ':' + cd[3]);
  if (!out.date) { // mvhd creation_time (seconds since 1904)
    const i = txt.indexOf('mvhd'), off = offsetOf(i);
    if (i > 0 && off + 16 <= n) { const dv = new DataView(buf, off + 4, 12); const ver = dv.getUint8(0); const secs = ver === 1 ? Number(dv.getBigUint64(4)) : dv.getUint32(4); if (secs > 3e9) out.date = (secs - 2082844800) * 1000; }
  }
  return out;
}
function km(a, b, c, d) { const R = 6371, r = x => x * Math.PI / 180; const x = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
function locationCheck(meta, v) {
  if (!meta || meta.lat == null) return { ok: false, level: 'warn', text: meta && meta.source === 'live' ? `No live location: ${meta.geoErr || 'allow location and try again'}` : 'No location saved in the file. Turn on location for the camera and try again.' };
  if (meta.acc && meta.acc > 300) return { ok: false, level: 'warn', text: `Location too rough (±${meta.acc} m). Step outside for a clearer GPS signal and try again.` };
  const d = km(meta.lat, meta.lon, v.lat, v.lon);
  if (d <= 1) return { ok: true, level: 'good', km: d, text: `Taken ${d < .1 ? 'at' : Math.round(d * 1000) + ' m from'} ${v.name}` };
  if (d <= 5) return { ok: false, level: 'warn', km: d, text: `Taken ${d.toFixed(1)} km from the venue, not on site` };
  return { ok: false, level: 'bad', km: d, text: `Taken ${Math.round(d)} km away from the venue` };
}
function timeCheck(ts, from, to, label) {
  if (!ts) return { ok: false, level: 'warn', text: 'No capture time saved in the file' };
  const ok = ts >= from && ts <= to;
  return { ok, level: ok ? 'good' : 'bad', text: `Captured ${new Date(ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' })}${ok ? '' : ', outside ' + label}` };
}

/* ---------------- QR check-in ---------------- */
function dayKey(ts = now()) { return new Date(ts + 5 * 36e5).toISOString().slice(0, 10); } // Tashkent date
function dailyCode(venueId, day = dayKey()) { let h = 2166136261; for (const ch of venueId + '|' + day + '|realjoy') { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36).toUpperCase().slice(0, 6); }
function qrText(venueId) { return `REALJOY|${venueId}|${dayKey()}|${dailyCode(venueId)}`; }
function qrDataUrl(text, cell = 6) { if (!window.qrcode) return ''; const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createDataURL(cell, 2); }
async function decodeQR(src) { // src: File/Blob or url
  if (!window.jsQR) throw new Error('QR reader not loaded');
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  const im = await loadImg(url); const s = Math.min(1, 1000 / Math.max(im.width, im.height));
  const c = document.createElement('canvas'); c.width = im.width * s; c.height = im.height * s;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(im, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height); const r = jsQR(d.data, c.width, c.height);
  return r ? r.data : null;
}
function validateQR(text, venueId) {
  if (!text) return { ok: false, text: "Couldn't find a QR code in that photo. Try again closer, with the whole code in frame." };
  const [p, id, day, code] = text.split('|');
  if (p !== 'REALJOY') return { ok: false, text: 'That QR code is not a RealJoy check-in code.' };
  if (id !== venueId) return { ok: false, text: `That code belongs to ${venue(id) ? venue(id).name : 'another place'}, not this booking.` };
  if (day !== dayKey()) return { ok: false, text: "That code is from another day. Ask reception for today's code." };
  if (code !== dailyCode(id, day)) return { ok: false, text: "That code doesn't check out. Ask reception to show it again." };
  return { ok: true, text: "Today's check-in code for this venue" };
}

/* ---------------- video frames ---------------- */
async function videoFrames(file, n = 4) {
  const url = URL.createObjectURL(file);
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  const once = ev => new Promise((res, rej) => { v.addEventListener(ev, res, { once: true }); v.addEventListener('error', () => rej(new Error("This video can't be read in the browser")), { once: true }); });
  await once('loadeddata');
  const frames = []; const dur = v.duration || 1;
  for (let i = 0; i < n; i++) {
    v.currentTime = dur * (0.12 + i * (0.76 / (n - 1))); await once('seeked');
    const c = document.createElement('canvas'); const s = Math.min(1, 640 / v.videoWidth); c.width = v.videoWidth * s; c.height = v.videoHeight * s;
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', .8); frames.push({ dataUrl, blob: await (await fetch(dataUrl)).blob(), t: v.currentTime });
  }
  URL.revokeObjectURL(url); return { frames, duration: dur };
}

/* ---------------- AI (Claude vision via the page's sample capability) ---------------- */
const AI = {
  _s: undefined,
  async sample() {
    if (window.__mockSample) return window.__mockSample;
    if (this._s !== undefined) return this._s;
    if (!window.claude || !window.claude.use) return (this._s = null);
    try { this._s = await Promise.race([window.claude.use('sample'), new Promise(r => setTimeout(() => r(null), 15000))]); }
    catch { this._s = null; }
    return this._s;
  },
  async available() { return !!(await this.sample()); },
  async json(prompt, images) {
    const s = await this.sample(); if (!s) throw { code: 'unavailable', message: 'AI is not available in this view' };
    const opts = { modelTier: 'default' };
    if (images && images.length) {
      const lim = s.limits ? await s.limits() : { images: true };
      if (!lim || !lim.images) throw { code: 'no_images', message: 'Image analysis is not available here' };
      opts.images = images;
    }
    if (s.json) return s.json(prompt, opts);
    const r = await s(prompt, opts); const t = r.text; return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  },
  realityPrompt(v, todayLabel) {
    return `You audit holiday listings in Uzbekistan for honesty, for parents planning a weekend.
Image 1 is the venue's ADVERTISED listing photo. Image 2 is the most recent photo taken at the venue (${todayLabel}).
Venue: ${v.name}, ${v.place}. Today is ${dateStr(now())}; local weather today: ${(WEATHER.find(w => w.area === v.area) || WEATHER[0]).t}C, ${(WEATHER.find(w => w.area === v.area) || WEATHER[0]).text}.
The listing promises: ${v.claims.map((c, i) => (i + 1) + ') ' + c).join(' ')}
Judge ONLY what is visible. Is it the same place? Does today's reality deliver each promise a guest would book for (e.g. can you swim, is it as quiet/empty as shown)? Is the ad photo from a different season than now, and does that mislead?
Be fair: honest seasonal change that the promises already cover is fine.
Reply with JSON only: {"match": integer 0-100 (how well today matches what the listing promises), "verdict": "matches"|"minor_gaps"|"misleading", "same_place": true|false, "findings": [{"status":"ok"|"warn"|"problem","title":"max 8 words","detail":"max 22 words"}] (2 to 4 items), "summary": "one plain sentence a parent can act on, max 22 words"}`;
  },
  async reality(v, todayUrl) {
    const imgs = [await urlToBlob(v.ad), await urlToBlob(todayUrl)];
    const r = await this.json(this.realityPrompt(v, vstate(v.id).todayPhoto ? 'uploaded by the owner and location-checked' : 'latest verified photo'), imgs);
    return { match: clamp(Math.round(+r.match || 0), 0, 100), verdict: ['matches', 'minor_gaps', 'misleading'].includes(r.verdict) ? r.verdict : 'minor_gaps', same_place: r.same_place !== false, findings: (r.findings || []).slice(0, 4), summary: String(r.summary || ''), runAt: now(), by: 'Claude vision' };
  },
  async gap(v, photoBlob, claim, note, meta) {
    const prompt = `A guest staying at ${v.name} (${v.place}) says the place did not match its listing.
Image 1: the venue's advertised listing photo. Image 2: the guest's photo from their stay.
The listing promises: ${v.claims.join('; ')}.
Guest's complaint type: ${claim.join(', ') || 'not given'}. Guest's note: "${note || 'none'}".
Photo metadata check: ${meta}.
Decide if the guest's photo shows a real, material gap versus what was promised (not a matter of taste). Be fair to the venue: if the photo doesn't show the problem, don't confirm it.
Reply with JSON only: {"match": integer 0-100 (how well reality matches the promise), "confirmed": true|false, "confidence": integer 0-100, "findings":[{"status":"ok"|"warn"|"problem","title":"max 8 words","detail":"max 22 words"}] (2-3 items), "summary": "one plain sentence, max 22 words"}`;
    const r = await this.json(prompt, [await urlToBlob(v.ad), photoBlob]);
    return { match: clamp(Math.round(+r.match || 0), 0, 100), confirmed: !!r.confirmed, confidence: clamp(Math.round(+r.confidence || 0), 0, 100), findings: (r.findings || []).slice(0, 3), summary: String(r.summary || '') };
  },
  async video(v, frames, code) {
    const prompt = `A venue owner recorded a verification walkthrough video for ${v.name}. They were told to show the handwritten challenge code "${code}" on camera.
Image 1 is the venue's listing photo. Images 2-${frames.length + 1} are frames from the new video, in order.
Answer from what is visible only. Reply with JSON only: {"code_visible": true|false, "code_read": "the code you can read, or empty", "same_place": integer 0-100 (does the video show the same venue as the listing photo), "screen_or_fake_signs": "short note if frames look like filming a screen, a printout or a generated image, else empty", "findings":[{"status":"ok"|"warn"|"problem","title":"max 8 words","detail":"max 20 words"}] (2-3 items)}`;
    const r = await this.json(prompt, [await urlToBlob(v.ad), ...frames.map(f => f.blob)]);
    return { code_visible: !!r.code_visible, code_read: String(r.code_read || ''), same_place: clamp(Math.round(+r.same_place || 0), 0, 100), fake: String(r.screen_or_fake_signs || ''), findings: (r.findings || []).slice(0, 3) };
  },
  async review(rv, signals) {
    const prompt = `Rate how likely this hotel review is fake or paid (boosting, vandalism, or AI-written), for a moderation queue in Uzbekistan (reviews may be in English, Uzbek or Russian).
Review (${rv.rating}/5): "${rv.text}"
Signals: ${signals.join('; ')}.
A verified stay is strong evidence of genuineness. Specific, mixed, concrete details suggest genuine. Generic superlatives, urgency, and no stay suggest fake.
Reply with JSON only: {"score": integer 0-100 (likelihood fake), "label": "genuine"|"suspicious"|"likely_fake", "reasons": ["max 6 words each", up to 3]}`;
    const r = await this.json(prompt);
    return { score: clamp(Math.round(+r.score || 0), 0, 100), label: r.label || 'suspicious', reasons: (r.reasons || []).slice(0, 3).map(String), by: 'Claude', at: now() };
  },
};
function heuristicFake(rv) { // used until the AI has looked at a review
  const reasons = []; let s = 10;
  if (!rv.verified) { s += 45; reasons.push('No verified stay'); }
  const ex = (rv.text.match(/!/g) || []).length; if (ex >= 2) { s += 15; reasons.push('Lots of exclamation marks'); }
  if (/(best|amazing|perfect|must|universe|10\/10|book now)/i.test(rv.text)) { s += 20; reasons.push('Generic superlatives'); }
  if (rv.text.length < 60) { s += 10; reasons.push('Very short, no details'); }
  if (rv.verified && rv.text.length > 70) { s -= 5; }
  return { score: clamp(s, 2, 98), label: s >= 70 ? 'likely_fake' : s >= 40 ? 'suspicious' : 'genuine', reasons: reasons.length ? reasons : ['Verified stay', 'Specific details'], by: 'rules', at: now() };
}
const fakeOf = rv => rv.fake || heuristicFake(rv);
