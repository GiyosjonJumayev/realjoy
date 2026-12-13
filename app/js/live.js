/* Live crowd and status: how busy a place is right now and whether it's open.
   Built only from real signals: the owner's status updates, crowd reports from people proven to be
   at the place (checked-in guests, or visitors whose live location is within 1 km), and bookings
   and check-ins. Nothing is invented; when there is no recent signal the app says so. */
'use strict';
const CROWD = [
  null,
  { k: 1, label: 'Quiet', sub: 'Plenty of space, no waiting', tone: 'good' },
  { k: 2, label: 'Some people', sub: 'Easy to find a spot', tone: 'good' },
  { k: 3, label: 'Busy', sub: 'Short waits, fewer free spots', tone: 'warn' },
  { k: 4, label: 'Packed', sub: 'Long waits, hard to find space', tone: 'bad' },
];
const OPEN = {
  open: { label: 'Open', tone: 'good' },
  limited: { label: 'Partly open', tone: 'warn' },
  closed: { label: 'Closed', tone: 'bad' },
};
const LIVE = {
  window: 3 * 36e5,      // crowd reports older than 3 hours are ignored
  halfLife: 60 * 6e4,    // a report counts half as much after an hour
  repeat: 30 * 6e4,      // one report per person and place every 30 minutes (a newer one replaces it)
  weight: { owner: 1, guest: 1, visitor: .8 },
  who: { owner: 'Owner', guest: 'Guest who checked in', visitor: 'Visitor, location checked' },
};
const crowdOf = level => CROWD[clamp(Math.round(level), 1, 4)];

function pulsesFor(id) { return Store.list('pulse').filter(p => p.venueId === id).sort((a, b) => b.at - a.at); }
function tonightOf(id) { // rooms booked tonight vs capacity, from real bookings
  const d = dayIdx(now());
  const booked = activeBookings().filter(b => b.venueId === id && overlaps(nightsOf(b), [d, d + 1])).length;
  return { booked, rooms: ROOMS[id] || 0 };
}
function liveStatus(id) {
  const t = now(), all = pulsesFor(id);
  const recent = all.filter(p => p.crowd && t - p.at <= LIVE.window && p.at <= t + 6e4);
  // owner status counts for the Tashkent day it was posted on
  const ownerLast = all.find(p => p.by === 'owner' && p.status);
  const status = ownerLast && dayKey(ownerLast.at) === dayKey(t) ? { ...OPEN[ownerLast.status], key: ownerLast.status, note: ownerLast.note || '', at: ownerLast.at } : null;
  // crowd: recency-weighted average of reports, so a report from 10 minutes ago outweighs one from 2 hours ago
  let crowd = null;
  if (recent.length) {
    let sw = 0, sv = 0;
    recent.forEach(p => { const w = (LIVE.weight[p.by] || .5) * Math.pow(.5, (t - p.at) / LIVE.halfLife); sw += w; sv += w * p.crowd; });
    const level = sv / sw, c = crowdOf(level);
    crowd = { ...c, level, source: 'reports', n: recent.length, at: recent[0].at };
    const own = recent.find(p => p.by === 'owner'), others = recent.filter(p => p.by !== 'owner');
    if (own && others.length) {
      const avg = others.reduce((a, p) => a + p.crowd, 0) / others.length;
      if (avg - own.crowd >= 1.5) crowd.disagree = 'People at the place say it is busier than the owner reports.';
      else if (own.crowd - avg >= 1.5) crowd.disagree = 'People at the place say it is quieter than the owner reports.';
    }
  }
  const tonight = tonightOf(id);
  const checkins = Store.list('bookings').filter(b => b.venueId === id && b.status === 'checked_in' && b.checkedInAt && dayKey(b.checkedInAt) === dayKey(t));
  if (!crowd && tonight.rooms && tonight.booked) { // fallback: an estimate from tonight's bookings, labelled as such
    const r = tonight.booked / tonight.rooms, k = r < .35 ? 1 : r < .65 ? 2 : r < .9 ? 3 : 4;
    crowd = { ...CROWD[k], level: k, source: 'bookings', n: 0, at: null };
  }
  const times = [status && status.at, crowd && crowd.at, checkins.length && Math.max(...checkins.map(b => b.checkedInAt))].filter(Boolean);
  return { status, ownerLast, crowd, recent, tonight, checkinsToday: checkins.length, updatedAt: times.length ? Math.max(...times) : null };
}
/* short line for place cards: only real-time signals (owner status today or reports in the last 3 hours) */
function livePill(id) {
  const L = liveStatus(id);
  if (L.status && L.status.key === 'closed') return { tone: 'bad', text: 'Closed now', at: L.status.at };
  if (L.crowd && L.crowd.source === 'reports') return { tone: L.crowd.tone, text: L.crowd.label + ' now', at: L.crowd.at };
  if (L.status) return { tone: L.status.tone, text: L.status.label + ' today', at: L.status.at };
  return null;
}
const liveRank = id => { const L = liveStatus(id); if (L.status && L.status.key === 'closed') return 9; return L.crowd ? L.crowd.level + (L.crowd.source === 'reports' ? 0 : .01) : 5; };

/* ---------- who may report, and saving a report ---------- */
function liveGuestBooking(id) { // a checked-in guest staying here now
  return Store.list('bookings').find(b => b.venueId === id && b.author === T.name() && b.status === 'checked_in' && stayPhase(b) === 'during');
}
function liveMine(id) { return pulsesFor(id).find(p => p.author === T.name() && p.by !== 'owner' && now() - p.at < LIVE.repeat); }
function liveGeo() {
  return new Promise(res => {
    if (!navigator.geolocation) return res({ err: 'This browser has no location access.' });
    try {
      navigator.geolocation.getCurrentPosition(
        p => res({ lat: p.coords.latitude, lon: p.coords.longitude, acc: Math.round(p.coords.accuracy), source: 'live' }),
        e => res({ err: e.code === 1 ? 'Location is off for this site. Allow location so we can confirm you are there.' : "Couldn't get your location. Try again outside." }),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    } catch { res({ err: 'Location is blocked here.' }); }
  });
}
async function liveSend(id) {
  const d = T.live[id] || (T.live[id] = {}), v = venue(id);
  if (d.busy) return;
  if (!d.crowd) { d.msg = { t: 'bad', text: 'Pick how busy it is first.' }; return App.render(); }
  d.busy = true; d.msg = null; App.render();
  let by, proof, dist = null;
  const bk = liveGuestBooking(id);
  if (bk) { by = 'guest'; proof = 'Checked in with this booking'; }
  else {
    const g = await liveGeo();
    if (g.err) { d.busy = false; d.msg = { t: 'bad', text: g.err }; return App.render(); }
    const loc = locationCheck(g, v);
    if (!loc.ok) { d.busy = false; d.msg = { t: 'bad', text: `Only people at ${v.name} can report how busy it is. ${loc.text}.` }; return App.render(); }
    by = 'visitor'; dist = Math.round(loc.km * 1000); proof = `Live location, ${dist < 100 ? 'on site' : dist + ' m away'}`;
  }
  const prev = liveMine(id);
  const doc = { venueId: id, by, author: T.name(), crowd: d.crowd, note: (d.note || '').trim().slice(0, 120), at: now(), proof, bookingId: bk ? bk.id : null, dist };
  try { await Store.set('pulse', prev ? prev.id : uid('pl'), doc); }
  catch { d.busy = false; d.msg = { t: 'bad', text: "Your report didn't save. Check your connection and try again." }; return App.render(); }
  T.live[id] = { open: false, msg: { t: 'good', text: prev ? 'Thanks, your report was updated.' : 'Thanks. Families planning a trip see your report now.' } };
  toast('Crowd report shared'); App.render();
}

/* ---------- traveller views ---------- */
function liveMeter(c) {
  return `<div class="crowd ${c ? c.tone : ''}" role="img" aria-label="${c ? `Crowd level ${Math.round(c.level)} of 4, ${esc(c.label)}` : 'No crowd information'}">${[1, 2, 3, 4].map(k => `<i class="${c && k <= Math.round(c.level) ? 'on' : ''}"></i>`).join('')}</div>`;
}
function livePlaceBlock(id) {
  const v = venue(id), L = liveStatus(id), d = T.live[id] || {};
  const st = L.status, c = L.crowd, closed = st && st.key === 'closed';
  const statusRow = st
    ? `<div class="live-status"><span class="tag ${st.tone}"><i class="ldot"></i>${esc(st.label)}</span><span class="small muted">${st.note ? esc(st.note) : st.key === 'open' ? 'Everything in the listing is open' : ''}</span></div>
       <div class="faint tiny mt4">Status from the owner, ${esc(ago(st.at))}</div>`
    : `<div class="live-status"><span class="tag">${icon('clock')}Status not confirmed today</span></div>
       <div class="faint tiny mt4">${L.ownerLast ? `The owner last updated it ${esc(ago(L.ownerLast.at))}${L.ownerLast.status ? ` (${esc(OPEN[L.ownerLast.status].label.toLowerCase())})` : ''}.` : "The owner hasn't shared a status yet."}</div>`;
  const crowdBody = closed && !(c && c.source === 'reports') ? `<p class="small muted">Closed now, so there's no crowd to report.</p>`
    : c ? `<div class="row between"><div><div class="crowd-label">${esc(c.label)}</div><div class="small muted">${esc(c.sub)}</div></div>${c.source === 'bookings' ? '<span class="tag">Estimate</span>' : `<span class="tag ${c.tone}"><i class="ldot"></i>Live</span>`}</div>
        ${liveMeter(c)}
        <div class="small muted mt8" id="livebasis">${c.source === 'reports' ? `From ${c.n} report${c.n > 1 ? 's' : ''} by people at the place in the last 3 hours. Newer reports count more.` : `No one has reported in the last 3 hours. Estimated from bookings: ${L.tonight.booked} of ${L.tonight.rooms} rooms taken tonight.`}</div>
        ${c.disagree ? `<div class="note warn mt8 small" id="livedisagree">${esc(c.disagree)}</div>` : ''}`
    : `<div class="crowd-label faint">No recent reports</div>${liveMeter(null)}<div class="small muted mt8" id="livebasis">Nobody at the place has reported in the last 3 hours. If you're there, tell the next family how it is.</div>`;
  const recent = L.recent.slice(0, 3);
  const picker = d.open ? `<div class="live-form mt12" id="liveform"><b class="small">How busy is it where you are?</b>
      <div class="crowdpick mt8" role="radiogroup" aria-label="How busy is it">${[1, 2, 3, 4].map(k => `<button role="radio" aria-checked="${d.crowd === k}" class="${d.crowd === k ? 'on ' + CROWD[k].tone : ''}" data-crowd="${k}" onclick="T.live['${id}'].crowd=${k};T.live['${id}'].msg=null;App.render()">${liveMeter({ ...CROWD[k], level: k })}<span>${CROWD[k].label}</span></button>`).join('')}</div>
      <label class="field mt8"><span>Anything to add? <span class="faint">(optional)</span></span><input class="input" id="livenote" maxlength="120" placeholder="e.g. Lift queue about 20 minutes" value="${esc(d.note || '')}" oninput="T.live['${id}'].note=this.value"></label>
      <div class="row mt8"><button class="btn small" id="livesend" ${d.busy ? 'disabled' : ''} onclick="liveSend('${id}')">${d.busy ? '<span class="spin"></span>Checking you are there…' : 'Share report'}</button><button class="btn quiet small" onclick="T.live['${id}'].open=false;T.live['${id}'].msg=null;App.render()">Cancel</button></div>
      <p class="faint tiny mt8">${liveGuestBooking(id) ? 'You checked in here, so your report is marked as from a guest.' : 'We check your live location once to confirm you are at the place. It is not stored.'}</p></div>` : '';
  const mine = liveMine(id);
  return `<div class="block" id="live"><h2>Right now <small id="liveupdated">${L.updatedAt ? 'updated ' + esc(ago(L.updatedAt)) : 'no live updates yet'}</small></h2>
    <div class="panel live">
      ${statusRow}
      <div class="live-crowd mt12" id="livecrowd">${crowdBody}</div>
      <div class="live-stats mt12"><div><b>${L.tonight.booked}<span class="faint"> / ${L.tonight.rooms}</span></b><span>rooms booked tonight</span></div><div><b>${L.checkinsToday}</b><span>guest${L.checkinsToday === 1 ? '' : 's'} checked in today</span></div></div>
      ${recent.length ? `<div class="live-recent mt12" id="liverecent">${recent.map(p => `<div class="finding"><span class="dot ${CROWD[p.crowd].tone}"></span><div><b>${esc(CROWD[p.crowd].label)}</b><span>${esc(LIVE.who[p.by] || 'Visitor')}, ${esc(ago(p.at))}${p.note ? ': ' + esc(p.note) : ''}</span></div></div>`).join('')}</div>` : ''}
      ${d.msg ? `<div class="note ${d.msg.t} mt12 small" id="livemsg">${esc(d.msg.text)}</div>` : ''}
      ${picker || `<button class="btn quiet small mt12" id="livereport" onclick="T.live['${id}']={open:true,crowd:${mine ? mine.crowd : 'null'}};App.render()">${icon('user')}${mine ? 'Update your report' : "I'm here, report how busy it is"}</button>`}
    </div></div>`;
}

/* ---------- owner: post today's status ---------- */
const OL = {};
function liveOwnerCard(v) {
  const L = liveStatus(v.id), last = L.ownerLast, d = OL[v.id] || (OL[v.id] = { status: last ? last.status : 'open', crowd: last ? last.crowd || null : null, note: last ? last.note || '' : '' });
  const fresh = L.status;
  const guestReps = L.recent.filter(p => p.by !== 'owner');
  return `<div class="card mt16" id="ownerlive"><h3>Live status for visitors <small>${fresh ? 'posted ' + esc(ago(fresh.at)) : 'not posted today'}</small></h3>
    <div class="grid g2">
      <div>
        <p class="small muted">Families check this before they drive out. Post it each morning and whenever something changes, like a closed pool or a full slope.</p>
        <div class="small muted mt12" style="font-weight:600">Today you are</div>
        <div class="seg mt4" role="radiogroup" aria-label="Opening status">${Object.entries(OPEN).map(([k, o]) => `<button role="radio" id="ostatus-${k}" aria-checked="${d.status === k}" class="${d.status === k ? 'on ' + o.tone : ''}" onclick="OL['${v.id}'].status='${k}';App.render()">${o.label}</button>`).join('')}</div>
        <div class="small muted mt12" style="font-weight:600">How busy is it now</div>
        <div class="seg mt4" role="radiogroup" aria-label="Crowd level">${[1, 2, 3, 4].map(k => `<button role="radio" id="ocrowd-${k}" aria-checked="${d.crowd === k}" class="${d.crowd === k ? 'on ' + CROWD[k].tone : ''}" ${d.status === 'closed' ? 'disabled' : ''} onclick="OL['${v.id}'].crowd=OL['${v.id}'].crowd===${k}?null:${k};App.render()">${CROWD[k].label}</button>`).join('')}</div>
        <label class="field mt12"><span>Note for visitors${d.status === 'limited' ? '' : ' <span class="faint">(optional)</span>'}</span><input class="input" id="onote" maxlength="120" placeholder="${d.status === 'closed' ? 'e.g. Closed for maintenance until Saturday' : "e.g. Pool closed for winter, spa open"}" value="${esc(d.note)}" oninput="OL['${v.id}'].note=this.value"></label>
        ${d.err ? `<div class="note bad mt8 small">${esc(d.err)}</div>` : ''}
        <div class="row wrap mt12"><button class="btn" id="opost" onclick="liveOwnerPost('${v.id}')">Post status</button>
          ${last && !fresh ? `<button class="btn quiet" id="oconfirm" onclick="liveOwnerPost('${v.id}',true)">Nothing changed, confirm it</button>` : ''}</div>
      </div>
      <div><div class="small muted" style="font-weight:600">What visitors see now</div>
        <div class="panel mt8">${fresh ? `<span class="tag ${fresh.tone}"><i class="ldot"></i>${esc(fresh.label)}</span> <span class="small">${esc(fresh.note)}</span>` : '<span class="tag">Status not confirmed today</span>'}
          <div class="mt12">${L.crowd ? `<b>${esc(L.crowd.label)}</b> <span class="small muted">${L.crowd.source === 'reports' ? `from ${L.crowd.n} report${L.crowd.n > 1 ? 's' : ''}` : 'estimate from bookings'}</span>${liveMeter(L.crowd)}` : '<span class="small muted">No crowd information</span>'}</div>
          ${L.crowd && L.crowd.disagree ? `<div class="note warn small mt8">${esc(L.crowd.disagree)}</div>` : ''}</div>
        <div class="small muted mt12" style="font-weight:600">Reports from guests and visitors <span class="faint">(last 3 hours)</span></div>
        ${guestReps.length ? guestReps.slice(0, 4).map(p => `<div class="finding"><span class="dot ${CROWD[p.crowd].tone}"></span><div><b>${esc(CROWD[p.crowd].label)}</b><span>${esc(p.author)}, ${esc(LIVE.who[p.by].toLowerCase())}, ${esc(ago(p.at))}${p.note ? ': ' + esc(p.note) : ''}</span></div></div>`).join('') : '<p class="small muted mt4">None yet. Guests who checked in can report from your page.</p>'}
      </div>
    </div></div>`;
}
async function liveOwnerPost(id, confirm) {
  const d = OL[id], last = liveStatus(id).ownerLast;
  const src = confirm && last ? { status: last.status, crowd: last.crowd || null, note: last.note || '' } : d;
  if (src.status === 'limited' && !(src.note || '').trim()) { d.err = 'Say what is open or closed, so visitors know what to expect.'; return App.render(); }
  d.err = null;
  await Store.set('pulse', uid('pl'), { venueId: id, by: 'owner', author: venue(id).name, status: src.status, crowd: src.status === 'closed' ? null : src.crowd || null, note: (src.note || '').trim().slice(0, 120), at: now() });
  toast(confirm ? 'Status confirmed for today' : 'Status posted. Visitors see it now.');
}

/* keep "12 min ago" and the 3-hour window honest without a reload */
setInterval(() => {
  if (document.hidden || !Store.ready || $('#cam')) return;
  const r = App.route || '', box = $('#live');
  if (r.startsWith('place-')) { if (box && !box.contains(document.activeElement)) box.outerHTML = livePlaceBlock(r.slice(6)); }
  else if (r === 'app' || r === 'tourist') { if (!T.sheet) tRefreshList(); }
  else if (r.startsWith('owner-') && O.tab === 'overview') App.render();
}, 60000);
