/* Venue owner dashboard */
'use strict';
const O = { tab: 'overview', video: null, photo: null, reply: {}, dispute: {} };

function oPicker() {
  return `<div class="start"><div class="start-photo"></div><div class="start-main">
    <a href="#start" class="link small">${icon('back')} All roles</a>
    <h1>Which place do you run?</h1><p class="lede">In the real app you sign in with your business account. For the demo, pick one.</p>
    <div class="roles">${CATALOG.map(v => `<a class="role" href="#owner-${v.id}" id="own-${v.id}"><img src="${v.ad}" alt="" style="width:56px;height:44px;border-radius:8px;object-fit:cover"><div><b>${esc(v.name)}</b><span>${esc(v.place)}</span></div></a>`).join('')}</div>
  </div></div>`;
}
function oShell(id) {
  const v = venue(id); if (!v) return oPicker();
  const openReports = reportsFor(id).filter(r => ['confirmed', 'needs_review', 'disputed'].includes(r.status)).length;
  const tabs = [['overview', 'home', 'Overview'], ['proof', 'video', 'Proof and check-in'], ['reviews', 'chat', 'Reviews'], ['reports', 'flag', 'Guest reports', openReports], ['deposit', 'wallet', 'Deposit']];
  const body = { overview: oOverview, proof: oProof, reviews: oReviews, reports: oReports, deposit: oDeposit }[O.tab](v);
  return `<div class="desk owner"><nav class="nav" aria-label="Owner sections">${wordmark()}
    <div class="who"><b>${esc(v.name)}</b><span>Owner account</span></div>
    ${tabs.map(([k, ic, l, n]) => `<button class="${O.tab === k ? 'on' : ''}" id="otab-${k}" onclick="O.tab='${k}';App.render()">${icon(ic)}${l}${n ? `<span class="count">${n}</span>` : ''}</button>`).join('')}
    <div class="foot"><a onclick="App.go('owner')">Switch place</a><br><a onclick="App.go('start')">Switch role</a></div></nav>
    <main class="main">${body}</main></div>`;
}
function oOverview(v) {
  const tr = trust(v.id), g = guarantee(v.id), s = vstate(v.id);
  const books = Store.list('bookings').filter(b => b.venueId === v.id);
  const upcoming = books.filter(b => b.status === 'booked').length;
  const weak = tr.parts.filter(p => p.v != null).sort((a, b) => a.v - b.v).slice(0, 2);
  const tips = { photo: 'Take a photo of the place today and get it approved, and update listing photos that show another season.', fresh: 'Record this week\'s proof video with today\'s challenge code.', ratings: 'Reply to reviews and fix what guests mention most.', gaps: 'Change your listing so it promises only what guests will actually find.', activity: 'Ask every guest to scan your QR code at reception.' };
  return `<h1>${esc(v.name)}</h1><p class="sub">${esc(v.place)}</p>
    <div class="note ${g.on ? 'good' : 'warn'} mt16"><strong>${g.on ? 'Your money-back guarantee is on' : 'Your money-back guarantee is paused'}</strong>${g.on ? 'Guaranteed places appear first when families filter for it.' : 'Fix this to get it back: ' + esc(g.reasons.join('; ')) + '.'}</div>
    <div class="grid g4 mt16">
      <div class="card kpi"><div class="n" style="color:var(--${tone(tr.score) === 'good' ? 'pine' : tone(tr.score) === 'warn' ? 'apricot' : 'cherry'})">${tr.score ?? '–'}</div><div class="l">Trust score</div></div>
      <div class="card kpi"><div class="n">${upcoming}</div><div class="l">Upcoming bookings</div></div>
      <div class="card kpi"><div class="n">${tr.avg ? tr.avg.toFixed(1) : '–'}</div><div class="l">Verified rating, ${tr.ver} reviews</div></div>
      <div class="card kpi"><div class="n">${uzs(s.deposit)}</div><div class="l">Deposit held</div></div>
    </div>
    <div class="grid g-wide mt16">
      <div class="card"><h3>How your score is worked out</h3>${tr.parts.map(p => `<div class="factor"><span>${esc(p.label)} <span class="faint tiny">${p.w}%</span></span><b>${p.v ?? '–'}</b><div class="bar"><i style="width:${p.v ?? 0}%;background:var(--${tone(p.v) === 'good' ? 'pine' : tone(p.v) === 'warn' ? 'apricot' : 'cherry'})"></i></div><div class="why">${esc(p.why)}</div></div>`).join('')}</div>
      <div class="card"><h3>What would raise it most</h3>${weak.map(p => `<div class="finding"><span class="dot ${tone(p.v) === 'good' ? 'good' : tone(p.v) === 'warn' ? 'warn' : 'bad'}"></span><div><b>${esc(p.label)}: ${p.v}</b><span>${esc(tips[p.key])}</span></div></div>`).join('')}
        <button class="btn mt12" onclick="O.tab='proof';App.render()">${icon('video')}Go to proof and check-in</button></div>
    </div>`;
}
function oProof(v) {
  const s = vstate(v.id), ch = s.challenge || {}, V = O.video;
  const qr = qrDataUrl(qrText(v.id), 6);
  return `<h1>Proof and check-in</h1><p class="sub">Families trust what you can prove. Everything here is checked from the camera, GPS and file itself, not from what you type.</p>
  ${oPhotoCard(v, s)}
  <div class="grid g2 mt16">
    <div class="card"><h3>Weekly proof video <small>last passed ${esc(ago(s.lastVideoAt))}</small></h3>
      <p class="small muted">Write today's code on paper, then film a short walk through the place: entrance, a room, and anything your listing promises, like the pool. Show the code on camera.</p>
      <div class="row between mt12"><span class="code" id="chcode">${esc(ch.code || '—')}</span><button class="btn quiet small" onclick="oNewCode('${v.id}')">New code</button></div>
      <p class="faint tiny mt4">Issued ${esc(ago(ch.issuedAt))}. A new code each time means an old or generated video can't pass.</p>
      <div class="rules mt12"><div>${icon('video')}<span><b>Recorded in the app.</b> Video files can't be uploaded.</span></div><div>${icon('pin')}<span><b>GPS on the whole time,</b> within 1 km of your place.</span></div></div>
      ${V && V.busy ? '' : `<button class="btn mt12" id="recstart" onclick="vOpenRecorder('${v.id}')">${icon('video')}Record proof video</button>`}
      ${V ? oVideoResult(V) : ''}
    </div>
    <div class="card"><h3>Today's check-in QR <small>changes daily</small></h3>
      <div class="qrbox">${qr ? `<img src="${qr}" alt="Check-in QR code for today" id="qrimg">` : '<p class="muted">QR library missing</p>'}
        <div class="small muted">Print it or show it at reception. Guests scan it to prove they stayed, which is what lets them leave a verified review.<div class="mt8 faint tiny">Valid ${esc(dayKey())} only.</div></div></div>
    </div>
  </div>
  <div class="card mt16"><h3>Show how the place looks today <small>${s.todayPhotoAt ? 'updated ' + esc(ago(s.todayPhotoAt)) : 'using the last verified photo'}</small></h3>
    <div class="grid g2"><div><p class="small muted">Upload a recent photo taken on site. Its location and time are read from the file, then the AI compares it with your listing photo.</p>
      <button class="btn quiet mt12" id="todayphoto" onclick="oShootPhoto('${v.id}')">${icon('camera')}Take today's photo</button>
      ${P ? `<ul class="checklist mt12">${P.steps.map(oStep).join('')}</ul>` : ''}</div>
      <img src="${esc(todayPhoto(v.id))}" alt="Current photo shown to guests" style="border-radius:10px;width:100%;height:220px;object-fit:cover"></div>
  </div>`;
}
function oPhotoCard(v, s) {
  const P = O.photo, fresh = s.todayPhotoAt && dayKey(s.todayPhotoAt) === dayKey();
  const verdict = P && P.done ? `<div class="verdict ${P.ok ? 'good' : 'bad'}" id="photoverdict">${icon(P.ok ? 'check' : 'x')}<div><strong>${P.ok ? 'Photo approved' : 'Photo denied'}</strong>${P.ok ? 'It is now the photo families see as "today" on your page.' : esc(P.why) + (P.reasons.length > 1 ? ` (${P.reasons.length - 1} more problem${P.reasons.length > 2 ? 's' : ''} below.)` : '') + ' It was not added to your page.'}</div></div>` : '';
  const log = (s.photoLog || []);
  return `<div class="card mt16" id="photocard"><h3>Today's photo of your place <small>${fresh ? 'approved ' + esc(ago(s.todayPhotoAt)) : 'not updated today'}</small></h3>
    <div class="grid g-wide">
      <div>
        <p class="small muted">Families see this photo next to your ads. Only a real photo taken today at your place is approved.</p>
        <div class="rules mt12">
          <div>${icon('camera')}<span><b>Straight from your camera.</b> Not a screenshot, download or edited copy.</span></div>
          <div>${icon('clock')}<span><b>Taken today,</b> ${esc(fmtDay(now()))}.</span></div>
          <div>${icon('pin')}<span><b>At your place,</b> with location on.</span></div>
          <div>${icon('shield')}<span><b>Not AI-generated.</b> AI images are always denied.</span></div>
        </div>
        ${P && P.busy ? '' : `<div class="row wrap mt12">
          <label class="btn" style="cursor:pointer" id="takephoto">${icon('camera')}Take photo now<input type="file" accept="image/jpeg,image/*" capture="environment" class="hidden" id="photocam" onchange="vCheckPhoto('${v.id}',this.files[0]);this.value=''"></label>
          <label class="btn quiet" style="cursor:pointer">${icon('upload')}Choose from gallery<input type="file" accept="image/jpeg,image/*" class="hidden" id="photofile" onchange="vCheckPhoto('${v.id}',this.files[0]);this.value=''"></label></div>`}
        ${verdict ? '<div class="mt12">' + verdict + '</div>' : ''}
        ${P ? `<div class="photocheck mt12">${P.preview ? `<img src="${P.preview}" alt="Photo being checked">` : ''}<ul class="checklist">${P.steps.map(oStep).join('')}</ul></div>` : ''}
        <details class="limits mt12"><summary>What these checks can and can't prove</summary>
          <p>We read the camera data, capture time and GPS saved in the file, look for AI labels (Content Credentials and IPTC tags that ChatGPT, Gemini, Firefly and others add), and ask an AI model to look for signs of a generated or edited image.</p>
          <p>No tool can spot every AI image or every edited file. Someone with technical skill can remove AI labels or write fake camera data. That's why photos must also be taken today at your place, proof videos are recorded live with GPS and a fresh code, and guests can report a place that doesn't match.</p></details>
      </div>
      <div><img src="${esc(todayPhoto(v.id))}" alt="Current photo shown to guests" class="today-ph">
        <div class="row between mt8"><span class="small muted">Shown to families now</span>${fresh ? `<span class="tag good">${icon('check')}Verified today</span>` : '<span class="tag">Older photo</span>'}</div>
        ${log.length ? `<div class="small muted mt12">Recent uploads</div><div class="plog" id="photolog">${log.map(l => `<div class="${l.ok ? 'ok' : 'no'}" title="${esc(l.reason)}">${l.thumb ? `<img src="${l.thumb}" alt="">` : ''}<span class="tag ${l.ok ? 'good' : 'bad'}">${l.ok ? 'Approved' : 'Denied'}</span><span class="tiny faint">${esc(ago(l.at))}</span></div>`).join('')}</div>` : ''}
      </div>
    </div></div>`;
}
const oStep = s => `<li class="${s.state}"><span class="st">${s.state === 'done' ? `<span style="color:var(--pine)">${icon('check')}</span>` : s.state === 'fail' ? `<span style="color:var(--cherry)">${icon('x')}</span>` : s.state === 'warn' ? `<span style="color:var(--apricot)">${icon('alert')}</span>` : s.state === 'run' ? '<span class="spin"></span>' : '<span class="faint">·</span>'}</span><div><b>${esc(s.label)}</b>${s.text ? `<div class="small muted">${esc(s.text)}</div>` : ''}</div></li>`;
function oVideoResult(V) {
  return `<ul class="checklist mt16">${V.steps.map(oStep).join('')}</ul>
    ${V.url && !V.busy ? `<video class="recplay mt8" src="${V.url}" controls playsinline muted aria-label="Your recorded video"></video>` : ''}
    ${V.frames ? `<div class="frames">${V.frames.map(f => `<img src="${f.dataUrl}" alt="Frame at ${f.t.toFixed(1)} s">`).join('')}</div>` : ''}
    ${V.done ? `<div class="note ${V.passed ? 'good' : 'bad'} mt12" id="videoverdict"><strong>${V.passed ? 'Video accepted' : 'Video not accepted'}</strong>${esc(V.summary)}</div>` : ''}`;
}
async function oNewCode(id) { const code = 'RJ-' + String(Math.floor(1000 + Math.random() * 9000)); await Store.patch('venues', id, { challenge: { code, issuedAt: now() } }); O.video = null; toast('New code: ' + code); }
async function oFinishVideo(id, passed, summary, extra = {}) {
  O.video.busy = false; O.video.done = true; O.video.passed = passed; O.video.summary = summary; App.render();
  if (passed) await Store.patch('venues', id, { lastVideoAt: now(), lastVideo: { passed: true, at: now(), summary: 'Recorded in the app with GPS on at the venue, challenge code seen', ...extra } });
async function oRecord(id) {
  const code = (vstate(id).challenge || {}).code;
  const r = await Cam.open({ kind: 'video', title: 'Proof video', hint: 'Walk through the entrance, a room and the pool. Show the code on paper.', overlay: `<div class="tiny">Show this code on paper</div><div class="code">${esc(code)}</div>` });
  if (r) oRunVideo(id, r.file, r.meta);
}
async function oShootPhoto(id) {
  const r = await Cam.open({ kind: 'photo', title: "Today's photo", hint: 'Show the place as guests will find it today.' });
  if (r) oRunPhoto(id, r.blob, r.meta);
}
async function oRunVideo(id, file, liveMeta) {
  const v = venue(id), s = vstate(id), code = (s.challenge || {}).code;
  if (file === 'demo') file = new File([await urlToBlob('img/verify.mp4')], 'demo-clip.mp4', { type: 'video/mp4' });
  if (!file) return;
  const steps = [{ label: 'Location and time from the video file', state: 'run' }, { label: 'Frames taken from the video', state: 'wait' }, { label: `Challenge code ${code} visible on camera`, state: 'wait' }, { label: 'Same place as your listing', state: 'wait' }];
  O.video = { busy: true, steps }; App.render();
  const meta = liveMeta && liveMeta.source === 'live' ? { ...liveMeta, date: liveMeta.startedAt || liveMeta.date } : { ...readVideoMeta(await file.arrayBuffer()), source: 'file' };
  steps[0].label = 'Location and time: ' + evidenceNote(meta);
  const loc = locationCheck(meta, v), tm = timeCheck(meta.date, (s.challenge || {}).issuedAt - 36e5, now() + 36e5, 'the time since the code was issued');
  steps[0].state = loc.ok && tm.ok ? 'done' : 'fail'; steps[0].text = `${loc.text}. ${tm.text}.`; steps[1].state = 'run'; App.render();
  let fr;
  try { fr = await videoFrames(file, 4); O.video.frames = fr.frames; steps[1].state = 'done'; steps[1].text = `${fr.frames.length} frames from a ${fr.duration.toFixed(0)}-second video`; }
  catch (e) { steps[1].state = 'fail'; steps[1].text = e.message; return oFinishVideo(id, false, "The video couldn't be read. Try recording again in MP4."); }
  steps[2].state = 'run'; steps[3].state = 'run'; App.render();
  let r;
  try { r = await AI.video(v, fr.frames, code); }
  catch (e) { steps[2].state = steps[3].state = 'warn'; steps[2].text = steps[3].text = "AI isn't available in this view, so these weren't checked."; return oFinishVideo(id, false, 'Open the dashboard from Claude while signed in so the AI can check the video.'); }
  const codeOk = r.code_visible && r.code_read.replace(/\s/g, '').toUpperCase().includes(String(code).toUpperCase());
  steps[2].state = codeOk ? 'done' : 'fail'; steps[2].text = r.code_visible ? `AI read "${r.code_read}"` : 'The code was not visible in the frames';
  steps[3].state = r.same_place >= 60 && !r.fake ? 'done' : 'fail'; steps[3].text = `${r.same_place}% likely the same place${r.fake ? '. ' + r.fake : ''}`;
  O.video.findings = r.findings;
  const passed = loc.ok && tm.ok && codeOk && r.same_place >= 60 && !r.fake;
  const why = passed ? 'Your proof is up to date. Families will see it on your page.' : 'Fix the failed checks above and record again: ' + [!loc.ok && 'location', !tm.ok && 'time', !codeOk && 'code', r.same_place < 60 && 'same place', r.fake && 'looks staged'].filter(Boolean).join(', ') + '.';
  oFinishVideo(id, passed, why);
}
async function oFinishVideo(id, passed, summary) {
  O.video.busy = false; O.video.done = true; O.video.passed = passed; O.video.summary = summary; App.render();
  if (passed) await Store.patch('venues', id, { lastVideoAt: now(), lastVideo: { passed: true, at: now(), summary: 'Challenge code seen, GPS at venue' } });
}
async function oRunPhoto(id, file, liveMeta) {
  if (!file) return; const v = venue(id);
  const meta = liveMeta && liveMeta.source === 'live' ? liveMeta : { ...(readExif(await file.arrayBuffer()) || {}), source: 'file' };
  const flags = fileRedFlags(meta);
  const steps = [{ label: 'Location and time: ' + evidenceNote(meta), state: 'run' }, ...(flags.length ? [{ label: 'File check', state: 'warn', text: flags.join(' ') + ' An admin will review this photo.' }] : []), { label: 'AI compares it with your listing photo', state: 'wait' }];
  O.photo = { steps }; App.render();
  const loc = locationCheck(meta, v), tm = timeCheck(meta.date, now() - 2 * DAY, now() + 36e5, 'the last 48 hours');
  const last = steps[steps.length - 1];
  steps[0].state = loc.ok && tm.ok ? 'done' : 'fail'; steps[0].text = `${loc.text}. ${tm.text}.`;
  if (!(loc.ok && tm.ok)) { last.state = 'fail'; last.text = 'Not used: guests only see photos proven to be from your place, taken recently.'; return App.render(); }
  const small = await shrink(file, 1100, .8);
  await Store.patch('venues', id, { todayPhoto: small.dataUrl, todayPhotoAt: now(), todayPhotoSource: evidenceNote(meta), todayPhotoFlags: flags });
  last.state = 'run'; App.render();
  try { const r = await AI.reality(v, small.dataUrl); await Store.set('checks', id, r); last.state = 'done'; last.text = `${r.match}% match. ${r.summary}`; }
  catch { last.state = 'warn'; last.text = "Photo saved. AI isn't available here, so the comparison will run later."; }
  App.render();
}
function oReviews(v) {
  const revs = reviewsFor(v.id, { all: true });
  return `<h1>Reviews</h1><p class="sub">Only reviews from guests who checked in count toward your score. Replies show under the review.</p>
    <div class="card mt16">${revs.map(r => { const f = fakeOf(r); return `<div class="review"><div class="row between"><span class="who">${esc(r.author)}</span><span class="row">${stars(r.rating)}${r.verified ? `<span class="tag good">${icon('check')}Stayed here</span>` : `<span class="tag bad">No verified stay</span>`}${r.status === 'hidden' ? '<span class="tag">Hidden by admin</span>' : ''}</span></div>
      <div class="faint tiny">${esc(ago(r.createdAt))}${!r.verified ? `, not counted. Fake-review check: ${f.score}% likely fake` : ''}</div><p>${esc(r.text)}</p>
      ${r.ownerReply ? `<div class="reply"><b>Your reply:</b> ${esc(r.ownerReply)}</div>` : r.verified ? `<div class="row mt8"><input class="input" style="flex:1;padding:8px 10px" placeholder="Reply as the owner" value="${esc(O.reply[r.id] || '')}" oninput="O.reply['${r.id}']=this.value" aria-label="Reply to ${esc(r.author)}"><button class="btn small" onclick="oReply('${r.id}')">Reply</button></div>` : ''}</div>`; }).join('') || '<p class="muted">No reviews yet.</p>'}</div>`;
}
async function oReply(rid) { const t = (O.reply[rid] || '').trim(); if (!t) return; await Store.patch('reviews', rid, { ownerReply: t }); delete O.reply[rid]; toast('Reply posted'); }
function oReports(v) {
  const reps = reportsFor(v.id);
  const label = { paid: ['good', 'Refund paid'], confirmed: ['bad', 'Confirmed, refund pending'], needs_review: ['info', 'Waiting for admin'], rejected: ['', 'Not confirmed'], disputed: ['warn', 'You disputed'] };
  return `<h1>Guest reports</h1><p class="sub">When a guest's photo shows your place didn't match the listing, part of their booking is refunded from your deposit. You can dispute a report and an admin decides.</p>
    <div class="card mt16"><table class="t"><thead><tr><th>Guest</th><th>Problem</th><th>Evidence</th><th>Result</th><th></th></tr></thead><tbody>
    ${reps.map(r => { const [t, l] = label[r.status] || ['', r.status]; return `<tr><td><b>${esc(r.author)}</b><div class="faint tiny">${esc(ago(r.createdAt))}</div></td><td>${esc((r.claim || []).join(', '))}<div class="small muted">${esc(r.note || '')}</div></td>
      <td>${r.photo ? `<img src="${r.photo}" alt="Guest photo" style="width:90px;border-radius:6px">` : ''}<div class="small muted">${esc(r.decision ? r.decision.summary : '')}</div></td>
      <td><span class="tag ${t}">${l}</span>${r.amount ? `<div class="small mt4">${uzs(r.amount)}</div>` : ''}</td>
      <td class="acts">${['confirmed', 'needs_review'].includes(r.status) ? (O.dispute[r.id] != null ? `<input class="input" style="width:180px;padding:7px" placeholder="Why it's wrong" value="${esc(O.dispute[r.id])}" oninput="O.dispute['${r.id}']=this.value"> <button class="btn small" onclick="oDispute('${r.id}')">Send</button>` : `<button class="btn quiet small" onclick="O.dispute['${r.id}']='';App.render()">Dispute</button>`) : ''}</td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">No reports. Keep it that way by promising only what guests will find.</td></tr>'}
    </tbody></table></div>`;
}
async function oDispute(rid) { const n = (O.dispute[rid] || '').trim(); if (!n) return; await Store.patch('reports', rid, { status: 'disputed', ownerNote: n }); delete O.dispute[rid]; toast('Dispute sent to RealJoy'); }
function oDeposit(v) {
  const s = vstate(v.id), paid = reportsFor(v.id).filter(r => r.status === 'paid');
  const need = Math.max(0, DEPOSIT_MIN - (s.deposit || 0));
  return `<h1>Deposit</h1><p class="sub">Refundable. It backs your listing: refunds for confirmed problems come out of it, and you can withdraw it when you leave.</p>
    <div class="grid g2 mt16"><div class="card"><h3>Balance</h3><div class="kpi"><div class="n" id="depbal">${uzs(s.deposit)}</div><div class="l">Minimum for the guarantee: ${uzs(DEPOSIT_MIN)}</div></div>
      <div class="factor"><div class="bar" style="height:8px"><i style="width:${clamp((s.deposit || 0) / DEPOSIT_MIN * 100, 0, 100)}%;background:var(--${need ? 'apricot' : 'pine'})"></i></div></div>
      ${need ? `<button class="btn mt12" id="topup" onclick="oTopUp('${v.id}',${need})">Top up ${uzs(need)}</button><p class="faint tiny mt4">Demo top-up, no real payment.</p>` : '<p class="small muted mt8">Fully funded.</p>'}</div>
      <div class="card"><h3>Refunds paid from it</h3>${paid.map(r => `<div class="finding"><span class="dot bad"></span><div><b>−${uzs(r.amount)} to ${esc(r.author)}</b><span>${esc((r.claim || []).join(', '))}, ${esc(ago(r.createdAt))}</span></div></div>`).join('') || '<p class="muted">None.</p>'}</div></div>`;
}
async function oTopUp(id, amt) { await Store.patch('venues', id, { deposit: (vstate(id).deposit || 0) + amt }); toast('Deposit topped up'); }
