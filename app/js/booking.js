/* Guaranteed booking: what each booking promises, the confirmation screen, "the place couldn't take my booking"
   with a full refund and rebooking, and the "Verified visit" badge on reviews from guests who checked in. */
'use strict';
const MATCH_SHARE = .2;     // up to 20% back when the place doesn't match its listing (guaranteed bookings)
const NOT_HONORED_BONUS = .2; // on top of the full refund when a guaranteed booking isn't honoured, paid from the deposit
const NH_REASONS = ['No room for us', 'Place was closed', 'Asked us to pay more', 'Other'];

const bookingRef = id => 'RJ-' + String(id || '').replace(/^bk-/, '').replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase();
const guestsText = b => b.adults != null ? `${b.adults} adult${b.adults > 1 ? 's' : ''}${b.kids ? `, ${b.kids} kid${b.kids > 1 ? 's' : ''}` : ''}` : (b.guests || '');
const nhReport = bid => Store.list('reports').find(r => r.bookingId === bid && r.kind === 'not_honored');
function visitMethod(b) {
  const m = (b && b.checkInMethod) || '';
  return /QR/i.test(m) ? 'QR check-in at reception' : /location|GPS/i.test(m) ? 'location check-in' : 'checked in';
}

/* What a booking promises. `on` = this place's guarantee is on right now. Used before and after booking. */
function guaranteeTerms(v, on, total) {
  return [
    { icon: 'home', title: 'Your room is held', text: on
      ? `If ${v.name} can't take you when you arrive, you get the full ${uzs(total)} back, plus ${uzs(total * NOT_HONORED_BONUS)} from the owner's deposit for the trouble, and we show you guaranteed places nearby.`
      : `If ${v.name} can't take you when you arrive, you get the full ${uzs(total)} back.` },
    on ? { icon: 'flag', title: 'As shown in the listing', text: `If the place doesn't match its listing, report it with a photo within 7 days of checkout. A confirmed problem pays back up to ${uzs(total * MATCH_SHARE)}.` } : null,
    { icon: 'wallet', title: 'Paid only after you check in', text: 'RealJoy holds your payment and releases it to the place when you check in there.' },
    { icon: 'clock', title: 'Free cancellation', text: 'Cancel for free until the day you arrive.' },
  ].filter(Boolean);
}
const termsHtml = terms => `<div class="rules terms">${terms.map(t => `<div>${icon(t.icon)}<span><b>${esc(t.title)}.</b> ${esc(t.text)}</span></div>`).join('')}</div>`;

function bkGuaranteeCard(v, g, total) {
  return `<div class="panel guar ${g.on ? 'on' : 'off'} mt12" id="guarantee">
    <b class="row">${icon(g.on ? 'shield' : 'clock')}${g.on ? 'Guaranteed booking' : 'Booking without the full guarantee'}</b>
    <p class="small muted mt4">${g.on ? `Backed by the owner's ${uzs(vstate(v.id).deposit)} deposit, held by RealJoy.` : `This place's guarantee is paused: ${esc(g.reasons.join('; '))}. You're still covered if they can't take your booking.`}</p>
    <div class="mt12">${termsHtml(guaranteeTerms(v, g.on, total))}</div></div>`;
}

/* ---------- confirmation ---------- */
function bkConfirmation(bid) {
  const b = Store.get('bookings', bid);
  if (!b || b.author !== T.name()) return tTrips();
  const v = venue(b.venueId), on = !!b.guaranteed, g = guestsText(b);
  return `<div class="pad confirm">
    <div class="okhead"><span class="okbadge">${icon('check')}</span><h1 class="ptitle">You're booked</h1>
      <p class="muted mt4">${esc(v.name)} is holding your room${b.nights > 1 ? ` for ${b.nights} nights` : ''}.</p></div>
    <div class="panel ticket mt16">
      <div class="row between"><span class="faint tiny">Booking code</span>${on ? `<span class="tag good">${icon('shield')}Guaranteed</span>` : '<span class="tag warn">Guarantee paused</span>'}</div>
      <div class="code" id="bkref">${esc(b.ref || bookingRef(bid))}</div>
      <p class="faint tiny">Show it at reception if they ask.</p>
      <div class="head mt12"><img src="${esc(todayPhoto(v.id))}" alt=""><div><b>${esc(v.name)}</b><span class="small muted">${esc(v.place)}</span></div></div>
      <dl class="kv mt12">
        <div><dt>Arrival</dt><dd>${esc(dateStr(b.date))}, from 14:00</dd></div>
        <div><dt>Nights</dt><dd>${b.nights}</dd></div>
        ${g ? `<div><dt>Guests</dt><dd>${esc(g)}</dd></div>` : ''}
        <div><dt>Paid</dt><dd>${uzs(b.price)}<span class="faint tiny"> held by RealJoy until you check in</span></dd></div>
      </dl></div>
    <div class="block"><h2>Your guarantee</h2><div class="panel">${termsHtml(guaranteeTerms(v, on, b.price))}</div></div>
    <div class="block"><h2>What happens next</h2><ol class="panel nextsteps">
      <li><span class="n">1</span><div><b>Check in when you arrive</b><span>Scan the QR code at reception, or take a photo there. Check-in opens ${esc(dateStr(b.date))}.</span></div></li>
      <li><span class="n">2</span><div><b>Something not right?</b><span>If they can't take you, or the place doesn't match its listing, tell us from My trips.</span></div></li>
      <li><span class="n">3</span><div><b>Leave a verified review</b><span>After check-in your review gets the Verified visit badge. Only guests who checked in can post one.</span></div></li>
    </ol></div>
    <a class="btn block mt16" id="gotrips" href="#trips">${icon('bag')}Go to My trips</a>
    <a class="btn quiet block mt8" href="#place-${v.id}">Back to ${esc(v.name)}</a></div>`;
}

/* ---------- the place couldn't take my booking ---------- */
const canClaimNotHonored = b => b && b.status === 'booked' && stayPhase(b) === 'during' && !nhReport(b.id);
function bkNotHonoredForm(bid) {
  const b = Store.get('bookings', bid);
  if (!canClaimNotHonored(b) && !T.busy['nh-' + bid]) return tTrips();
  const v = venue(b.venueId), on = !!b.guaranteed, bonus = on ? Math.round(b.price * NOT_HONORED_BONUS) : 0;
  const d = T.draft.nh || (T.draft.nh = {});
  const dd = d[bid] || (d[bid] = { reason: null, note: '' });
  const demo = ['moviykol', 'sohil'].includes(v.id) ? `img/guest-${v.id}.jpg` : null;
  return `<div class="pad"><div class="row" style="padding-top:14px"><a href="#trips" class="link">${icon('back')} My trips</a></div>
    <h1 class="ptitle">They couldn't take your booking?</h1>
    <p class="muted mt4">${esc(v.name)}, ${esc(dateStr(b.date))}. Code ${esc(b.ref || bookingRef(bid))}. Your room should have been held, so you get your money back.</p>
    <div class="panel mt16"><b>What happened?</b>
      <div class="chips mt8">${NH_REASONS.map(r => `<button class="chip ${dd.reason === r ? 'on' : ''}" aria-pressed="${dd.reason === r}" onclick="T.draft.nh['${bid}'].reason='${r}';App.render()">${esc(r)}</button>`).join('')}</div>
      <label class="field mt12"><span>Anything else? <span class="faint">(optional)</span></span><textarea class="input" id="nhnote" placeholder="e.g. Reception said the rooms were given to a group" oninput="T.draft.nh['${bid}'].note=this.value">${esc(dd.note)}</textarea></label></div>
    <div class="panel mt12"><b>Show that you came</b><p class="small muted mt4">Take a photo at the entrance. We read where and when it was taken, so we know you were there on your arrival day.</p>
      ${dd.photo ? `<div class="upload mt12" style="cursor:default"><img src="${dd.photo.dataUrl}" alt="Your photo"><div class="small mt8">${esc(dd.photo.locText)}</div><div class="faint tiny mt4">${esc(dd.photo.source)}</div></div>` : ''}
      <button class="btn ${dd.photo ? 'quiet' : ''} block mt12" id="nhphoto" onclick="bkNhCamera('${bid}')">${icon('camera')}${dd.photo ? 'Take another photo' : 'Take a photo here'}</button>
      <div class="row wrap mt8"><span class="faint tiny">Demo photos:</span>${demo ? `<button class="link tiny" id="nhdemo" onclick="bkNhPhoto('${bid}','${demo}')">taken at the place</button>` : ''}<button class="link tiny" id="nhdemo-far" onclick="bkNhPhoto('${bid}','img/guest-wrong-place.jpg')">taken in Tashkent</button></div></div>
    <div class="note good mt12"><strong>You get ${uzs(b.price + bonus)} back</strong>${on ? `Your full ${uzs(b.price)}, plus ${uzs(bonus)} from the owner's deposit because this booking was guaranteed.` : `Your full ${uzs(b.price)}. This place's guarantee was paused when you booked, so there's no extra.`} The owner can dispute it, and a person at RealJoy approves every refund.</div>
    ${dd.err ? `<div class="note bad mt12" id="nherr">${esc(dd.err)}</div>` : ''}
    <button class="btn block mt12" id="sendnh" ${T.busy['nh-' + bid] ? 'disabled' : ''} onclick="bkSendNotHonored('${bid}')">${T.busy['nh-' + bid] ? '<span class="spin"></span>Sending…' : 'Get my money back'}</button></div>`;
}
async function bkNhCamera(bid) {
  const v = venue(Store.get('bookings', bid).venueId);
  const r = await Cam.open({ kind: 'photo', title: 'Show that you came', hint: `Take a photo at the entrance of ${v.name}.` });
  if (r) bkNhPhoto(bid, r.blob, r.meta);
}
async function bkNhPhoto(bid, src, liveMeta) {
  if (!src) return;
  const b = Store.get('bookings', bid), v = venue(b.venueId), dd = T.draft.nh[bid];
  const blob = typeof src === 'string' ? await urlToBlob(src) : src;
  const meta = liveMeta && liveMeta.source === 'live' ? liveMeta : { ...(readExif(await blob.arrayBuffer()) || {}), source: 'file' };
  const from = arrivalTs(nightsOf(b)[0]) - 14 * 36e5; // midnight of the arrival day
  const loc = locationCheck(meta, v), tm = timeCheck(meta.date, from, now() + 36e5, 'your arrival day');
  const small = await shrink(blob, 900, .8);
  dd.photo = { ...small, meta, loc, tm, locText: `${loc.text}. ${tm.text}.`, source: evidenceNote(meta), flags: fileRedFlags(meta) };
  dd.err = null; App.render();
}
async function bkSendNotHonored(bid) {
  if (T.busy['nh-' + bid]) return;
  const b = Store.get('bookings', bid), dd = (T.draft.nh || {})[bid];
  if (!canClaimNotHonored(b) || !dd) return App.go('trips');
  const v = venue(b.venueId);
  if (!dd.reason) { dd.err = 'Choose what happened.'; return App.render(); }
  if (!dd.photo) { dd.err = 'Add a photo you took at the place. It shows you were there.'; return App.render(); }
  if (!dd.photo.loc.ok || !dd.photo.tm.ok) { dd.err = `This photo can't show you were at ${v.name} on your arrival day: ${dd.photo.locText} Take one at the entrance.`; return App.render(); }
  T.busy['nh-' + bid] = true; App.render();
  const bonus = b.guaranteed ? Math.round(b.price * NOT_HONORED_BONUS) : 0, flags = dd.photo.flags || [];
  try {
    await Store.set('reports', uid('rp'), { kind: 'not_honored', venueId: v.id, bookingId: bid, author: b.author, claim: ['Booking not honoured', dd.reason], note: (dd.note || '').trim(),
      photo: dd.photo.dataUrl, photoCheck: dd.photo.locText + ' ' + dd.photo.source + '.', photoFlags: flags, createdAt: now(),
      status: flags.length ? 'needs_review' : 'confirmed', amount: b.price + bonus, fromDeposit: bonus,
      decision: { match: null, confidence: null, findings: [], summary: `Guest was at the place on the arrival day (photo location and time checked) and was not checked in. ${dd.reason}.` } });
    await Store.patch('bookings', bid, { status: 'not_honored', payment: 'refund_pending', notHonoredAt: now() });
    delete T.draft.nh[bid]; toast('Sent. Your refund is on its way.'); App.go('trips');
  } catch (e) { dd.err = "That didn't send. Check your connection and try again."; }
  finally { T.busy['nh-' + bid] = false; App.render(); }
}
function bkNhLine(r) {
  const t = r.status === 'paid' ? ['good', `${uzs(r.amount)} refunded to you`] : r.status === 'rejected' ? ['bad', 'Refund not approved']
    : r.status === 'disputed' ? ['warn', 'The owner disputes this. A person at RealJoy will decide.'] : ['info', `Full refund of ${uzs(r.amount)} waiting for approval`];
  return `<div class="note ${t[0]} mt8" data-nh="${esc(r.id)}"><strong>${esc(t[1])}</strong>${r.fromDeposit ? `Includes ${uzs(r.fromDeposit)} from the owner's deposit. ` : ''}${esc(r.claim && r.claim[1] ? r.claim[1] + '.' : '')}</div>`;
}

/* Guaranteed places with free rooms for the nights that are left, same area first. */
function bkRebook(b) {
  const [s, e] = nightsOf(b), start = Math.max(dayIdx(now()), s), nights = Math.max(1, e - start), from = venue(b.venueId);
  const list = CATALOG.filter(v => v.id !== b.venueId && guarantee(v.id).on && bookingProblems(v.id, start, nights).full == null)
    .sort((a, c) => (c.area === from.area) - (a.area === from.area) || (trust(c.id).score ?? 0) - (trust(a.id).score ?? 0)).slice(0, 2);
  if (!list.length) return '';
  return `<div class="rebook mt12"><b class="small">Guaranteed places with rooms ${start === dayIdx(now()) ? 'tonight' : 'for your dates'}</b>
    ${list.map(v => `<div class="row mt8" data-rebook="${v.id}"><img src="${esc(todayPhoto(v.id))}" alt=""><div style="flex:1;min-width:0"><b class="small">${esc(v.name)}</b><div class="faint tiny">${esc(v.area)}${v.area === from.area ? ', same area' : ''}, ${uzs(v.price)} a night</div></div>
      <button class="btn small" onclick="T.draft.book={venueId:'${v.id}',day:${start},nights:${nights},adults:${b.adults ?? 2},kids:${b.kids ?? 0}};App.go('book-${v.id}')">Book</button></div>`).join('')}</div>`;
}

/* ---------- verified visits on reviews ---------- */
function vBadge(r) {
  const v = r.visit;
  const detail = v ? `Stayed ${new Date(v.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Tashkent' })}${v.nights > 1 ? `, ${v.nights} nights` : ''}, ${v.method}` : 'Checked in at the place';
  return `<div class="vrow"><span class="vbadge">${icon('shield')}Verified visit</span><span class="faint tiny">${esc(detail)}. ${esc(ago(r.createdAt))}</span></div>`;
}
function bkReviewSummary(id, shown) {
  const mine = Store.list('bookings').find(b => b.author === T.name() && b.venueId === id && b.status === 'checked_in' && daysAfterCheckout(b) <= 30 && !Store.list('reviews').some(r => r.bookingId === b.id));
  const avg = shown.length ? shown.reduce((a, r) => a + r.rating, 0) / shown.length : null;
  return `${avg != null ? `<div class="rsum"><b>${avg.toFixed(1)}</b>${stars(Math.round(avg))}<span class="small muted">from ${shown.length} verified visit${shown.length > 1 ? 's' : ''}</span></div>` : ''}
    <p class="faint tiny ${avg != null ? 'mt4' : ''}">Only guests who booked and checked in here can post these, so every review below is from a real stay.</p>
    ${mine ? `<a class="note info mt12" style="display:block" id="myreview" href="#review-${mine.id}"><strong>You stayed here. Write your verified review</strong>It will carry the Verified visit badge.</a>` : ''}`;
}
