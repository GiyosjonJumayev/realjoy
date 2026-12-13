/* Tourist app */
'use strict';
const T = {
  f: { q: '', cat: null, area: null, maxPrice: 2000000, guaranteed: false, tags: [], sort: 'trust' },
  sheet: false,
  draft: { review: {}, report: {}, checkin: {} },
  busy: {},
  live: {},
  name() { try { return localStorage.getItem('rj-name') || 'Nodira A.'; } catch { return 'Nodira A.'; } },
};

/* ---------- home ---------- */
function tFiltered() {
  const f = T.f, q = f.q.trim().toLowerCase();
  let list = CATALOG.filter(v =>
    (!q || (v.name + ' ' + v.place + ' ' + v.area + ' ' + v.tags.join(' ')).toLowerCase().includes(q)) &&
    (!f.cat || v.cat === f.cat) && (!f.area || v.area === f.area) && v.price <= f.maxPrice &&
    (!f.guaranteed || guarantee(v.id).on) && f.tags.every(t => v.tags.includes(t)));
  const sc = id => trust(id).score ?? -1;
  if (f.sort === 'trust') list.sort((a, b) => sc(b.id) - sc(a.id));
  if (f.sort === 'price') list.sort((a, b) => a.price - b.price);
  if (f.sort === 'price-desc') list.sort((a, b) => b.price - a.price);
  if (f.sort === 'quiet') list.sort((a, b) => liveRank(a.id) - liveRank(b.id) || sc(b.id) - sc(a.id));
  return list;
}
function tPlaceCard(v) {
  const tr = trust(v.id), g = guarantee(v.id), h = honestLine(v.id), lp = livePill(v.id);
  return `<a class="place" href="#place-${v.id}" data-place="${v.id}">
    <div class="ph"><img src="${esc(todayPhoto(v.id))}" alt="${esc(v.name)}, recent photo" loading="lazy">
      <div class="score"><b>${tr.score ?? '–'}</b><span>trust</span></div>
      <div class="proof">${g.on ? `<span class="tag good">${icon('shield')}Money-back guarantee</span>` : `<span class="tag warn">${icon('clock')}Guarantee paused</span>`}</div>
    </div>
    <h3>${esc(v.name)}</h3>
    <div class="line">${esc(v.place)}</div>
    ${lp ? `<div class="live-line ${lp.tone}" data-live="${v.id}"><i class="ldot"></i><b>${esc(lp.text)}</b><span class="faint">${esc(ago(lp.at))}</span></div>` : ''}
    <div class="row between mt4"><span class="tag ${h.t === 'none' ? '' : h.t}">${esc(h.text)}</span><span class="price">${uzs(v.price)}<span class="faint small"> a night</span></span></div>
  </a>`;
}
function tActiveChips() {
  const f = T.f, chips = [];
  if (f.cat) chips.push(['cat', CATS.find(c => c.id === f.cat).name]);
  if (f.area) chips.push(['area', f.area]);
  if (f.guaranteed) chips.push(['guaranteed', 'Money-back guarantee']);
  f.tags.forEach(t => chips.push(['tag:' + t, t]));
  if (f.maxPrice < 2000000) chips.push(['price', 'Up to ' + uzs(f.maxPrice)]);
  return chips.map(([k, l]) => `<button class="chip on" onclick="tClearFilter('${k}')">${esc(l)} ${icon('x')}</button>`).join('');
}
function tClearFilter(k) {
  if (k === 'cat') T.f.cat = null; else if (k === 'area') T.f.area = null; else if (k === 'guaranteed') T.f.guaranteed = false;
  else if (k === 'price') T.f.maxPrice = 2000000; else if (k.startsWith('tag:')) T.f.tags = T.f.tags.filter(t => t !== k.slice(4));
  App.render();
}
function tHome() {
  const list = tFiltered(), first = T.name().split(' ')[0];
  const nFilters = (T.f.area ? 1 : 0) + (T.f.guaranteed ? 1 : 0) + T.f.tags.length + (T.f.maxPrice < 2000000 ? 1 : 0);
  return `<div class="pad">
    <div class="greet">Where to this weekend, ${esc(first)}?</div>
    <label class="search field">${icon('search')}<input class="input" id="q" placeholder="Charvak, ski, pool, kids…" value="${esc(T.f.q)}" oninput="T.f.q=this.value;tRefreshList()" aria-label="Search places"></label>
    <div class="weather" aria-label="Conditions today">${WEATHER.map(w => `<div class="wx"><div class="row between"><b>${esc(w.area)}</b><span class="temp">${w.t}</span></div><div class="muted">${icon(w.sky)} ${esc(w.text)}</div><div class="muted">${icon('car')} ${esc(w.road)}</div></div>`).join('')}</div>
    <div class="faint tiny mt4">Sample conditions for the demo. Live version reads the forecast by coordinates.</div>
    <div class="cats">${CATS.map(c => `<button class="cat ${T.f.cat === c.id ? 'on' : ''}" onclick="T.f.cat=T.f.cat==='${c.id}'?null:'${c.id}';App.render()" aria-pressed="${T.f.cat === c.id}"><img src="${c.img}" alt=""><span>${esc(c.name)}</span></button>`).join('')}</div>
    <div class="listhead"><h2 id="count">${list.length} ${list.length === 1 ? 'place' : 'places'}</h2>
      <div class="row"><select class="input" style="padding:7px 10px;width:auto" aria-label="Sort" onchange="T.f.sort=this.value;tRefreshList()">
        <option value="trust" ${T.f.sort === 'trust' ? 'selected' : ''}>Most trusted</option><option value="price" ${T.f.sort === 'price' ? 'selected' : ''}>Cheapest</option><option value="price-desc" ${T.f.sort === 'price-desc' ? 'selected' : ''}>Most expensive</option><option value="quiet" ${T.f.sort === 'quiet' ? 'selected' : ''}>Quietest now</option></select>
        <button class="btn quiet small" id="filters" onclick="T.sheet=true;App.render()">${icon('filter')}Filters${nFilters ? ' (' + nFilters + ')' : ''}</button></div></div>
    <div class="chips">${tActiveChips()}</div>
    <div id="list">${list.map(tPlaceCard).join('') || `<div class="empty">Nothing matches these filters.<br><button class="link mt8" onclick="tResetFilters()">Clear filters</button></div>`}</div>
    <p class="faint tiny mt24">Places are fictional and photos are AI-generated for this demo. Destinations are real: Charvak, Chimgan and Yusufhona in Bostanliq district.</p>
  </div>${T.sheet ? tSheet() : ''}`;
}
function tRefreshList() { const l = $('#list'); if (!l) return; const list = tFiltered(); l.innerHTML = list.map(tPlaceCard).join('') || `<div class="empty">Nothing matches "${esc(T.f.q)}".<br><button class="link mt8" onclick="tResetFilters()">Clear search and filters</button></div>`; $('#count').textContent = list.length + (list.length === 1 ? ' place' : ' places'); }
function tResetFilters() { T.f = { q: '', cat: null, area: null, maxPrice: 2000000, guaranteed: false, tags: [], sort: T.f.sort }; App.render(); }
function tSheet() {
  const f = T.f, tags = ['Pool', 'Ski', 'Spa', 'Kids', 'Lake view', 'Gazebos'];
  return `<div class="sheet-bg" onclick="if(event.target===this){T.sheet=false;App.render()}"><div class="sheet" role="dialog" aria-label="Filters">
    <div class="row between"><h3>Filters</h3><button onclick="T.sheet=false;App.render()" aria-label="Close">${icon('x')}</button></div>
    <div class="mt16"><div class="small muted" style="font-weight:600">Area</div><div class="chips">${[null, 'Charvak', 'Chimgan', 'Yusufhona'].map(a => `<button class="chip ${f.area === a ? 'on' : ''}" onclick="T.f.area=${a ? `'${a}'` : 'null'};App.render()">${a || 'Anywhere'}</button>`).join('')}</div></div>
    <div class="mt16"><div class="small muted" style="font-weight:600">Has</div><div class="chips">${tags.map(t => `<button class="chip ${f.tags.includes(t) ? 'on' : ''}" onclick="T.f.tags=T.f.tags.includes('${t}')?T.f.tags.filter(x=>x!=='${t}'):[...T.f.tags,'${t}'];App.render()">${t}</button>`).join('')}</div></div>
    <div class="mt16"><div class="row between small"><span class="muted" style="font-weight:600">Price a night</span><b id="pv">up to ${uzs(f.maxPrice)}</b></div>
      <input class="range" type="range" min="800000" max="2000000" step="50000" value="${f.maxPrice}" oninput="T.f.maxPrice=+this.value;$('#pv').textContent='up to '+uzs(this.value)" onchange="App.render()" aria-label="Maximum price"></div>
    <label class="toggle mt8"><span>Only places with a money-back guarantee</span><input type="checkbox" ${f.guaranteed ? 'checked' : ''} onchange="T.f.guaranteed=this.checked;App.render()"></label>
    <div class="row mt16"><button class="btn quiet" onclick="tResetFilters()">Clear all</button><button class="btn block" style="flex:1" onclick="T.sheet=false;App.render()">Show ${tFiltered().length} places</button></div>
  </div></div>`;
}

/* ---------- place ---------- */
function tPlace(id) {
  const v = venue(id); if (!v) return tHome();
  const tr = trust(id), g = guarantee(id), h = honestLine(id), chk = Store.get('checks', id);
  const revs = reviewsFor(id), shown = revs.filter(r => r.verified), unver = revs.filter(r => !r.verified);
  const s = vstate(id);
  return `<div style="position:relative">
    <a class="backbtn" href="#app" aria-label="Back">${icon('back')}</a>
    <div class="compare" id="cmp" style="--cut:50%">
      <img src="${esc(todayPhoto(id))}" alt="Recent photo of ${esc(v.name)}"><img class="ad" src="${v.ad}" alt="Advertised photo of ${esc(v.name)}">
      <div class="divider"></div><div class="knob">${icon('drag')}</div>
      <span class="lbl l">In their ads</span><span class="lbl r">${s.todayPhotoCheck && s.todayPhotoAt ? "Verified photo" : "Recent"}, ${esc(ago(s.todayPhotoAt || s.lastVideoAt))}</span>
      <span class="hint">Drag to compare</span>
      <input type="range" min="0" max="100" value="50" aria-label="Compare advertised photo with recent photo" oninput="$('#cmp').style.setProperty('--cut',this.value+'%')">
    </div></div>
  <div class="pad">
    <h1 class="ptitle">${esc(v.name)}</h1>
    <div class="muted">${icon('pin')} ${esc(v.place)}</div>
    <div class="verdict ${h.t}">${h.t === 'good' ? icon('check') : h.t === 'none' ? icon('clock') : icon('alert')}<div><b>${esc(h.text)}</b><p>${esc(h.sub || '')}</p></div></div>
    ${livePlaceBlock(id)}
    <div class="block"><h2>Trust score <small>how it's worked out</small></h2>
      <div class="panel"><div class="trust"><div class="num">${tr.score ?? '–'}<small> / 100</small></div></div>
        <div class="small muted mt8">${g.on ? `${icon('shield')} <b style="color:var(--pine)">Money-back guarantee on.</b> ${uzs(s.deposit)} held in deposit. If the place doesn't match its listing, you get up to 20% back.` : `${icon('clock')} <b style="color:#9a6213">Guarantee paused:</b> ${esc(g.reasons.join('; '))}.`}</div>
        <div class="mt12">${tr.parts.map(p => `<div class="factor"><span>${esc(p.label)} <span class="faint tiny">${p.w}%</span></span><b>${p.v == null ? '–' : p.v}</b><div class="bar"><i style="width:${p.v ?? 0}%;background:var(--${tone(p.v) === 'good' ? 'pine' : tone(p.v) === 'warn' ? 'apricot' : 'cherry'})"></i></div><div class="why">${esc(p.why)}</div></div>`).join('')}</div>
      </div></div>
    <div class="block"><h2>What they promise <small>from their listing</small></h2>
      <div class="panel">${v.claims.map(c => `<div class="promise">${icon('flag')}<span>${esc(c)}</span></div>`).join('')}</div></div>
    <div class="block"><h2>AI photo check <small>${chk ? esc(ago(chk.runAt)) : 'not run yet'}</small></h2>
      <div class="panel" id="aicheck">${tCheckBody(v, chk)}</div></div>
    <div class="block"><h2>Today</h2><div class="panel">${(() => { const w = WEATHER.find(x => x.area === v.area); return `<div class="promise">${icon(w.sky)}<span>${w.t}, ${esc(w.text)}</span></div><div class="promise">${icon('car')}<span>${esc(w.road)}</span></div><div class="promise">${icon('video')}<span>Owner's last proof video: ${esc(ago(s.lastVideoAt))}</span></div>`; })()}</div></div>
    <div class="block" id="reviews"><h2>Verified visit reviews <small>${shown.length}</small></h2>
      ${bkReviewSummary(id, shown)}
      <div class="panel ${shown.length ? 'mt12' : 'mt8'}">${shown.length ? shown.map(tReview).join('') : '<p class="muted">No verified reviews yet.</p>'}</div>
      ${unver.length ? `<p class="faint small mt8">${unver.length} review${unver.length > 1 ? 's' : ''} from people with no verified stay ${unver.length > 1 ? 'are' : 'is'} hidden and not counted.</p>` : ''}</div>
  </div>
  <div class="bookbar"><div class="p"><b>${uzs(v.price)}</b><span>a night${g.on ? ', guaranteed' : ''}</span></div><a class="btn" id="bookbtn" href="#book-${id}">Book</a></div>`;
}
function tReview(r) {
  return `<div class="review" data-review="${esc(r.id)}"><div class="row between"><span class="who">${esc(r.author)}</span>${stars(r.rating)}</div>
    ${vBadge(r)}
    <p>${esc(r.text)}</p>${r.ownerReply ? `<div class="reply"><b>Reply from the owner:</b> ${esc(r.ownerReply)}</div>` : ''}</div>`;
}
function tCheckBody(v, chk) {
  const busy = T.busy['check-' + v.id];
  if (busy) return `<div class="row">${'<span class="spin"></span>'}<span>Comparing the ad photo with the recent photo…</span></div>`;
  const err = T.busy['checkerr-' + v.id];
  const body = chk ? `<div class="row between"><b>${chk.match}% match</b><span class="tag ${chk.verdict === 'matches' ? 'good' : chk.verdict === 'minor_gaps' ? 'warn' : 'bad'}">${chk.verdict === 'matches' ? 'Matches' : chk.verdict === 'minor_gaps' ? 'Some gaps' : 'Misleading'}</span></div>
     <div class="mt8">${(chk.findings || []).map(f => `<div class="finding"><span class="dot ${f.status === 'ok' ? 'good' : f.status === 'warn' ? 'warn' : 'bad'}"></span><div><b>${esc(f.title)}</b><span>${esc(f.detail)}</span></div></div>`).join('')}</div>
     <p class="faint tiny mt8">Checked by ${esc(chk.by || 'AI')} on the photos above, ${esc(ago(chk.runAt))}.</p>`
    : `<p class="muted small">Nobody has run the check on this place yet.</p>`;
  return body + (err ? `<div class="note warn mt8">${esc(err)}</div>` : '') + `<button class="btn quiet small mt12" onclick="runReality('${v.id}')">${icon('camera')}${chk ? 'Check again' : 'Run the check'}</button>`;
}
async function runReality(id) {
  const v = venue(id); T.busy['check-' + id] = true; T.busy['checkerr-' + id] = null; App.render();
  try { const r = await AI.reality(v, todayPhoto(id)); await Store.set('checks', id, r); toast('Photo check saved'); }
  catch (e) { T.busy['checkerr-' + id] = e && e.code === 'unavailable' ? "AI isn't available in this view. Open the app from Claude while signed in." : "The check didn't finish: " + (e.message || e.code || 'try again'); }
  T.busy['check-' + id] = false; App.render();
}

/* ---------- booking rules ---------- */
const TZ = 5 * 36e5;
const dayIdx = ts => Math.floor((ts + TZ) / DAY);                  // Tashkent calendar day number
const arrivalTs = di => di * DAY - TZ + 14 * 36e5;                    // 14:00 check-in on that day
const ROOMS = { moviykol: 24, chimyon: 12, sohil: 30, toglibog: 8 };  // demo capacity per night
const nightsOf = b => { const s = dayIdx(b.date); return [s, s + (b.nights || 1)]; };
const overlaps = (a, b) => a[0] < b[1] && b[0] < a[1];
const activeBookings = () => Store.list('bookings').filter(b => b.status !== 'cancelled' && b.status !== 'not_honored');
function stayPhase(b) { // before | during | after (in Tashkent days)
  const [s, e] = nightsOf(b), d = dayIdx(now());
  return d < s ? 'before' : d <= e ? 'during' : 'after';   // checkout day counts as "during"
}
const daysAfterCheckout = b => dayIdx(now()) - nightsOf(b)[1];
function bookingProblems(venueId, startDay, nights) {
  const want = [startDay, startDay + nights], me = T.name();
  const mineSame = activeBookings().find(b => b.author === me && b.venueId === venueId && overlaps(nightsOf(b), want));
  const mineOther = activeBookings().find(b => b.author === me && b.venueId !== venueId && overlaps(nightsOf(b), want));
  let full = null;
  for (let d = want[0]; d < want[1]; d++) {
    const taken = activeBookings().filter(b => b.venueId === venueId && overlaps(nightsOf(b), [d, d + 1])).length;
    if (taken >= ROOMS[venueId]) { full = d; break; }
  }
  return { mineSame, mineOther, full };
}
const dayLabel = di => { const t = dayIdx(now()); const s = new Date(arrivalTs(di)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Tashkent' }); return di === t ? 'Tonight, ' + s : di === t + 1 ? 'Tomorrow, ' + s : s; };

/* ---------- booking ---------- */
function tBook(id) {
  const v = venue(id), g = guarantee(id), today = dayIdx(now());
  const d = T.draft.book && T.draft.book.venueId === id ? T.draft.book : (T.draft.book = { venueId: id, day: today, nights: 1, adults: 2, kids: 0 });
  const p = bookingProblems(id, d.day, d.nights), total = v.price * d.nights;
  const step = (k, min, max, label) => `<div class="row between"><span>${label}</span><div class="row"><button class="btn quiet small" aria-label="Fewer ${label}" ${d[k] <= min ? 'disabled' : ''} onclick="T.draft.book.${k}--;App.render()">−</button><b style="width:24px;text-align:center" id="n-${k}">${d[k]}</b><button class="btn quiet small" aria-label="More ${label}" ${d[k] >= max ? 'disabled' : ''} onclick="T.draft.book.${k}++;App.render()">+</button></div></div>`;
  let warn = '';
  if (p.mineSame) warn = `<div class="note bad mt12" id="dupwarn"><strong>You already booked ${esc(v.name)} for these dates</strong>${esc(dateStr(p.mineSame.date))}, ${p.mineSame.nights} night${p.mineSame.nights > 1 ? 's' : ''}. <a class="link" href="#trips">See it in My trips</a> or pick other dates.</div>`;
  else if (p.full != null) warn = `<div class="note bad mt12"><strong>No rooms left on ${esc(dayLabel(p.full))}</strong>Try another date.</div>`;
  else if (p.mineOther) warn = `<div class="note warn mt12" id="otherwarn"><strong>You already have a stay at ${esc(venue(p.mineOther.venueId).name)} that night</strong>${d.confirmOther ? 'Tap the button again to book both.' : 'Book this one too only if you really need two places.'}</div>`;
  const blocked = !!(p.mineSame || p.full != null), busy = T.busy.book;
  return `<div class="pad"><div class="row" style="padding-top:14px"><a href="#place-${id}" class="link">${icon('back')} Back</a></div>
    <h1 class="ptitle">Book ${esc(v.name)}</h1>
    <div class="panel mt16 stack">
      <label class="field"><span>Arrival</span><select class="input" id="arrival" onchange="T.draft.book.day=+this.value;T.draft.book.confirmOther=false;App.render()">${Array.from({ length: 14 }, (_, i) => today + i).map(di => `<option value="${di}" ${d.day === di ? 'selected' : ''}>${dayLabel(di)}</option>`).join('')}</select></label>
      <label class="field"><span>Nights</span><select class="input" id="nights" onchange="T.draft.book.nights=+this.value;T.draft.book.confirmOther=false;App.render()">${[1, 2, 3, 4].map(n => `<option value="${n}" ${d.nights === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${step('adults', 1, 6, 'Adults')}${step('kids', 0, 6, 'Kids')}
    </div>
    ${warn}
    ${bkGuaranteeCard(v, g, total)}
    <div class="row between mt16"><span class="muted">Total for ${d.nights} night${d.nights > 1 ? 's' : ''}</span><b style="font-size:18px">${uzs(total)}</b></div>
    <button class="btn block mt12" id="confirmbook" ${blocked || busy ? 'disabled' : ''} onclick="tConfirmBook('${id}')">${busy ? '<span class="spin"></span>Booking…' : `Book and pay ${uzs(total)}`}</button>
    <p class="faint tiny mt8" style="text-align:center">You pay now, and RealJoy holds it until you check in. Demo, no real payment is taken.</p></div>`;
}
async function tConfirmBook(id) {
  if (T.busy.book) return;                       // double-tap guard
  const v = venue(id), d = T.draft.book, p = bookingProblems(id, d.day, d.nights);
  if (p.mineSame || p.full != null) return App.render();
  if (p.mineOther && !d.confirmOther) { d.confirmOther = true; return App.render(); }
  T.busy.book = true; App.render();
  try {
    const bid = uid('bk'), on = guarantee(id).on;
    await Store.set('bookings', bid, { venueId: id, author: T.name(), date: arrivalTs(d.day), nights: d.nights, adults: d.adults, kids: d.kids, price: v.price * d.nights, guaranteed: on,
      ref: bookingRef(bid), payment: 'held', terms: { roomHeld: true, notHonoredBonus: on ? NOT_HONORED_BONUS : 0, matchShare: on ? MATCH_SHARE : 0 }, status: 'booked', createdAt: now() });
    T.draft.book = null; App.go('booked-' + bid);
  } catch (e) { toast("Booking didn't save. Check your connection and try again."); }
  finally { T.busy.book = false; }
}
async function tCancel(bid) {
  if (T.busy['cancel-' + bid]) return; T.busy['cancel-' + bid] = true;
  await Store.patch('bookings', bid, { status: 'cancelled', cancelledAt: now() });
  T.busy['cancel-' + bid] = false; T.confirmCancel = null; toast('Booking cancelled');
}

/* ---------- trips ---------- */
function tTrips() {
  const mine = Store.list('bookings').filter(b => b.author === T.name());
  const rank = b => b.status === 'cancelled' ? 3 : stayPhase(b) === 'after' ? 2 : 1;
  mine.sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? a.date - b.date : b.date - a.date));
  return `<div class="pad"><div class="greet">My trips</div>
    ${mine.length ? mine.map(tTrip).join('') : `<div class="empty">No trips yet.<br><a class="link" href="#app">Find a place for the weekend</a></div>`}
    <p class="faint small mt24">Only guests who check in at the place can review it or ask for money back. Check-in opens on your arrival day and uses the QR code at reception, or the location saved in a photo you take there.</p></div>`;
}
function tTrip(b) {
  const v = venue(b.venueId), phase = stayPhase(b), reps = Store.list('reports').filter(r => r.bookingId === b.id);
  const reviewed = Store.list('reviews').some(r => r.bookingId === b.id);
  const guests = b.adults != null ? `${b.adults} adult${b.adults > 1 ? 's' : ''}${b.kids ? `, ${b.kids} kid${b.kids > 1 ? 's' : ''}` : ''}` : (b.guests || '');
  const cancelled = b.status === 'cancelled', inn = b.status === 'checked_in', nh = b.status === 'not_honored';
  const tag = cancelled ? '<span class="tag">Cancelled</span>' : nh ? '<span class="tag bad">Not honoured</span>' : inn ? `<span class="tag good">${icon('check')}Checked in</span>` : phase === 'after' ? '<span class="tag">Not checked in</span>' : '<span class="tag info">Booked</span>';
  let acts = '';
  if (!cancelled && !inn && !nh) {
    if (phase === 'before') acts = `<div class="acts one"><button class="btn quiet" disabled>${icon('clock')}Check-in opens ${esc(dateStr(b.date))}</button></div>`;
    else if (phase === 'during') acts = `<div class="acts one"><a class="btn ink" href="#checkin-${b.id}">${icon('qr')}I've arrived, check in</a></div>`;
    if (phase === 'before' || phase === 'during') acts += T.confirmCancel === b.id
      ? `<div class="row mt8"><span class="small" style="flex:1">Cancel this booking?</span><button class="btn warn small" id="cancelyes-${b.id}" onclick="tCancel('${b.id}')">Yes, cancel</button><button class="btn quiet small" onclick="T.confirmCancel=null;App.render()">Keep it</button></div>`
      : `<button class="link small mt8" onclick="T.confirmCancel='${b.id}';App.render()">Cancel booking</button>`;
    if (canClaimNotHonored(b)) acts += `<a class="link small mt8 nhlink" id="nohonor-${b.id}" href="#nohonor-${b.id}">${icon('alert')}They can't take my booking</a>`;
  }
  if (nh && ['before', 'during'].includes(phase)) acts += bkRebook(b);
  if (inn) {
    const canReview = !reviewed && daysAfterCheckout(b) <= 30, canReport = !reps.length && daysAfterCheckout(b) <= 7;
    const btns = [reviewed ? `<a class="btn quiet" href="#place-${v.id}">See your review</a>` : canReview ? `<a class="btn quiet" href="#review-${b.id}">Write a review</a>` : '',
      canReport ? `<a class="btn warn" href="#report-${b.id}">${icon('alert')}Report a problem</a>` : ''].filter(Boolean);
    if (btns.length) acts = `<div class="acts ${btns.length === 1 ? 'one' : ''}">${btns.join('')}</div>`;
    if (!reps.length && daysAfterCheckout(b) > 7) acts += `<p class="faint tiny mt8">Problem reports close 7 days after checkout.</p>`;
    if (phase === 'during') acts += `<a class="link small mt8" style="display:inline-flex;gap:6px" id="tripcrowd-${b.id}" href="#place-${v.id}" onclick="T.live['${v.id}']={open:true}">${icon('user')}Tell others how busy it is right now</a>`;
  }
  return `<div class="panel trip" data-trip="${b.id}" style="${cancelled ? 'opacity:.6' : ''}"><div class="head"><img src="${esc(todayPhoto(v.id))}" alt=""><div style="flex:1"><b>${esc(v.name)}</b><span class="small muted">${dateStr(b.date)}, ${b.nights} night${b.nights > 1 ? 's' : ''}${guests ? ', ' + esc(guests) : ''}<br>${uzs(b.price)}${b.guaranteed ? ', guaranteed' : ''}${b.ref ? `<br><span class="tiny faint" style="white-space:nowrap">Code ${esc(b.ref)}</span>` : ''}</span></div>${tag}</div>
    ${inn ? `<div class="small muted mt8">${esc(b.checkInMethod || '')}${b.checkedInAt ? ', ' + esc(ago(b.checkedInAt)) : ''}</div>` : ''}
    ${reps.map(r => r.kind === 'not_honored' ? bkNhLine(r) : `<div class="note ${r.status === 'paid' ? 'good' : r.status === 'rejected' ? 'bad' : 'info'} mt8"><strong>${r.status === 'paid' ? uzs(r.amount) + ' paid back to you' : r.status === 'confirmed' ? (r.amount ? 'Problem confirmed, refund of ' + uzs(r.amount) + ' waiting for approval' : 'Problem confirmed. No refund: this booking had no guarantee.') : r.status === 'rejected' ? 'Report not confirmed' : r.status === 'disputed' ? 'The owner disputed your report. An admin will decide.' : 'Report sent, waiting for review'}</strong>${esc(r.decision ? r.decision.summary : '')}</div>`).join('')}
    ${acts}</div>`;
}

/* ---------- check-in ---------- */
function tCheckin(bid) {
  const b = Store.get('bookings', bid); if (!b) return tTrips(); const v = venue(b.venueId); const d = T.draft.checkin;
  if (b.status !== 'booked' || stayPhase(b) !== 'during') return tTrips();
  return `<div class="pad"><div class="row" style="padding-top:14px"><a href="#trips" class="link">${icon('back')} My trips</a></div>
    <h1 class="ptitle">Check in at ${esc(v.name)}</h1>
    <div class="panel mt16"><b>Scan the QR code at reception</b><p class="small muted mt4">The code changes every day, so an old photo of it won't work.</p>
      <button class="btn block mt12" id="scanqr" onclick="tScanQR('${bid}')">${icon('qr')}Scan the QR code</button>
      <button class="btn quiet block mt8" id="demoqr" onclick="tCheckinQR('${bid}','demo')">Use the demo QR from the owner dashboard</button></div>
    <div class="panel mt12"><b>Or check in with your location</b><p class="small muted mt4">Take any photo here. The app records where and when you took it.</p>
      <button class="btn quiet block mt12" id="gpscheck" onclick="tCheckinPhoto('${bid}')">${icon('pin')}Take a photo here</button></div>
    ${d.msg ? `<div class="note ${d.ok ? 'good' : 'bad'} mt12"><strong>${d.ok ? 'Checked in' : "Couldn't check you in"}</strong>${esc(d.msg)}</div>` : ''}
    <p class="faint tiny mt16">The in-app camera uses live GPS. If your browser blocks the camera, your phone's camera app is used and the location is read from the photo file instead.</p></div>`;
}
async function tScanQR(bid) {
  const r = await Cam.open({ kind: 'qr', title: 'Scan the check-in QR', hint: 'Point the camera at the code at reception.' });
  if (!r) return;
  return tCheckinQR(bid, r.text == null ? 'none' : r, r.meta.source);
}
async function tCheckinQR(bid, src, source) {
  const b = Store.get('bookings', bid); let text;
  if (!b || b.status !== 'booked' || stayPhase(b) !== 'during') return App.go('trips');
  try { text = src === 'demo' ? await decodeQR(qrDataUrl(qrText(b.venueId), 8)) : src === 'none' ? null : src.text; }
  catch (e) { T.draft.checkin = { ok: false, msg: e.message }; return App.render(); }
  const r = validateQR(text, b.venueId);
  if (!r.ok) { T.draft.checkin = { ok: false, msg: r.text }; return App.render(); }
  const how = src === 'demo' ? 'Checked in with the venue QR (demo code)' : source === 'live' ? 'Checked in by scanning the venue QR live' : 'Checked in with a photo of the venue QR';
  await Store.patch('bookings', bid, { status: 'checked_in', checkedInAt: now(), checkInMethod: how, payment: 'released' });
  T.draft.checkin = {}; toast('Checked in. Enjoy your stay.'); App.go('trips');
}
async function tCheckinPhoto(bid) {
  const b = Store.get('bookings', bid), v = venue(b.venueId);
  const r = await Cam.open({ kind: 'photo', title: 'Check in with your location', hint: `Take any photo at ${v.name}.` });
  if (!r) return;
  const meta = r.meta || {};
  const loc = locationCheck(meta, v), tm = timeCheck(meta.date, now() - 12 * 36e5, now() + 36e5, 'the last 12 hours');
  if (!loc.ok || !tm.ok) { T.draft.checkin = { ok: false, msg: `${loc.text}. ${tm.text}.` }; return App.render(); }
  await Store.patch('bookings', bid, { status: 'checked_in', checkedInAt: now(), payment: 'released', checkInMethod: `Checked in by location, ${loc.km < .1 ? 'on site' : Math.round(loc.km * 1000) + ' m from the entrance'} (${evidenceNote(meta)})` });
  T.draft.checkin = {}; toast('Checked in by location'); App.go('trips');
}

/* ---------- review ---------- */
function tReviewForm(bid) {
  const b = Store.get('bookings', bid); if (!b || b.status !== 'checked_in' || Store.list('reviews').some(r => r.bookingId === bid) || daysAfterCheckout(b) > 30) return tTrips(); const v = venue(b.venueId);
  const d = T.draft.review[bid] || (T.draft.review[bid] = { rating: 0, text: '' });
  return `<div class="pad"><div class="row" style="padding-top:14px"><a href="#trips" class="link">${icon('back')} My trips</a></div>
    <h1 class="ptitle">How was ${esc(v.name)}?</h1>
    <div class="note good mt12" id="vnote"><strong class="row">${icon('shield')}Your review gets the Verified visit badge</strong>You checked in on ${esc(dateStr(b.checkedInAt || b.date))} (${esc(visitMethod(b))}), so families will know you really stayed.</div>
    <div class="panel mt16"><div class="ratepick" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map(n => `<button class="${n <= d.rating ? 'on' : ''}" role="radio" aria-checked="${n === d.rating}" aria-label="${n} stars" onclick="T.draft.review['${bid}'].rating=${n};App.render()"><svg class="ico fill" viewBox="0 0 24 24">${STAR}</svg></button>`).join('')}</div>
      <label class="field mt12"><span>What should the next family know?</span><textarea class="input" id="rvtext" placeholder="Did it look like the photos? Anything you wish you'd known?" oninput="T.draft.review['${bid}'].text=this.value">${esc(d.text)}</textarea></label></div>
    ${d.err ? `<div class="note bad mt12">${esc(d.err)}</div>` : ''}
    <button class="btn block mt12" id="postreview" onclick="tPostReview('${bid}')">Post review</button></div>`;
}
async function tPostReview(bid) {
  if (T.busy['rv-' + bid]) return;
  const b = Store.get('bookings', bid), d = T.draft.review[bid];
  if (Store.list('reviews').some(r => r.bookingId === bid)) return App.go('trips');
  if (!b || b.status !== 'checked_in' || !d) return App.go('trips');      // only guests who checked in can post
  if (!d.rating) { d.err = 'Choose a star rating first.'; return App.render(); }
  if ((d.text || '').trim().length < 10) { d.err = 'Write at least a sentence so it helps other families.'; return App.render(); }
  T.busy['rv-' + bid] = true;
  const id = uid('rv');
  const rv = { venueId: b.venueId, bookingId: bid, author: T.name(), rating: d.rating, text: d.text.trim(), verified: true, visit: { date: b.date, nights: b.nights || 1, checkedInAt: b.checkedInAt || null, method: visitMethod(b) }, createdAt: now(), status: 'live' };
  try { await Store.set('reviews', id, rv); } catch (e) { T.busy['rv-' + bid] = false; d.err = "Review didn't save. Try again."; return App.render(); }
  T.busy['rv-' + bid] = false; delete T.draft.review[bid]; toast('Review posted'); App.go('place-' + b.venueId);
  setTimeout(() => { const el = document.querySelector(`[data-review="${id}"]`); if (el) el.scrollIntoView({ block: 'center' }); }, 60);
  AI.available().then(ok => ok && AI.review(rv, [rv.verified ? 'verified stay (QR or GPS check-in)' : 'no verified stay', 'account has 1 previous review']).then(f => Store.patch('reviews', id, { fake: f })).catch(() => {}));
}

/* ---------- report a problem ---------- */
function tReportForm(bid) {
  const b = Store.get('bookings', bid);
  if (!b || (!T.busy['report-' + bid] && (b.status !== 'checked_in' || Store.list('reports').some(r => r.bookingId === bid) || daysAfterCheckout(b) > 7))) return tTrips();
  const v = venue(b.venueId);
  const d = T.draft.report[bid] || (T.draft.report[bid] = { claim: [], note: '' });
  const busy = T.busy['report-' + bid];
  if (busy) return `<div class="pad" style="padding-top:60px"><div class="ptitle">Checking your report</div><ul class="checklist panel mt16">${busy.map(s => `<li><span class="st">${s.state === 'done' ? `<span style="color:var(--pine)">${icon('check')}</span>` : s.state === 'fail' ? `<span style="color:var(--cherry)">${icon('x')}</span>` : '<span class="spin"></span>'}</span><div><b>${esc(s.label)}</b>${s.text ? `<div class="small muted">${esc(s.text)}</div>` : ''}</div></li>`).join('')}</ul></div>`;
  return `<div class="pad"><div class="row" style="padding-top:14px"><a href="#trips" class="link">${icon('back')} My trips</a></div>
    <h1 class="ptitle">What didn't match?</h1><p class="muted mt4">${esc(v.name)}, ${dateStr(b.date)}</p>
    <div class="panel mt16"><div class="chips">${['Pool', 'Room', 'Cleanliness', 'Crowding', 'Price', 'Other'].map(c => `<button class="chip ${d.claim.includes(c) ? 'on' : ''}" onclick="tToggleClaim('${bid}','${c}')">${c}</button>`).join('')}</div>
      <label class="field mt12"><span>Tell us briefly</span><textarea class="input" id="rpnote" placeholder="e.g. The listing shows the pool open, it was closed" oninput="T.draft.report['${bid}'].note=this.value">${esc(d.note)}</textarea></label></div>
    <div class="panel mt12"><b>Add a photo you took there</b><p class="small muted mt4">We check where and when it was taken from the file, then compare it with their listing.</p>
      ${d.photo ? `<div class="upload mt12" style="cursor:default"><img src="${d.photo.dataUrl}" alt="Your photo"><div class="small mt8">${esc(d.photo.locText)}</div><div class="faint tiny mt4">${esc(d.photo.source)}</div>${d.photo.flags.map(f => `<div class="note warn mt8 small">${esc(f)}</div>`).join('')}</div>` : ''}
      <button class="btn ${d.photo ? 'quiet' : ''} block mt12" id="takephoto" onclick="tReportCamera('${bid}')">${icon('camera')}${d.photo ? 'Take another photo' : 'Take a photo'}</button>
      <div class="row wrap mt8"><span class="faint tiny">Demo photos:</span><button class="link tiny" id="demophoto" onclick="tPickReportPhoto('${bid}','img/guest-${v.id === 'moviykol' ? 'moviykol' : 'sohil'}.jpg')">taken at a venue</button><button class="link tiny" onclick="tPickReportPhoto('${bid}','img/guest-wrong-place.jpg')">taken in Tashkent</button></div></div>
    ${d.err ? `<div class="note bad mt12">${esc(d.err)}</div>` : ''}
    <button class="btn block mt12" id="sendreport" onclick="tSendReport('${bid}')">Send report</button>
    <p class="faint tiny mt8">${b.guaranteed ? 'This booking has the money-back guarantee: up to ' + uzs(b.price * .2) + '.' : "This booking didn't have the guarantee, so a confirmed report lowers the place's score but no refund is paid."}</p></div>`;
}
function tToggleClaim(bid, c) { const d = T.draft.report[bid]; d.claim = d.claim.includes(c) ? d.claim.filter(x => x !== c) : [...d.claim, c]; App.render(); }
async function tReportCamera(bid) {
  const v = venue(Store.get('bookings', bid).venueId);
  const r = await Cam.open({ kind: 'photo', title: 'Photo of the problem', hint: `Show what doesn't match the listing at ${v.name}.` });
  if (r) tPickReportPhoto(bid, r.blob, r.meta);
}
async function tPickReportPhoto(bid, src, liveMeta) {
  if (!src) return; const b = Store.get('bookings', bid), v = venue(b.venueId), d = T.draft.report[bid];
  const blob = typeof src === 'string' ? await urlToBlob(src) : src;
  const meta = liveMeta && liveMeta.source === 'live' ? liveMeta : { ...(readExif(await blob.arrayBuffer()) || {}), source: 'file' };
  const loc = locationCheck(meta, v), tm = timeCheck(meta.date, arrivalTs(nightsOf(b)[0]) - 14 * 36e5, arrivalTs(nightsOf(b)[1]) + 10 * 36e5, 'your stay');
  const small = await shrink(blob, 900, .8);
  d.photo = { ...small, meta, loc, tm, locText: `${loc.text}. ${tm.text}.`, source: evidenceNote(meta), flags: fileRedFlags(meta) }; d.err = null; App.render();
}
async function tSendReport(bid) {
  if (T.busy['report-' + bid]) return;
  const b = Store.get('bookings', bid), v = venue(b.venueId), d = T.draft.report[bid];
  if (!d.claim.length) { d.err = 'Pick what didn\'t match.'; return App.render(); }
  if (!d.photo) { d.err = 'Add a photo you took there. It is how we check the problem.'; return App.render(); }
  const steps = [{ label: 'Visit verified', state: 'done', text: b.checkInMethod || 'Checked in' }, { label: 'Photo location and time', state: 'run' }, { label: 'Comparing with the listing', state: 'wait' }];
  T.busy['report-' + bid] = steps; App.render();
  const locOk = d.photo.loc.ok && d.photo.tm.ok;
  steps[1].state = locOk ? 'done' : 'fail'; steps[1].text = d.photo.locText; steps[2].state = 'run'; App.render();
  let decision = null, status = 'needs_review';
  if (!locOk) { decision = { match: null, confirmed: false, summary: "The photo wasn't taken at the venue during your stay, so it can't support a refund." }; status = 'rejected'; steps[2].state = 'fail'; steps[2].text = 'Skipped: the photo has to be from the venue, during your stay'; }
  else {
    try { decision = await AI.gap(v, d.photo.blob, d.claim, d.note, d.photo.locText); status = decision.confirmed && decision.confidence >= 60 ? 'confirmed' : decision.confirmed ? 'needs_review' : 'rejected'; steps[2].state = 'done'; steps[2].text = decision.summary; }
    catch (e) { decision = { match: null, confirmed: false, summary: 'Sent to an admin to review by hand.' }; steps[2].state = 'done'; steps[2].text = "AI isn't available here, so an admin will review it."; }
  }
  App.render();
  const amount = status === 'confirmed' && b.guaranteed ? Math.round(b.price * .2) : 0;
  await Store.set('reports', uid('rp'), { venueId: v.id, bookingId: bid, author: b.author, claim: d.claim, note: d.note, photo: d.photo.dataUrl, photoCheck: d.photo.locText + ' ' + d.photo.source + '.', photoFlags: d.photo.flags, createdAt: now(), status, amount, decision: { match: decision.match, summary: decision.summary, findings: decision.findings || [], confidence: decision.confidence ?? null } });
  setTimeout(() => { delete T.busy['report-' + bid]; delete T.draft.report[bid]; App.go('trips'); }, 1400);
}

/* ---------- shell ---------- */
function tShell(route) {
  let body;
  if (route.startsWith('place-')) body = tPlace(route.slice(6));
  else if (route.startsWith('book-')) body = tBook(route.slice(5));
  else if (route.startsWith('booked-')) body = bkConfirmation(route.slice(7));
  else if (route.startsWith('nohonor-')) body = bkNotHonoredForm(route.slice(8));
  else if (route === 'trips') body = tTrips();
  else if (route.startsWith('checkin-')) body = tCheckin(route.slice(8));
  else if (route.startsWith('review-')) body = tReviewForm(route.slice(7));
  else if (route.startsWith('report-')) body = tReportForm(route.slice(7));
  else body = tHome();
  const onPlace = route.startsWith('place-');
  const tab = route === 'trips' || /^(checkin|review|report|booked|nohonor)-/.test(route) ? 'trips' : 'app';
  return `<div class="phone">${onPlace ? '' : `<div class="t-top">${wordmark()}<a class="switch" href="#start">${esc(T.name())}, switch role</a></div>`}
    ${body}
    ${onPlace ? '' : `<nav class="tabbar"><button class="${tab === 'app' ? 'on' : ''}" onclick="App.go('app')">${icon('compass')}Explore</button><button class="${tab === 'trips' ? 'on' : ''}" id="tab-trips" onclick="App.go('trips')">${icon('bag')}My trips</button></nav>`}</div>`;
}
