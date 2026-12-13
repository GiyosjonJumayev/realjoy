/* Owner media verification
   1. Place photos: must be an original camera photo, taken today, at the venue, with no AI-generation or editing marks,
      and pass an AI visual check when AI is available. Anything else is denied with the reason.
   2. Proof videos: recorded live inside the app (no file upload), with GPS on and at the venue for the whole recording. */
'use strict';

/* ---------------- photo: what the file says about itself ---------------- */
// Text from a JPEG's metadata segments only (APPn and comments before the image data), so pixel bytes can't cause false matches.
function jpegMetaText(buf) {
  const v = new DataView(buf), b = new Uint8Array(buf); let off = 2, s = '';
  while (off + 4 < v.byteLength) {
    const marker = v.getUint16(off); if ((marker & 0xFF00) !== 0xFF00 || marker === 0xFFDA) break;
    const len = v.getUint16(off + 2);
    if ((marker >= 0xFFE0 && marker <= 0xFFEF) || marker === 0xFFFE) for (let i = off + 4; i < Math.min(off + 2 + len, b.length); i++) s += String.fromCharCode(b[i]);
    off += 2 + len;
  }
  return s;
}
function fileKind(buf) {
  const b = new Uint8Array(buf.slice(0, 16)); const h = s => [...s].every((c, i) => b[i] === c.charCodeAt(0));
  if (b[0] === 0xFF && b[1] === 0xD8) return 'jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'png';
  if (h('RIFF') && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'webp';
  if (String.fromCharCode(...b.slice(4, 12)).match(/ftyp(heic|heix|mif1|avif)/)) return 'heic';
  if (h('GIF8')) return 'gif';
  return 'other';
}
// Industry labels for AI media (IPTC digital source type, used by C2PA Content Credentials, Adobe, Google, OpenAI, Meta, Samsung)
const AI_MARKS = [
  [/compositeWithTrainedAlgorithmicMedia/i, 'It is labelled as edited with generative AI (Content Credentials / IPTC)'],
  [/trainedAlgorithmicMedia/i, 'It is labelled as AI-generated (Content Credentials / IPTC)'],
  [/algorithmicMedia/i, 'It is labelled as computer-generated (IPTC)'],
  [/DALL[·\-\s]?E|OpenAI|ChatGPT/i, 'It carries an OpenAI image-generator signature'],
  [/Midjourney/i, 'It carries a Midjourney signature'],
  [/Stable[\s_-]?Diffusion|ComfyUI|AUTOMATIC1111|NovelAI|InvokeAI/i, 'It carries a Stable Diffusion signature'],
  [/Firefly/i, 'It carries an Adobe Firefly signature'],
  [/Imagen|Gemini|Google AI|Nano Banana/i, 'It carries a Google AI image signature'],
  [/Leonardo\.ai|Ideogram|Bing Image Creator|Designer \(Microsoft\)|Grok|Aurora|Kandinsky|Shedevrum|Playground ?AI|Runway|Pika/i, 'It carries an AI image-generator signature'],
];
const EDITORS = /Photoshop|Lightroom|GIMP|Snapseed|Picsart|Canva|Facetune|Remini|Lensa|Meitu|PhotoRoom|Pixelmator|Affinity|Luminar|FaceApp|VSCO|Polarr/i;

function photoSignals(buf) {
  const kind = fileKind(buf);
  const meta = kind === 'jpeg' ? (readExif(buf) || {}) : {};
  const text = kind === 'jpeg' ? jpegMetaText(buf) : Array.from(new Uint8Array(buf.slice(0, 65536)), c => String.fromCharCode(c)).join('');
  const ai = AI_MARKS.find(([re]) => re.test(text));
  const editor = (meta.software && EDITORS.exec(meta.software)) || (!ai && /<xmp:CreatorTool>([^<]*)<|CreatorTool="([^"]*)"/.exec(text));
  const editorName = editor ? (EDITORS.exec(editor[1] || editor[2] || editor[0]) || [])[0] : null;
  return { kind, meta, aiMark: ai ? ai[1] : null, editor: editorName };
}

/* the checks, as a plain list. Each returns {state: done|fail|warn, label, text} */
function photoFileChecks(sig, v) {
  const m = sig.meta, out = [];
  // 1. original camera file
  if (sig.kind !== 'jpeg') {
    const name = { png: 'a PNG', webp: 'a WebP', gif: 'a GIF', heic: 'an HEIC', other: 'not a photo' }[sig.kind];
    out.push({ key: 'camera', state: 'fail', label: 'Original photo from a camera', text: sig.kind === 'heic'
      ? 'This is an HEIC file. Set your camera to "Most compatible" (JPEG), or share the photo as JPEG, and try again.'
      : `This file is ${name} image. Phone cameras save JPEG photos; screenshots and AI image tools usually save PNG or WebP.` });
  } else if (!m.make && !m.model) {
    out.push({ key: 'camera', state: 'fail', label: 'Original photo from a camera', text: 'The file has no camera data. A photo straight from your phone camera always has it; AI-generated images, screenshots and pictures saved from Telegram or Instagram don\'t.' });
  } else if (!m.exposure) {
    out.push({ key: 'camera', state: 'fail', label: 'Original photo from a camera', text: `It names a camera (${[m.make, m.model].filter(Boolean).join(' ')}) but has none of the exposure settings a camera writes. The data looks added afterwards.` });
  } else {
    out.push({ key: 'camera', state: 'done', label: 'Original photo from a camera', text: [[m.make, m.model].filter(Boolean).join(' '), m.shutter, m.fnum, m.iso && 'ISO ' + m.iso].filter(Boolean).join(', ') });
  }
  // 2. taken today (Tashkent date)
  const today = dayKey();
  if (!m.date) out.push({ key: 'today', state: 'fail', label: 'Taken today', text: 'The file has no capture date, so we can\'t tell when it was taken.' });
  else if (m.date > now() + 10 * 6e4) out.push({ key: 'today', state: 'fail', label: 'Taken today', text: 'The capture time is in the future. Check the date and time on your phone.' });
  else if (dayKey(m.date) !== today) out.push({ key: 'today', state: 'fail', label: 'Taken today', text: `Taken ${fmtWhen(m.date, true)}. Only photos taken today, ${fmtDay(now())}, are accepted. Take a new one.` });
  else out.push({ key: 'today', state: 'done', label: 'Taken today', text: `Taken at ${fmtWhen(m.date)} today` });
  // 3. AI or editing marks
  if (sig.aiMark) out.push({ key: 'marks', state: 'fail', label: 'No AI-generation or editing marks', text: sig.aiMark + '. AI images can\'t be used as proof of how your place looks.' });
  else if (sig.editor) out.push({ key: 'marks', state: 'fail', label: 'No AI-generation or editing marks', text: `It was saved by ${sig.editor}. Upload the original photo from your camera, not an edited copy.` });
  else out.push({ key: 'marks', state: 'done', label: 'No AI-generation or editing marks', text: 'No AI labels, Content Credentials for AI, or photo-editor signatures in the file' });
  return out;
}
const fmtWhen = (ts, withDay) => new Date(ts).toLocaleString('en-GB', { ...(withDay ? { day: 'numeric', month: 'short' } : {}), hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' });
const fmtDay = ts => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Tashkent' });

/* one GPS reading from the device, or an error with a plain reason */
function gpsOnce(timeout = 12000, maxAge = 30000) {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('This browser can\'t share location.'));
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: p.timestamp || now() }),
      e => rej(new Error(gpsError(e))), { enableHighAccuracy: true, timeout, maximumAge: maxAge });
  });
}
function gpsError(e) {
  if (e && e.code === 1) return 'Location is blocked for RealJoy. Allow location for this site in your browser settings, and turn on GPS.';
  if (e && e.code === 3) return 'Couldn\'t get a GPS fix in time. Step outside or near a window and try again.';
  return 'Your location isn\'t available. Turn on GPS (Location) on your phone and try again.';
}

AI.photoAuth = async function (v, blob) {
  const prompt = `You check photos that a venue owner in Uzbekistan uploaded as "today's photo" of their place, ${v.name} (${v.place}), shown to families who book.
Decide from visible evidence whether this is a real, unedited photograph taken with a phone or camera, or an AI-generated or 3D-rendered image, a heavily edited composite, a screenshot, or a photo of a screen or printout.
Look for: warped or melting geometry, garbled text or signs, inconsistent lighting and shadows, repeated textures, impossible reflections, a smooth "rendered" look, moiré or screen pixels, app interface elements.
Be fair: ordinary phone processing (HDR, night mode, portrait blur) is normal for a real photo.
Reply with JSON only: {"ai_generated": integer 0-100 (likelihood it is AI-generated or rendered), "screen_or_print": true|false, "edited": true|false (objects added or removed, heavy retouching), "signs": ["max 10 words each", up to 3], "summary": "one plain sentence, max 20 words"}`;
  const r = await this.json(prompt, [blob]);
  return { ai: clamp(Math.round(+r.ai_generated || 0), 0, 100), screen: !!r.screen_or_print, edited: !!r.edited, signs: (r.signs || []).slice(0, 3).map(String), summary: String(r.summary || '') };
};

/* full photo flow: file checks, location, AI look, then publish or deny */
async function vCheckPhoto(id, file) {
  if (!file) return; const v = venue(id);
  const steps = [
    { label: 'Original photo from a camera', state: 'run' }, { label: 'Taken today', state: 'wait' }, { label: 'No AI-generation or editing marks', state: 'wait' },
    { label: 'Taken at your place', state: 'wait' }, { label: 'AI looks for signs of a generated or edited image', state: 'wait' },
  ];
  const P = O.photo = { steps, busy: true, name: file.name }; App.render();
  const buf = await file.arrayBuffer();
  let preview = null; try { preview = await shrink(file, 1100, .8); } catch { }
  P.preview = preview && preview.dataUrl;
  const sig = photoSignals(buf);
  photoFileChecks(sig, v).forEach((c, i) => Object.assign(steps[i], c));
  // 4. location: GPS saved in the photo, else the phone's location right now (many phone browsers strip GPS from uploads)
  steps[3].state = 'run'; App.render();
  if (sig.meta.lat != null) {
    const loc = locationCheck(sig.meta, v); steps[3].state = loc.ok ? 'done' : 'fail'; steps[3].text = loc.ok ? loc.text + ' (GPS saved in the photo)' : loc.text + '. Photos must be taken at your place.';
  } else {
    try {
      const g = await gpsOnce(), d = km(g.lat, g.lon, v.lat, v.lon), dist = d < .1 ? 'at your place' : d < 1 ? Math.round(d * 1000) + ' m from your place' : d.toFixed(1) + ' km from your place';
      steps[3].state = d <= 1 ? 'done' : 'fail';
      steps[3].text = d <= 1 ? `The photo had no GPS, so we used your phone's location: ${dist}` : `The photo had no GPS, and your phone is ${dist}. Upload it while you're at the place.`;
    } catch (e) { steps[3].state = 'fail'; steps[3].text = 'The photo has no GPS and your phone\'s location isn\'t available. ' + e.message; }
  }
  // 5. AI visual check, only for photos that passed the file checks
  const fileOk = steps.slice(0, 4).every(s => s.state === 'done');
  let aiFail = false;
  if (!fileOk) { steps[4].state = 'skip'; steps[4].text = 'Skipped, the photo already failed a check above.'; }
  else if (!preview) { steps[4].state = 'fail'; steps[4].text = 'The image couldn\'t be opened.'; aiFail = true; }
  else {
    steps[4].state = 'run'; App.render();
    try {
      const r = await AI.photoAuth(v, preview.blob); P.ai = r;
      aiFail = r.ai >= 60 || r.screen || r.edited;
      steps[4].state = aiFail ? 'fail' : 'done';
      steps[4].text = aiFail ? `${r.screen ? 'Looks like a photo of a screen or printout' : r.edited ? 'Looks edited' : r.ai + '% likely AI-generated'}: ${r.signs.join('; ') || r.summary}` : `${r.ai}% likely AI-generated. ${r.summary}`;
    } catch { steps[4].state = 'warn'; steps[4].text = 'AI isn\'t available in this view, so only the file checks above were used.'; }
  }
  const ok = fileOk && !aiFail;
  P.busy = false; P.done = true; P.ok = ok;
  const fails = steps.filter(s => s.state === 'fail'); P.reasons = fails.map(s => s.label); P.why = fails.length ? fails[0].text : '';
  const thumb = preview ? (await shrink(preview.blob, 160, .7)).dataUrl : null;
  const log = [{ at: now(), ok, reason: ok ? 'All checks passed' : P.reasons.join(', '), thumb }, ...(vstate(id).photoLog || [])].slice(0, 6);
  if (!ok) { await Store.patch('venues', id, { photoLog: log }); return App.render(); }
  await Store.patch('venues', id, { todayPhoto: preview.dataUrl, todayPhotoAt: now(), todayPhotoCheck: { at: now(), camera: steps[0].text, where: steps[3].text, ai: P.ai ? P.ai.ai : null }, photoLog: log });
  steps.push({ label: 'Compared with your listing photo', state: 'run' }); App.render();
  try { const r = await AI.reality(v, preview.dataUrl); await Store.set('checks', id, r); steps[5].state = 'done'; steps[5].text = `${r.match}% match. ${r.summary}`; }
  catch { steps[5].state = 'warn'; steps[5].text = 'AI isn\'t available here, so the comparison will run later.'; }
  App.render();
}

/* ---------------- video: live recording in the app with GPS on ---------------- */
const REC = { MIN: 10, MAX: 90, KM: 1, ACC: 150 };
const R = { el: null }; // recorder state lives outside App.render so the live camera isn't torn down by re-renders

function vRecSupport() {
  if (!window.isSecureContext) return 'Recording needs a secure (https) page. Open RealJoy from its https address.';
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) return 'This browser can\'t record video. Use Chrome or Safari on your phone.';
  if (!navigator.geolocation) return 'This browser can\'t share location, which proof videos need.';
  return null;
}
function vOpenRecorder(id) {
  vCloseRecorder();
  const v = venue(id), code = (vstate(id).challenge || {}).code || '—';
  Object.assign(R, { id, code, phase: 'starting', fixes: [], fix: null, chunks: [], shots: [], gpsLost: null, startedAt: 0 });
  const el = R.el = document.createElement('div');
  el.className = 'rec'; el.id = 'recorder'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Record proof video');
  el.innerHTML = `<div class="rec-top"><button class="rec-x" id="recclose" aria-label="Close">${icon('x')}</button><div><b>Proof video</b><span>${esc(v.name)}</span></div></div>
    <div class="rec-stage"><video id="recvideo" playsinline muted autoplay></video>
      <div class="rec-chips"><span class="rec-chip" id="recgps"><span class="spin"></span>Finding GPS…</span><span class="rec-chip time hidden" id="rectime"><i></i>00:00</span></div>
      <div class="rec-code">Show this code on paper <b>${esc(code)}</b></div>
      <div class="rec-block hidden" id="recblock"></div></div>
    <div class="rec-bottom"><p id="rechint">Getting your camera and location ready…</p>
      <button class="rec-btn" id="recbtn" disabled aria-label="Start recording"><i></i></button></div>`;
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  el.querySelector('#recclose').onclick = vCloseRecorder;
  el.querySelector('#recbtn').onclick = () => R.phase === 'recording' ? vStopRec() : vStartRec();
  const no = vRecSupport(); if (no) return vRecBlock('Recording isn\'t available', no);
  // location first: no GPS, no recording
  R.watch = navigator.geolocation.watchPosition(p => vOnFix({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: now() }), vOnGpsError, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
    .then(st => { if (!R.el) return st.getTracks().forEach(t => t.stop()); R.stream = st; const vid = R.el.querySelector('#recvideo'); vid.srcObject = st; vid.play().catch(() => { }); vRecUpdate(); })
    .catch(e => vRecBlock('Allow the camera', e && e.name === 'NotAllowedError' ? 'RealJoy needs your camera to record the proof video. Allow camera access for this site in your browser settings, then try again.' : 'The camera couldn\'t start. Close other apps using it and try again.'));
}
function vOnFix(f) {
  if (!R.el) return; R.fix = f; if (R.phase === 'recording') R.fixes.push(f);
  if (R.phase === 'blocked-gps') { R.phase = 'starting'; R.el.querySelector('#recblock').classList.add('hidden'); }
  vRecUpdate();
}
function vOnGpsError(e) {
  if (!R.el) return;
  if (R.phase === 'recording') { if (e && e.code === 3) return; R.gpsLost = gpsError(e); return vStopRec(); } // timeout while filming: keep going, other errors end it
  if (e && e.code === 3 && R.fix) return;
  R.phase = 'blocked-gps';
  vRecBlock('Turn on location to record', gpsError(e) + ' Proof videos are only recorded with GPS on, so families know they show your place.', true);
}
function vRecBlock(title, text, retry) {
  if (!R.el) return; if (R.phase !== 'blocked-gps') R.phase = 'blocked';
  const b = R.el.querySelector('#recblock'); b.classList.remove('hidden');
  b.innerHTML = `<div><span class="rec-ic">${icon(/location|GPS/i.test(title + text) ? 'pin' : 'video')}</span><h3 id="recblocktitle">${esc(title)}</h3><p>${esc(text)}</p>
    ${retry ? `<button class="btn mt12" id="recretry">Try again</button>` : ''}</div>`;
  if (retry) b.querySelector('#recretry').onclick = () => vOpenRecorder(R.id);
  R.el.querySelector('#recbtn').disabled = true;
  R.el.querySelector('#rechint').textContent = title;
}
function vDist(f) { const v = venue(R.id); return km(f.lat, f.lon, v.lat, v.lon); }
function vRecUpdate() {
  if (!R.el) return;
  const gps = R.el.querySelector('#recgps'), btn = R.el.querySelector('#recbtn'), hint = R.el.querySelector('#rechint');
  const f = R.fix, d = f ? vDist(f) : null, here = f && d <= REC.KM, sharp = f && f.acc <= REC.ACC;
  if (f) {
    gps.className = 'rec-chip ' + (here && sharp ? 'ok' : 'bad');
    gps.innerHTML = `${icon('pin')}GPS on · ${d < .1 ? 'at your place' : (d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(1) + ' km') + ' from your place'}${f.acc ? ` · ±${Math.round(f.acc)} m` : ''}`;
  }
  if (R.phase === 'recording') {
    const s = Math.floor((now() - R.startedAt) / 1000), min = window.__recMin || REC.MIN;
    R.el.querySelector('#rectime').innerHTML = `<i></i>${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    btn.disabled = s < min; btn.setAttribute('aria-label', 'Stop recording');
    hint.textContent = s < min ? `Keep filming, at least ${min - s} s more` : 'Tap to finish when you\'ve shown everything';
    return;
  }
  if (R.phase !== 'starting') return;
  const ready = here && sharp && R.stream;
  btn.disabled = !ready;
  hint.textContent = !f ? 'Finding your GPS location…' : !here ? `You're ${d.toFixed(1)} km from ${venue(R.id).name}. Recording opens when you're at your place.` : !sharp ? `GPS is too rough (±${Math.round(f.acc)} m). Step outside for a better fix.` : !R.stream ? 'Starting the camera…' : 'Walk through: entrance, a room, and anything your listing promises. Show the code.';
}
function vStartRec() {
  if (R.phase !== 'starting' || !R.stream) return;
  const types = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  const mime = types.find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  try { R.mr = new MediaRecorder(R.stream, mime ? { mimeType: mime, videoBitsPerSecond: 2500000 } : undefined); }
  catch { return vRecBlock('Recording isn\'t available', 'This browser couldn\'t start recording.'); }
  R.mime = R.mr.mimeType || mime || 'video/webm';
  R.mr.ondataavailable = e => { if (e.data && e.data.size) R.chunks.push(e.data); };
  R.mr.onstop = vFinishRec;
  R.mr.start(1000); R.phase = 'recording'; R.startedAt = now(); R.fixes = R.fix ? [{ ...R.fix, at: now() }] : [];
  R.el.classList.add('on'); R.el.querySelector('#rectime').classList.remove('hidden');
  R.tick = setInterval(() => { vRecUpdate(); if (now() - R.startedAt >= REC.MAX * 1000) vStopRec(); }, 250);
  R.shot = setInterval(vGrab, 1500); setTimeout(vGrab, 400);
  vRecUpdate();
}
function vGrab() { // still frames from the live camera, for the AI check
  const vid = R.el && R.el.querySelector('#recvideo'); if (!vid || !vid.videoWidth) return;
  const c = document.createElement('canvas'), s = Math.min(1, 640 / vid.videoWidth); c.width = vid.videoWidth * s; c.height = vid.videoHeight * s;
  c.getContext('2d').drawImage(vid, 0, 0, c.width, c.height);
  R.shots.push({ dataUrl: c.toDataURL('image/jpeg', .8), t: (now() - R.startedAt) / 1000 });
}
function vStopRec() {
  if (R.phase !== 'recording') return; R.phase = 'stopping'; vGrab();
  clearInterval(R.tick); clearInterval(R.shot); R.endedAt = now();
  try { R.mr.stop(); } catch { vFinishRec(); }
}
async function vFinishRec() {
  // confirm GPS is still on at the end (phones may not send new readings while you stand still)
  if (!R.gpsLost && !(R.fix && now() - R.fix.at < 5000)) {
    try { R.fixes.push(await gpsOnce(8000, 0)); } catch (e) { R.gpsLost = e.message; }
  }
  const id = R.id, code = R.code, rec = { fixes: R.fixes.slice(), shots: R.shots.slice(), startedAt: R.startedAt, endedAt: R.endedAt || now(), gpsLost: R.gpsLost, blob: new Blob(R.chunks, { type: R.mime }) };
  vCloseRecorder();
  await vCheckRecording(id, code, rec);
}
function vCloseRecorder() {
  if (R.watch != null && navigator.geolocation) navigator.geolocation.clearWatch(R.watch);
  clearInterval(R.tick); clearInterval(R.shot);
  if (R.mr && R.mr.state === 'recording') { R.mr.onstop = null; try { R.mr.stop(); } catch { } }
  if (R.stream) R.stream.getTracks().forEach(t => t.stop());
  if (R.el) R.el.remove(); document.body.style.overflow = '';
  Object.assign(R, { el: null, stream: null, mr: null, watch: null, phase: 'closed' });
}
async function vCheckRecording(id, code, rec) {
  const v = venue(id), secs = (rec.endedAt - rec.startedAt) / 1000;
  const steps = [{ label: 'Recorded live in the RealJoy app', state: 'done', text: `${Math.round(secs)} s, ${fmtWhen(rec.startedAt)} today. Uploaded files aren't accepted for proof.` },
    { label: 'GPS on and at your place the whole time', state: 'run' }, { label: 'Frames taken from the video', state: 'wait' },
    { label: `Challenge code ${code} visible on camera`, state: 'wait' }, { label: 'Same place as your listing', state: 'wait' }];
  if (O.video && O.video.url) URL.revokeObjectURL(O.video.url);
  O.video = { busy: true, steps, url: rec.blob.size ? URL.createObjectURL(rec.blob) : null }; App.render();
  // GPS: a fix at the start, no loss during filming, every fix within 1 km
  const ds = rec.fixes.map(vDistTo(v)), far = Math.max(0, ...ds), acc = Math.min(...rec.fixes.map(f => f.acc || 0));
  const gpsOk = !rec.gpsLost && rec.fixes.length > 0 && far <= REC.KM;
  steps[1].state = gpsOk ? 'done' : 'fail';
  steps[1].text = rec.gpsLost ? 'Location was turned off during recording. ' + rec.gpsLost
    : !rec.fixes.length ? 'No GPS reading while recording.'
    : far > REC.KM ? `At one point you were ${far.toFixed(1)} km from ${v.name}. Record the whole video at your place.`
    : `${rec.fixes.length} GPS reading${rec.fixes.length > 1 ? 's' : ''}, all within ${far < .1 ? '100 m' : Math.round(far * 1000) + ' m'} of ${v.name} (best ±${Math.round(acc)} m)`;
  // frames
  const pick = rec.shots.length <= 4 ? rec.shots : [0, 1, 2, 3].map(i => rec.shots[Math.round(i * (rec.shots.length - 1) / 3)]);
  if (pick.length < 2) { steps[2].state = 'fail'; steps[2].text = 'The camera didn\'t give a picture. Try again.'; return oFinishVideo(id, false, 'Record again with the camera uncovered.'); }
  const frames = await Promise.all(pick.map(async f => ({ ...f, blob: await (await fetch(f.dataUrl)).blob() })));
  O.video.frames = frames; steps[2].state = 'done'; steps[2].text = `${frames.length} frames from a ${Math.round(secs)}-second video`;
  steps[3].state = steps[4].state = 'run'; App.render();
  let r;
  try { r = await AI.video(v, frames, code); }
  catch { steps[3].state = steps[4].state = 'warn'; steps[3].text = steps[4].text = 'AI isn\'t available in this view, so these weren\'t checked.'; return oFinishVideo(id, false, 'Open the dashboard from Claude while signed in so the AI can check the video.'); }
  const codeOk = r.code_visible && r.code_read.replace(/\s/g, '').toUpperCase().includes(String(code).toUpperCase());
  steps[3].state = codeOk ? 'done' : 'fail'; steps[3].text = r.code_visible ? `AI read "${r.code_read}"` : 'The code was not visible in the frames';
  steps[4].state = r.same_place >= 60 && !r.fake ? 'done' : 'fail'; steps[4].text = `${r.same_place}% likely the same place${r.fake ? '. ' + r.fake : ''}`;
  const passed = gpsOk && codeOk && r.same_place >= 60 && !r.fake;
  const why = passed ? 'Your proof is up to date. Families will see it on your page.' : 'Fix the failed checks above and record again: ' + [!gpsOk && 'GPS', !codeOk && 'code', r.same_place < 60 && 'same place', r.fake && 'looks staged'].filter(Boolean).join(', ') + '.';
  oFinishVideo(id, passed, why, { gps: { fixes: rec.fixes.length, maxM: Math.round(far * 1000) }, seconds: Math.round(secs) });
}
const vDistTo = v => f => km(f.lat, f.lon, v.lat, v.lon);
