/* RealJoy admin: moderation and operations */
'use strict';
const A = { tab: 'overview', busy: {}, confirmReset: false };

function aShell() {
  const openRep = Store.list('reports').filter(r => ['confirmed', 'needs_review', 'disputed'].includes(r.status)).length;
  const flagged = Store.list('reviews').filter(r => r.status !== 'hidden' && fakeOf(r).score >= 70).length;
  const tabs = [['overview', 'grid', 'Overview'], ['reviews', 'chat', 'Reviews', flagged], ['reports', 'flag', 'Refund requests', openRep], ['places', 'home', 'Places'], ['data', 'shield', 'Demo data']];
  const body = { overview: aOverview, reviews: aReviews, reports: aReports, places: aPlaces, data: aData }[A.tab]();
  return `<div class="desk admin"><nav class="nav" aria-label="Admin sections">${wordmark()}
    <div class="who"><b>RealJoy team</b><span>Trust and safety</span></div>
    ${tabs.map(([k, ic, l, n]) => `<button class="${A.tab === k ? 'on' : ''}" id="atab-${k}" onclick="A.tab='${k}';App.render()">${icon(ic)}${l}${n ? `<span class="count">${n}</span>` : ''}</button>`).join('')}
    <div class="foot"><a onclick="App.go('start')">Switch role</a></div></nav><main class="main">${body}</main></div>`;
}
function aOverview() {
  const revs = Store.list('reviews'), reps = Store.list('reports');
  const week = revs.filter(r => now() - r.createdAt < 7 * DAY);
  const flagged = revs.filter(r => fakeOf(r).score >= 70).length;
  const paid = reps.filter(r => r.status === 'paid').reduce((a, r) => a + (r.amount || 0), 0);
  const open = reps.filter(r => ['confirmed', 'needs_review', 'disputed'].includes(r.status)).length;
  const g = CATALOG.filter(v => guarantee(v.id).on).length;
  const byArea = {}; reps.filter(r => ['confirmed', 'paid'].includes(r.status)).forEach(r => { const a = venue(r.venueId).area; byArea[a] = (byArea[a] || 0) + 1; });
  const byClaim = {}; reps.filter(r => ['confirmed', 'paid'].includes(r.status)).forEach(r => (r.claim || []).forEach(c => byClaim[c] = (byClaim[c] || 0) + 1));
  const max = Math.max(1, ...Object.values(byArea));
  return `<h1>Overview</h1><p class="sub">Live numbers from the shared database. Pilot area: Bostanliq district.</p>
    <div class="grid g4 mt16">
      <div class="card kpi"><div class="n">${CATALOG.length}</div><div class="l">Places listed, ${g} guaranteed</div></div>
      <div class="card kpi"><div class="n">${week.length}</div><div class="l">Reviews this week, ${week.filter(r => r.verified).length} verified</div></div>
      <div class="card kpi"><div class="n">${revs.length ? Math.round(flagged / revs.length * 100) : 0}%</div><div class="l">Reviews flagged as likely fake</div><div class="a">For scale: Tripadvisor reported about 8% fake in 2024</div></div>
      <div class="card kpi"><div class="n">${uzs(paid)}</div><div class="l">Refunded from deposits, ${open} request${open === 1 ? '' : 's'} open</div></div>
    </div>
    <div class="grid g2 mt16">
      <div class="card"><h3>Confirmed problems by area <small>report for the regional tourism office</small></h3>${Object.keys(byArea).length ? Object.entries(byArea).sort((a, b) => b[1] - a[1]).map(([a, n]) => `<div class="factor" style="grid-template-columns:110px 1fr auto;align-items:center"><span>${esc(a)}</span><div class="bar" style="grid-column:auto;margin:0;height:10px"><i style="width:${n / max * 100}%;background:var(--lake)"></i></div><b>${n}</b></div>`).join('') : '<p class="muted">None yet.</p>'}</div>
      <div class="card"><h3>What guests complain about</h3>${Object.entries(byClaim).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<div class="finding"><span class="dot warn"></span><div><b>${esc(c)}</b><span>${n} confirmed</span></div></div>`).join('') || '<p class="muted">Nothing confirmed yet.</p>'}</div>
    </div>`;
}
function aReviews() {
  const revs = Store.list('reviews').sort((a, b) => fakeOf(b).score - fakeOf(a).score || b.createdAt - a.createdAt);
  return `<h1>Reviews</h1><p class="sub">Sorted by how likely they are to be fake. Rules give a first score; "Check with AI" asks Claude to read the review.</p>
    <div class="card mt16" style="overflow-x:auto"><table class="t"><thead><tr><th>Review</th><th>Place</th><th>Stay</th><th>Fake score</th><th></th></tr></thead><tbody>
    ${revs.map(r => { const f = fakeOf(r), t = f.score >= 70 ? 'bad' : f.score >= 40 ? 'warn' : 'good'; return `<tr data-rv="${esc(r.id)}" style="${r.status === 'hidden' ? 'opacity:.55' : ''}"><td style="max-width:340px"><b>${esc(r.author)}</b> ${stars(r.rating)}<div>${esc(r.text)}</div><div class="faint tiny">${esc(ago(r.createdAt))}</div></td>
      <td>${esc(venue(r.venueId).name)}</td><td>${r.verified ? `<span class="tag good">${icon('check')}Checked in</span>` : '<span class="tag bad">None</span>'}</td>
      <td><span class="tag ${t}">${f.score}%</span><div class="tiny muted mt4">${esc(f.reasons.join(', '))}</div><div class="tiny faint">by ${esc(f.by === 'rules' ? 'rules' : 'Claude')}</div></td>
      <td class="acts">${A.busy['rv-' + r.id] ? '<span class="spin"></span>' : `<button class="btn quiet small" onclick="aAIReview('${r.id}')">Check with AI</button>`} ${r.status === 'hidden' ? `<button class="btn quiet small" onclick="aSetReview('${r.id}','live')">Restore</button>` : `<button class="btn warn small" onclick="aSetReview('${r.id}','hidden')">Hide</button>`}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}
async function aSetReview(id, status) { await Store.patch('reviews', id, { status }); toast(status === 'hidden' ? 'Review hidden from guests' : 'Review restored'); }
async function aAIReview(id) {
  const r = Store.get('reviews', id); A.busy['rv-' + id] = true; App.render();
  const n = Store.list('reviews').filter(x => x.author === r.author).length;
  try { const f = await AI.review(r, [r.verified ? 'verified stay (QR or GPS check-in)' : 'no verified stay', `author has ${n} review${n > 1 ? 's' : ''} on RealJoy`, `posted ${ago(r.createdAt)}`]); await Store.patch('reviews', id, { fake: f }); }
  catch (e) { toast(e.code === 'unavailable' ? "AI isn't available in this view" : 'AI check failed'); }
  A.busy['rv-' + id] = false; App.render();
}
function aReports() {
  const order = { disputed: 0, needs_review: 1, confirmed: 2, paid: 3, rejected: 4 };
  const reps = Store.list('reports').sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || b.createdAt - a.createdAt);
  const label = { paid: ['good', 'Refunded'], confirmed: ['bad', 'AI confirmed'], needs_review: ['info', 'Needs a person'], rejected: ['', 'Not confirmed'], disputed: ['warn', 'Owner disputes'] };
  return `<h1>Refund requests</h1><p class="sub">The AI decides first. A person approves every refund and settles disputes.</p>
    <div class="card mt16" style="overflow-x:auto"><table class="t"><thead><tr><th>Guest and place</th><th>Problem</th><th>Evidence</th><th>Decision</th><th></th></tr></thead><tbody>
    ${reps.map(r => { const b = r.bookingId ? Store.get('bookings', r.bookingId) : null; const amt = r.amount || (b && b.guaranteed ? Math.round(b.price * .2) : 0); const [t, l] = label[r.status] || ['', r.status];
      return `<tr data-rp="${esc(r.id)}"><td><b>${esc(r.author)}</b><div class="small">${esc(venue(r.venueId).name)}</div><div class="faint tiny">${esc(ago(r.createdAt))}</div></td>
      <td>${r.kind === 'not_honored' ? '<span class="tag bad">Booking not honoured</span>' : ''}${esc((r.kind === 'not_honored' ? (r.claim || []).slice(1) : (r.claim || [])).join(', '))}<div class="small muted">${esc(r.note || '')}</div>${r.fromDeposit ? `<div class="tiny muted mt4">Full payment back, ${uzs(r.fromDeposit)} of it from the deposit</div>` : ''}${r.ownerNote ? `<div class="small mt4"><b>Owner:</b> ${esc(r.ownerNote)}</div>` : ''}</td>
      <td>${r.photo ? `<img src="${r.photo}" alt="Guest photo" style="width:96px;border-radius:6px">` : ''}<div class="tiny muted mt4">${esc(r.photoCheck || '')}</div>${(r.photoFlags || []).map(f => `<div class="tag warn mt4" style="white-space:normal">${esc(f)}</div>`).join('')}</td>
      <td><span class="tag ${t}">${l}</span>${r.decision && r.decision.match != null ? `<div class="tiny mt4">${r.decision.match}% match${r.decision.confidence != null ? ', ' + r.decision.confidence + '% sure' : ''}</div>` : ''}<div class="small muted">${esc(r.decision ? r.decision.summary : '')}</div></td>
      <td class="acts">${['confirmed', 'needs_review', 'disputed'].includes(r.status) ? `${amt ? `<button class="btn small" onclick="aPay('${r.id}',${amt})">Refund ${uzs(amt)}</button>` : `<button class="btn small" onclick="aUphold('${r.id}')">Uphold</button>`} <button class="btn quiet small" onclick="aReject('${r.id}')">Reject</button>` : r.status === 'paid' ? `<span class="small muted">${uzs(r.amount)}</span>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">No requests.</td></tr>'}
    </tbody></table></div>`;
}
async function aPay(id, amt) {
  const r = Store.get('reports', id), dep = r.fromDeposit != null ? r.fromDeposit : amt; // a booking that wasn't honoured: the held payment comes back, only the extra comes from the deposit
  await Store.patch('reports', id, { status: 'paid', amount: amt, paidAt: now() });
  if (dep) await Store.patch('venues', r.venueId, { deposit: (vstate(r.venueId).deposit || 0) - dep });
  if (r.kind === 'not_honored' && r.bookingId) await Store.patch('bookings', r.bookingId, { payment: 'refunded' });
  toast(r.kind === 'not_honored' ? `Refunded ${uzs(amt)}${dep ? `, ${uzs(dep)} of it from the owner's deposit` : ''}` : `Refunded ${uzs(amt)} from the owner's deposit`);
}
async function aUphold(id) { await Store.patch('reports', id, { status: 'confirmed' }); toast('Report upheld, no refund (booking had no guarantee)'); }
async function aReject(id) { await Store.patch('reports', id, { status: 'rejected' }); toast('Report rejected'); }
function aPlaces() {
  return `<div class="row between wrap"><div><h1>Places</h1><p class="sub">Trust scores, guarantees and the AI photo check for every listing.</p></div>
    <button class="btn" id="checkall" onclick="aCheckAll()" ${A.busy.all ? 'disabled' : ''}>${A.busy.all ? '<span class="spin"></span>Checking ' + esc(A.busy.all) : icon('camera') + 'Run AI photo check on all places'}</button></div>
    <div class="card mt16" style="overflow-x:auto"><table class="t"><thead><tr><th>Place</th><th>Trust</th><th>Guarantee</th><th>Deposit</th><th>Proof video</th><th>AI photo check</th><th></th></tr></thead><tbody>
    ${CATALOG.map(v => { const tr = trust(v.id), g = guarantee(v.id), s = vstate(v.id), c = Store.get('checks', v.id); return `<tr data-place="${v.id}"><td><b>${esc(v.name)}</b><div class="faint tiny">${esc(v.place)}</div></td>
      <td><b style="font-size:17px">${tr.score ?? '–'}</b></td><td>${g.on ? '<span class="tag good">On</span>' : `<span class="tag warn">Paused</span><div class="tiny muted mt4">${esc(g.reasons.join('; '))}</div>`}</td>
      <td>${uzs(s.deposit)}</td><td>${esc(ago(s.lastVideoAt))}</td>
      <td>${c ? `<span class="tag ${c.verdict === 'matches' ? 'good' : c.verdict === 'minor_gaps' ? 'warn' : 'bad'}">${c.match}%</span><div class="tiny muted mt4">${esc(c.summary)}</div><div class="tiny faint">${esc(ago(c.runAt))}</div>` : '<span class="faint">Not run</span>'}</td>
      <td class="acts">${A.busy['pl-' + v.id] ? '<span class="spin"></span>' : `<button class="btn quiet small" onclick="aCheck('${v.id}')">Run check</button>`}</td></tr>`; }).join('')}
    </tbody></table></div>
    ${A.busy.err ? `<div class="note warn mt12">${esc(A.busy.err)}</div>` : ''}
    <p class="faint small mt12">The check sends the listing photo, the latest verified photo, the listing's promises and today's weather to Claude, and stores whatever it answers. Nothing is pre-written.</p>`;
}
async function aCheck(id) {
  A.busy['pl-' + id] = true; A.busy.err = null; App.render();
  try { await Store.set('checks', id, await AI.reality(venue(id), todayPhoto(id))); }
  catch (e) { A.busy.err = e.code === 'unavailable' ? "AI isn't available in this view. Open the app from Claude while signed in." : 'Check failed: ' + (e.message || e.code); }
  A.busy['pl-' + id] = false; App.render();
}
async function aCheckAll() { for (const v of CATALOG) { A.busy.all = v.name; App.render(); await aCheck(v.id); if (A.busy.err) break; } A.busy.all = null; App.render(); }
function aData() {
  const counts = COLS.map(c => `${Object.keys(Store.data[c] || {}).length} ${c}`).join(', ');
  return `<h1>Demo data</h1><p class="sub">What is real here and what is sample history.</p>
    <div class="card mt16"><h3>Where data lives</h3><p>${Store.mode === 'db' ? `${icon('check')} Shared live database. Changes on one phone appear everywhere within seconds.` : `${icon('alert')} Offline preview: data lives only on this screen and resets on reload.`}</p><p class="small muted mt8">Now holding ${esc(counts)}.</p></div>
    <div class="card mt16"><h3>What is real and what is sample</h3>
      <div class="finding"><span class="dot good"></span><div><b>Real</b><span>AI photo checks, video checks, refund decisions and fake-review checks (Claude reads the actual images and text). GPS and time read from photo and video files. QR codes. Trust score formula. Everything guests and owners do in the app.</span></div></div>
      <div class="finding"><span class="dot warn"></span><div><b>Sample</b><span>Past reviews, past refunds, visit counts and proof-video dates before today. The places are fictional, photos are AI-generated, weather is fixed.</span></div></div></div>
    ${Store.mode === 'db' ? `<div class="card mt16"><h3>Reset for a rehearsal</h3><p class="small muted">Deletes every booking, review, report and check, then loads the sample history again.</p>
      ${Store.isEmpty() ? `<button class="btn mt12" onclick="aLoadSeed()">Load sample history</button>` : A.confirmReset ? `<div class="row mt12"><button class="btn warn" id="resetyes" onclick="aReset()">Yes, wipe and reload</button><button class="btn quiet" onclick="A.confirmReset=false;App.render()">Cancel</button></div>` : `<button class="btn quiet mt12" onclick="A.confirmReset=true;App.render()">Reset demo data</button>`}</div>` : ''}`;
}
async function aLoadSeed() { await Store.loadSeed(); toast('Sample history loaded'); }
async function aReset() {
  A.confirmReset = false; toast('Resetting…');
  for (const c of COLS) for (const id of Object.keys(Store.data[c] || {})) await Store.del(c, id);
  await Store.loadSeed(); toast('Demo data reset');
}
